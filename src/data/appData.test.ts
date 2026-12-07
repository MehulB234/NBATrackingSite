import { beforeEach, describe, expect, it } from 'vitest'
import { APP_DATA_STORAGE_KEY, loadAppData, saveAppData } from './appData'
import { createMemoryStorage } from '../test/memoryStorage'

const storage = createMemoryStorage()

describe('persisted dashboard data', () => {
  beforeEach(() => {
    storage.clear()
  })

  it('seeds the actual historical wagers once and resolves only configured aliases', () => {
    const data = loadAppData(storage)

    expect(data.persistenceError).toBeNull()
    expect(data.persistenceEnabled).toBe(true)
    expect(data.bets).toHaveLength(146)
    expect(data.bets[0].id).toBe('historical-001')
    expect(data.bets.at(-1)?.id).toBe('historical-146')
    expect(data.bets.every((bet, index, bets) => index === 0 || bets[index - 1].date <= bet.date)).toBe(true)

    const paulGeorge = data.bets.find((bet) => bet.id === 'historical-003')
    const unresolvedPlayer = data.bets.find((bet) => bet.originalPlayerName === 'Duren')
    expect(paulGeorge).toMatchObject({
      originalPlayerName: 'PG',
      canonicalPlayerName: 'Paul George',
      originalPick: 'PG o2.5 3PM',
    })
    expect(unresolvedPlayer?.canonicalPlayerName).toBeNull()
  })

  it('persists wagers and aliases and never reseeds an intentionally empty saved wager list', () => {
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
    expect(loaded.playerAliases).toEqual({ Rook: 'Verified Player' })
    expect(JSON.parse(storage.getItem(APP_DATA_STORAGE_KEY) ?? '{}').bets).toEqual([])
  })

  it('does not overwrite malformed saved data when loading fails', () => {
    storage.setItem(APP_DATA_STORAGE_KEY, '{invalid')
    const loaded = loadAppData(storage)

    expect(loaded.persistenceEnabled).toBe(false)
    expect(loaded.persistenceError).toContain('Could not load saved wagers')
    expect(loaded.bets).toHaveLength(146)
    expect(storage.getItem(APP_DATA_STORAGE_KEY)).toBe('{invalid')
  })
})
