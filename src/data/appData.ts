import { calculateSeasonSummary } from '../utils/analytics'
import type { Bet } from '../types/bet'
import { BET_CLASSIFICATIONS, BET_DIRECTIONS, BET_MARKETS, BET_RESULTS } from '../types/bet'
import { DEFAULT_PLAYER_ALIASES, mergePlayerAliases, normalizeAliasKey, resolvePlayerAlias } from './playerAliases'
import type { PlayerAliasMap } from './playerAliases'
import { historicalBets } from './historicalBets'

export const APP_DATA_STORAGE_KEY = 'courtside-iq:app-data:v1'
export type ThemePreference = 'light' | 'dark'

let persistenceErrorSnapshot: string | null = null
const persistenceErrorSubscribers = new Set<() => void>()

export function subscribeToPersistenceError(subscriber: () => void): () => void {
  persistenceErrorSubscribers.add(subscriber)
  return () => persistenceErrorSubscribers.delete(subscriber)
}

export function getPersistenceError(): string | null {
  return persistenceErrorSnapshot
}

export function reportPersistenceError(error: string | null): void {
  if (persistenceErrorSnapshot === error) return
  persistenceErrorSnapshot = error
  for (const subscriber of persistenceErrorSubscribers) subscriber()
}

export interface AppData {
  bets: Bet[]
  playerAliases: PlayerAliasMap
  theme: ThemePreference
  persistenceError: string | null
  persistenceEnabled: boolean
}

interface StoredAppData {
  version: 1
  bets: Bet[]
  playerAliases: PlayerAliasMap
  theme?: ThemePreference
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function isBet(value: unknown): value is Bet {
  if (!isRecord(value)) return false
  return (
    typeof value.id === 'string' &&
    typeof value.date === 'string' &&
    (value.originalPlayerName === null || typeof value.originalPlayerName === 'string') &&
    (value.canonicalPlayerName === null || typeof value.canonicalPlayerName === 'string') &&
    typeof value.originalPick === 'string' &&
    (value.market === null || BET_MARKETS.includes(value.market as (typeof BET_MARKETS)[number])) &&
    BET_DIRECTIONS.includes(value.direction as (typeof BET_DIRECTIONS)[number]) &&
    (value.line === null || typeof value.line === 'number') &&
    typeof value.oddsAmerican === 'number' &&
    typeof value.stakeUnits === 'number' &&
    BET_RESULTS.includes(value.result as (typeof BET_RESULTS)[number]) &&
    BET_CLASSIFICATIONS.includes(value.classification as (typeof BET_CLASSIFICATIONS)[number]) &&
    typeof value.isDejuicerParlay === 'boolean' &&
    typeof value.isHookLoss === 'boolean' &&
    typeof value.overnight === 'boolean' &&
    Array.isArray(value.collaborators) &&
    value.collaborators.every((name) => typeof name === 'string') &&
    (value.sportsbook === undefined || typeof value.sportsbook === 'string') &&
    (value.notes === undefined || typeof value.notes === 'string')
  )
}

function isPlayerAliasMap(value: unknown): value is PlayerAliasMap {
  return isRecord(value) && Object.values(value).every((name) => typeof name === 'string' && name.trim() !== '')
}

function isStoredAppData(value: unknown): value is StoredAppData {
  return (
    isRecord(value) &&
    value.version === 1 &&
    Array.isArray(value.bets) &&
    value.bets.every(isBet) &&
    isPlayerAliasMap(value.playerAliases) &&
    (value.theme === undefined || value.theme === 'light' || value.theme === 'dark')
  )
}

function describeStorageError(error: unknown): string {
  return error instanceof Error ? error.message : 'An unknown browser storage error occurred.'
}

function fallbackAppData(error: unknown): AppData {
  return {
    bets: withResolvedAliases(historicalBets, DEFAULT_PLAYER_ALIASES),
    playerAliases: DEFAULT_PLAYER_ALIASES,
    theme: 'light',
    persistenceError: `Could not load saved wagers: ${describeStorageError(error)}. Historical data is available for this session; saved data was not overwritten.`,
    persistenceEnabled: false,
  }
}

function withResolvedAliases(bets: readonly Bet[], aliases: PlayerAliasMap): Bet[] {
  return bets.map((bet) => {
    if (bet.market === 'PARLAY' || bet.canonicalPlayerName?.trim()) return { ...bet }
    return {
      ...bet,
      canonicalPlayerName: resolvePlayerAlias(bet.originalPlayerName, aliases),
    }
  })
}

function aliasesMatch(left: PlayerAliasMap, right: PlayerAliasMap): boolean {
  const normalized = (aliases: PlayerAliasMap) => Object.entries(aliases)
    .map(([alias, canonicalName]) => [normalizeAliasKey(alias), canonicalName] as const)
    .sort(([leftKey], [rightKey]) => leftKey.localeCompare(rightKey))
  const leftEntries = normalized(left)
  const rightEntries = normalized(right)
  return leftEntries.length === rightEntries.length &&
    leftEntries.every(([key, value], index) => key === rightEntries[index][0] && value === rightEntries[index][1])
}

export function loadAppData(storage: Storage): AppData {
  try {
    const raw = storage.getItem(APP_DATA_STORAGE_KEY)
    if (raw === null) {
      return {
        bets: withResolvedAliases(historicalBets, DEFAULT_PLAYER_ALIASES),
        playerAliases: DEFAULT_PLAYER_ALIASES,
        theme: 'light',
        persistenceError: null,
        persistenceEnabled: true,
      }
    }

    const parsed: unknown = JSON.parse(raw)
    if (!isStoredAppData(parsed)) {
      throw new Error('Saved Courtside IQ data has an unsupported format.')
    }
    calculateSeasonSummary(parsed.bets)
    const playerAliases = mergePlayerAliases(parsed.playerAliases)
    const bets = withResolvedAliases(parsed.bets, playerAliases)
    const hasAliasChanges = !aliasesMatch(parsed.playerAliases, playerAliases)
    const hasResolvedPlayers = bets.some((bet, index) => bet.canonicalPlayerName !== parsed.bets[index].canonicalPlayerName)
    if (hasAliasChanges || hasResolvedPlayers) {
      try {
        saveAppData(storage, bets, playerAliases, parsed.theme ?? 'light')
      } catch (error) {
        return {
          bets,
          playerAliases,
          theme: parsed.theme ?? 'light',
          persistenceError: `Could not persist player alias updates: ${describeStorageError(error)}. Saved wagers remain available for this session.`,
          persistenceEnabled: false,
        }
      }
    }
    return {
      bets,
      playerAliases,
      theme: parsed.theme ?? 'light',
      persistenceError: null,
      persistenceEnabled: true,
    }
  } catch (error) {
    return fallbackAppData(error)
  }
}

export function loadBrowserAppData(): AppData {
  try {
    return loadAppData(window.localStorage)
  } catch (error) {
    return fallbackAppData(error)
  }
}

export function saveAppData(
  storage: Storage,
  bets: readonly Bet[],
  playerAliases: PlayerAliasMap,
  theme: ThemePreference = 'light',
): void {
  const data: StoredAppData = {
    version: 1,
    bets: [...bets],
    playerAliases,
    theme,
  }
  storage.setItem(APP_DATA_STORAGE_KEY, JSON.stringify(data))
}
