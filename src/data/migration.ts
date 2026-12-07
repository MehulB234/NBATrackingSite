import type { Bet } from '../types/bet'
import { calculateSeasonSummary } from '../utils/analytics'
import { validateBackup } from '../utils/dataManagement'
import type { BackupData } from '../utils/dataManagement'
import { mergePlayerAliases, resolvePlayerAlias } from './playerAliases'
import { APP_DATA_STORAGE_KEY } from './appData'
import type { SupabaseRepository, CloudWorkspace } from './supabaseRepository'

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function resolveUnresolvedPlayers(data: BackupData): BackupData {
  const playerAliases = mergePlayerAliases(data.playerAliases)
  const bets = data.bets.map((bet) => {
    if (bet.market === 'PARLAY' || bet.canonicalPlayerName?.trim()) return { ...bet }
    return {
      ...bet,
      canonicalPlayerName: resolvePlayerAlias(bet.originalPlayerName, playerAliases),
    }
  })
  calculateSeasonSummary(bets)
  return { bets, playerAliases, theme: data.theme }
}

export function parseMigrationBackup(value: unknown): BackupData {
  const validation = validateBackup(value)
  if (!validation.data) {
    throw new Error(validation.errors.join(' ') || 'The selected backup is invalid.')
  }
  return resolveUnresolvedPlayers(validation.data)
}

export function readLocalMigrationData(storage: Storage): BackupData {
  const raw = storage.getItem(APP_DATA_STORAGE_KEY)
  if (raw === null) throw new Error('No saved browser data was found. Choose a JSON backup to continue.')

  let parsed: unknown
  try {
    parsed = JSON.parse(raw)
  } catch {
    throw new Error('Saved browser data is not valid JSON. Choose a verified JSON backup instead.')
  }
  if (!isRecord(parsed) || parsed.version !== 1 || !Array.isArray(parsed.bets) ||
      !isRecord(parsed.playerAliases) || (parsed.theme !== undefined && parsed.theme !== 'light' && parsed.theme !== 'dark')) {
    throw new Error('Saved browser data has an unsupported format. Choose a verified JSON backup instead.')
  }

  return parseMigrationBackup({
    backupVersion: 1,
    exportedAt: new Date().toISOString(),
    appData: {
      version: 1,
      bets: parsed.bets,
      playerAliases: parsed.playerAliases,
      theme: parsed.theme ?? 'light',
    },
  })
}

function betFingerprint(bet: Bet): string {
  return JSON.stringify([
    bet.id, bet.date, bet.originalPlayerName, bet.canonicalPlayerName, bet.originalPick,
    bet.market, bet.direction, bet.line, bet.oddsAmerican, bet.stakeUnits, bet.result,
    bet.classification, bet.isDejuicerParlay, bet.isHookLoss, bet.overnight,
    bet.collaborators, bet.sportsbook ?? null, bet.notes ?? null,
  ])
}

export async function migrateWorkspace(
  repository: SupabaseRepository,
  userId: string,
  source: BackupData,
): Promise<CloudWorkspace> {
  const data = resolveUnresolvedPlayers(source)
  calculateSeasonSummary(data.bets)
  const current = await repository.loadWorkspace(userId)
  if (current.migrationCompleted) {
    throw new Error('This account has already completed its one-time data migration.')
  }
  await repository.insertMigrationBets(userId, data.bets)
  await repository.insertMigrationAliases(userId, data.playerAliases)

  const verified = await repository.loadWorkspace(userId)
  const cloudBetsById = new Map(verified.bets.map((bet) => [bet.id, bet]))
  const mismatchedBets = data.bets.filter((bet) => {
    const cloudBet = cloudBetsById.get(bet.id)
    return !cloudBet || betFingerprint(cloudBet) !== betFingerprint(bet)
  })
  if (mismatchedBets.length) {
    throw new Error(`Cloud verification found conflicting or missing wager IDs: ${mismatchedBets.map((bet) => bet.id).join(', ')}. No records were overwritten; retry after resolving the conflicts.`)
  }

  const cloudAliases = verified.playerAliases
  const mismatchedAliases = Object.entries(data.playerAliases)
    .filter(([alias, canonicalName]) => cloudAliases[alias] !== canonicalName)
  if (mismatchedAliases.length) {
    throw new Error(`Cloud verification found conflicting player aliases: ${mismatchedAliases.map(([alias]) => alias).join(', ')}. No existing aliases were overwritten; resolve these conflicts before retrying.`)
  }

  await repository.completeMigration(userId, data.theme, current.preferenceUpdatedAt)
  const completed = await repository.loadWorkspace(userId)
  if (!completed.migrationCompleted) {
    throw new Error('Supabase did not confirm migration completion. Your local backup remains available; retry safely.')
  }
  if (completed.theme !== data.theme) {
    throw new Error('Supabase did not confirm the migrated theme preference. Your local backup remains available; retry safely.')
  }
  return completed
}
