import type { SupabaseClient } from '@supabase/supabase-js'
import { BET_CLASSIFICATIONS, BET_DIRECTIONS, BET_MARKETS, BET_RESULTS } from '../types/bet'
import type { Bet } from '../types/bet'
import type { PublicBet } from '../types/publicBet'
import { validateNewBet } from '../utils/betValidation'

const pageSize = 500
const publicWagerFields = new Set([
  'id',
  'date',
  'original_player_name',
  'canonical_player_name',
  'original_pick',
  'market',
  'direction',
  'line',
  'odds_american',
  'stake_units',
  'result',
  'classification',
  'is_dejuicer_parlay',
  'is_hook_loss',
  'overnight',
  'collaborators',
  'sportsbook',
])

export class PublicRepositoryError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'PublicRepositoryError'
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function requiredString(row: Record<string, unknown>, key: string): string {
  const value = row[key]
  if (typeof value !== 'string') throw new PublicRepositoryError(`Public wager has an invalid ${key} field.`)
  return value
}

function nullableString(row: Record<string, unknown>, key: string): string | null {
  const value = row[key]
  if (value === null) return null
  if (typeof value !== 'string') throw new PublicRepositoryError(`Public wager has an invalid ${key} field.`)
  return value
}

function nullableNumber(row: Record<string, unknown>, key: string): number | null {
  const value = row[key]
  if (value === null) return null
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    throw new PublicRepositoryError(`Public wager has an invalid ${key} field.`)
  }
  return value
}

function requiredNumber(row: Record<string, unknown>, key: string): number {
  const value = row[key]
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    throw new PublicRepositoryError(`Public wager has an invalid ${key} field.`)
  }
  return value
}

function publicWagerToBet(value: unknown): PublicBet {
  if (!isRecord(value)) throw new PublicRepositoryError('Public interface returned a malformed wager.')
  const unexpectedField = Object.keys(value).find((key) => !publicWagerFields.has(key))
  if (unexpectedField) {
    throw new PublicRepositoryError(`Public interface returned a non-public field: ${unexpectedField}.`)
  }

  const market = nullableString(value, 'market')
  const direction = requiredString(value, 'direction')
  const result = requiredString(value, 'result')
  const classification = requiredString(value, 'classification')
  const collaborators = value.collaborators
  const isDejuicerParlay = value.is_dejuicer_parlay
  const isHookLoss = value.is_hook_loss
  const overnight = value.overnight
  const sportsbook = nullableString(value, 'sportsbook')
  if ((market !== null && !BET_MARKETS.includes(market as (typeof BET_MARKETS)[number])) ||
      !BET_DIRECTIONS.includes(direction as (typeof BET_DIRECTIONS)[number]) ||
      !BET_RESULTS.includes(result as (typeof BET_RESULTS)[number]) ||
      !BET_CLASSIFICATIONS.includes(classification as (typeof BET_CLASSIFICATIONS)[number]) ||
      !Array.isArray(collaborators) || !collaborators.every((name) => typeof name === 'string') ||
      typeof isDejuicerParlay !== 'boolean' || typeof isHookLoss !== 'boolean' || typeof overnight !== 'boolean') {
    throw new PublicRepositoryError('Public interface returned unsupported wager values.')
  }

  const wager: PublicBet = {
    id: requiredString(value, 'id'),
    date: requiredString(value, 'date'),
    originalPlayerName: nullableString(value, 'original_player_name'),
    canonicalPlayerName: nullableString(value, 'canonical_player_name'),
    originalPick: requiredString(value, 'original_pick'),
    market: market as Bet['market'],
    direction: direction as Bet['direction'],
    line: nullableNumber(value, 'line'),
    oddsAmerican: requiredNumber(value, 'odds_american'),
    stakeUnits: requiredNumber(value, 'stake_units'),
    result: result as Bet['result'],
    classification: classification as Bet['classification'],
    isDejuicerParlay,
    isHookLoss,
    overnight,
    collaborators,
    ...(sportsbook !== null ? { sportsbook } : {}),
  }
  const validationErrors = validateNewBet(wager)
  if (validationErrors.length) {
    throw new PublicRepositoryError(`Public wager ${wager.id} failed validation: ${validationErrors.join(' ')}`)
  }
  return wager
}

export function createPublicBetRepository(client: SupabaseClient) {
  return {
    async loadPublicBets(): Promise<PublicBet[]> {
      const wagers: PublicBet[] = []
      for (let offset = 0; ; offset += pageSize) {
        const { data, error } = await client.rpc('public_wagers_page', {
          p_limit: pageSize,
          p_offset: offset,
        })
        if (error) throw new PublicRepositoryError(`Public wager data could not be loaded: ${error.message}`)
        if (!Array.isArray(data)) throw new PublicRepositoryError('Public interface returned an invalid page.')
        const page = data.map((item) => {
          if (!isRecord(item) || Object.keys(item).length !== 1 || !('wager' in item)) {
            throw new PublicRepositoryError('Public interface returned an unexpected response shape.')
          }
          return publicWagerToBet(item.wager)
        })
        wagers.push(...page)
        if (page.length < pageSize) break
      }
      if (new Set(wagers.map(({ id }) => id)).size !== wagers.length) {
        throw new PublicRepositoryError('Public interface returned duplicate wager IDs across pages.')
      }
      return wagers
    },
  }
}

export type PublicBetRepository = ReturnType<typeof createPublicBetRepository>
