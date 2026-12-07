import { calculateSeasonSummary } from './analytics'
import type { Bet, NewBet } from '../types/bet'
import type { PlayerAliasMap } from '../data/playerAliases'
import type { ThemePreference } from '../data/appData'

export interface BackupData {
  bets: Bet[]
  playerAliases: PlayerAliasMap
  theme: ThemePreference
}

export interface CourtsideBackup {
  backupVersion: 1
  exportedAt: string
  appData: {
    version: 1
    bets: Bet[]
    playerAliases: PlayerAliasMap
    theme: ThemePreference
  }
}

export interface BackupValidation {
  data: BackupData | null
  errors: string[]
}

export interface BackupRestorePlan {
  bets: Bet[]
  duplicateIds: string[]
  idConflicts: string[]
}

const csvColumns: (keyof NewBet)[] = [
  'date', 'originalPlayerName', 'canonicalPlayerName', 'originalPick', 'market', 'direction',
  'line', 'oddsAmerican', 'stakeUnits', 'result', 'classification', 'isDejuicerParlay',
  'isHookLoss', 'overnight', 'collaborators', 'sportsbook', 'notes',
]

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function isBetShape(value: unknown): value is Bet {
  if (!isRecord(value)) return false
  return typeof value.id === 'string' &&
    typeof value.date === 'string' &&
    (typeof value.originalPlayerName === 'string' || value.originalPlayerName === null) &&
    (typeof value.canonicalPlayerName === 'string' || value.canonicalPlayerName === null) &&
    typeof value.originalPick === 'string' &&
    (typeof value.market === 'string' || value.market === null) &&
    typeof value.direction === 'string' &&
    (typeof value.line === 'number' || value.line === null) &&
    typeof value.oddsAmerican === 'number' &&
    typeof value.stakeUnits === 'number' &&
    typeof value.result === 'string' &&
    typeof value.classification === 'string' &&
    typeof value.isDejuicerParlay === 'boolean' &&
    typeof value.isHookLoss === 'boolean' &&
    typeof value.overnight === 'boolean' &&
    Array.isArray(value.collaborators) &&
    value.collaborators.every((name) => typeof name === 'string') &&
    (value.sportsbook === undefined || typeof value.sportsbook === 'string') &&
    (value.notes === undefined || typeof value.notes === 'string')
}

export function makeBackup(
  bets: readonly Bet[],
  playerAliases: PlayerAliasMap,
  theme: ThemePreference,
  exportedAt = new Date().toISOString(),
): CourtsideBackup {
  return {
    backupVersion: 1,
    exportedAt,
    appData: {
      version: 1,
      bets: bets.map((bet) => {
        const { updatedAt: _updatedAt, ...portableBet } = bet
        return portableBet
      }),
      playerAliases: { ...playerAliases },
      theme,
    },
  }
}

export function validateBackup(value: unknown): BackupValidation {
  const errors: string[] = []
  if (!isRecord(value) || value.backupVersion !== 1 || !isRecord(value.appData) || value.appData.version !== 1) {
    return { data: null, errors: ['This is not a supported Mehul 26/27 NBA Tracker backup.'] }
  }

  const appData = value.appData
  if (typeof value.exportedAt !== 'string' || Number.isNaN(Date.parse(value.exportedAt))) {
    errors.push('Backup export timestamp is missing or invalid.')
  }
  if (!Array.isArray(appData.bets) || !appData.bets.every(isBetShape)) {
    errors.push('Backup wagers are missing required fields or contain invalid field types.')
  }
  if (!isRecord(appData.playerAliases) ||
      !Object.values(appData.playerAliases).every((name) => typeof name === 'string' && name.trim() !== '')) {
    errors.push('Backup player aliases must map names to non-empty canonical names.')
  }
  if (appData.theme !== 'light' && appData.theme !== 'dark') {
    errors.push('Backup theme must be light or dark.')
  }

  if (errors.length || !Array.isArray(appData.bets) || !isRecord(appData.playerAliases)) {
    return { data: null, errors }
  }

  const bets = appData.bets as Bet[]
  try {
    calculateSeasonSummary(bets)
  } catch (error) {
    errors.push(error instanceof Error ? error.message : 'Backup wager data is invalid.')
  }

  if (errors.length) return { data: null, errors }
  return {
    data: {
      bets,
      playerAliases: appData.playerAliases as PlayerAliasMap,
      theme: appData.theme as ThemePreference,
    },
    errors: [],
  }
}

export function betFingerprint(bet: NewBet | Bet): string {
  return JSON.stringify([
    bet.date,
    bet.originalPlayerName?.trim().toLocaleLowerCase() ?? null,
    bet.canonicalPlayerName?.trim().toLocaleLowerCase() ?? null,
    bet.originalPick.trim().replace(/\s+/g, ' ').toLocaleLowerCase(),
    bet.market,
    bet.direction,
    bet.line,
    bet.oddsAmerican,
    bet.stakeUnits,
    bet.result,
    bet.classification,
    bet.isDejuicerParlay,
    bet.isHookLoss,
    bet.overnight,
    [...bet.collaborators].map((name) => name.trim().toLocaleLowerCase()).sort(),
    bet.sportsbook?.trim().toLocaleLowerCase() ?? null,
    bet.notes?.trim().toLocaleLowerCase() ?? null,
  ])
}

export function findDuplicateBetIds(candidate: NewBet | Bet, existingBets: readonly Bet[]): string[] {
  const fingerprint = betFingerprint(candidate)
  return existingBets.filter((bet) => betFingerprint(bet) === fingerprint).map((bet) => bet.id)
}

export function planBackupRestore(
  currentBets: readonly Bet[],
  backupBets: readonly Bet[],
  mode: 'merge' | 'replace',
  skipDuplicates: boolean,
): BackupRestorePlan {
  if (mode === 'replace') return { bets: [...backupBets], duplicateIds: [], idConflicts: [] }

  const result = [...currentBets]
  const ids = new Map(currentBets.map((bet) => [bet.id, bet]))
  const fingerprints = new Set(currentBets.map(betFingerprint))
  const duplicateIds: string[] = []
  const idConflicts: string[] = []
  for (const bet of backupBets) {
    const sameId = ids.get(bet.id)
    if (sameId) {
      if (betFingerprint(sameId) === betFingerprint(bet)) duplicateIds.push(bet.id)
      else idConflicts.push(bet.id)
      continue
    }
    const fingerprint = betFingerprint(bet)
    if (fingerprints.has(fingerprint)) {
      duplicateIds.push(bet.id)
      if (skipDuplicates) continue
    }
    result.push(bet)
    ids.set(bet.id, bet)
    fingerprints.add(fingerprint)
  }
  return { bets: result, duplicateIds, idConflicts }
}

function csvCell(value: unknown): string {
  const text = Array.isArray(value) ? value.join('; ') : value === null || value === undefined ? '' : String(value)
  return `"${text.replaceAll('"', '""')}"`
}

export function betsToCsv(bets: readonly Bet[]): string {
  const header = ['id', ...csvColumns].map(csvCell).join(',')
  const rows = bets.map((bet) => [
    bet.id,
    ...csvColumns.map((column) => bet[column]),
  ].map(csvCell).join(','))
  return `\uFEFF${[header, ...rows].join('\r\n')}`
}

export function downloadTextFile(filename: string, contents: string, mimeType: string): void {
  const blob = new Blob([contents], { type: mimeType })
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = filename
  document.body.appendChild(anchor)
  anchor.click()
  anchor.remove()
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
}

