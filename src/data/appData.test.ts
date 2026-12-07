import { beforeEach, describe, expect, it } from 'vitest'
import { APP_DATA_STORAGE_KEY, loadAppData, saveAppData } from './appData'
import { DEFAULT_PLAYER_ALIASES } from './playerAliases'
import { createMemoryStorage } from '../test/memoryStorage'
import { calculatePlayerBreakdown, calculateSeasonSummary } from '../utils/analytics'
import { historicalBets } from './historicalBets'

const storage = createMemoryStorage()

describe('persisted dashboard data', () => {
  beforeEach(() => {
    storage.clear()
  })

  it('does not seed historical wagers when no browser data exists', () => {
    const data = loadAppData(storage)

    expect(data.bets).toEqual([])
    expect(data.playerAliases).toEqual(DEFAULT_PLAYER_ALIASES)
    expect(storage.getItem(APP_DATA_STORAGE_KEY)).toBeNull()
  })

  it('seeds actual historical wagers and resolves all confirmed single-player aliases', () => {
    saveAppData(storage, historicalBets, {})
    const data = loadAppData(storage)

    expect(data.persistenceError).toBeNull()
    expect(data.persistenceEnabled).toBe(true)
    expect(data.bets).toHaveLength(146)
    expect(data.bets[0].id).toBe('historical-001')
    expect(data.bets.at(-1)?.id).toBe('historical-146')
    expect(data.bets.every((bet, index, bets) => index === 0 || bets[index - 1].date <= bet.date)).toBe(true)

    const paulGeorge = data.bets.find((bet) => bet.id === 'historical-003')
    expect(paulGeorge).toMatchObject({
      originalPlayerName: 'PG',
      canonicalPlayerName: 'Paul George',
      originalPick: 'PG o2.5 3PM',
    })
    expect(data.bets
      .filter((bet) => bet.market !== 'PARLAY' && bet.originalPlayerName !== null)
      .every((bet) => bet.canonicalPlayerName)).toBe(true)
    expect(calculateSeasonSummary(data.bets)).toEqual(calculateSeasonSummary(historicalBets))
  })

  it('merges new defaults into saved data, keeps custom mappings, and resolves only previously unresolved players', () => {
    const original = historicalBets.map((bet) => ({ ...bet }))
    const unresolved = original.find((bet) => bet.originalPlayerName === 'Duren')
    const customResolved = original.find((bet) => bet.originalPlayerName === 'AJ')
    const manuallyResolved = original.find((bet) => bet.originalPlayerName === 'Chet')
    const parlay = original.find((bet) => bet.market === 'PARLAY')
    if (!unresolved || !customResolved || !manuallyResolved || !parlay) throw new Error('Historical regression fixture is incomplete.')
    unresolved.canonicalPlayerName = null
    customResolved.canonicalPlayerName = null
    manuallyResolved.canonicalPlayerName = 'Manually Verified Player'
    parlay.canonicalPlayerName = 'Parlay Player'
    const customAliases = { 'aJ': 'Custom AJ Mapping', 'My Alias': 'Custom Player' }
    saveAppData(storage, original, customAliases, 'dark')

    const data = loadAppData(storage)
    const stored = JSON.parse(storage.getItem(APP_DATA_STORAGE_KEY) ?? '{}')

    expect(data.playerAliases).toMatchObject({
      aJ: 'Custom AJ Mapping',
      'My Alias': 'Custom Player',
      Duren: DEFAULT_PLAYER_ALIASES.Duren,
    })
    expect(data.bets.find((bet) => bet.id === unresolved.id)).toMatchObject({
      originalPlayerName: unresolved.originalPlayerName,
      canonicalPlayerName: 'Jalen Duren',
      originalPick: unresolved.originalPick,
      id: unresolved.id,
    })
    expect(data.bets.find((bet) => bet.id === customResolved.id)?.canonicalPlayerName).toBe('Custom AJ Mapping')
    expect(data.bets.find((bet) => bet.id === manuallyResolved.id)?.canonicalPlayerName).toBe('Manually Verified Player')
    expect(data.bets.find((bet) => bet.id === parlay.id)?.canonicalPlayerName).toBe('Parlay Player')
    expect(calculatePlayerBreakdown(data.bets, data.playerAliases).some(
      (player) => player.canonicalPlayerName === 'Parlay Player',
    )).toBe(false)
    expect(data.bets.map((bet) => bet.id)).toEqual(original.map((bet) => bet.id))
    expect(data.theme).toBe('dark')
    expect(stored.bets).toEqual(data.bets)
    expect(stored.playerAliases).toEqual(data.playerAliases)
    expect(stored.theme).toBe('dark')
    expect(calculateSeasonSummary(data.bets)).toEqual(calculateSeasonSummary(original))
  })

  it('persists wagers and aliases and never reseeds an intentionally empty saved wager list', () => {
    saveAppData(storage, historicalBets, DEFAULT_PLAYER_ALIASES)
    const seed = loadAppData(storage)
    const newBet = {
      ...seed.bets[0],
      id: 'user-entered-wager',
      date: '2026-12-07',
      originalPick: 'Player over 20.5 points',
    }
    const aliases = { ...seed.playerAliases, Rookie: 'Verified Player' }

    saveAppData(storage, [newBet, ...seed.bets], aliases)
    const loadedWagers = loadAppData(storage)

    expect(loadedWagers.bets).toHaveLength(147)
    expect(loadedWagers.bets[0]).toMatchObject({
      id: 'user-entered-wager',
      originalPick: 'Player over 20.5 points',
    })
    expect(loadedWagers.playerAliases.Rookie).toBe('Verified Player')
    saveAppData(storage, loadedWagers.bets, loadedWagers.playerAliases, 'dark')
    expect(loadAppData(storage).theme).toBe('dark')

    saveAppData(storage, [], { Rook: 'Verified Player' })
    const loaded = loadAppData(storage)

    expect(loaded.bets).toEqual([])
    expect(loaded.playerAliases).toMatchObject({ Rook: 'Verified Player', ...DEFAULT_PLAYER_ALIASES })
    expect(JSON.parse(storage.getItem(APP_DATA_STORAGE_KEY) ?? '{}').bets).toEqual([])
  })

  it('does not overwrite malformed saved data when loading fails', () => {
    storage.setItem(APP_DATA_STORAGE_KEY, '{invalid')
    const loaded = loadAppData(storage)

    expect(loaded.persistenceEnabled).toBe(false)
    expect(loaded.persistenceError).toContain('Could not load saved wagers')
    expect(loaded.bets).toEqual([])
    expect(storage.getItem(APP_DATA_STORAGE_KEY)).toBe('{invalid')
  })
})
