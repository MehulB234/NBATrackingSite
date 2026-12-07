import { describe, expect, it, vi } from 'vitest'
import { historicalBets } from './historicalBets'
import { DEFAULT_PLAYER_ALIASES } from './playerAliases'
import { APP_DATA_STORAGE_KEY } from './appData'
import { makeBackup } from '../utils/dataManagement'
import { createMemoryStorage } from '../test/memoryStorage'
import { migrateWorkspace, parseMigrationBackup, readLocalMigrationData } from './migration'
import type { CloudWorkspace, SupabaseRepository } from './supabaseRepository'
import type { Bet } from '../types/bet'

function makeMigrationRepository(seed: Bet[] = []) {
  const bets = [...seed]
  const aliases: Record<string, string> = {}
  let migrationCompleted = false
  let theme: 'light' | 'dark' = 'light'
  let preferenceUpdatedAt: string | null = null
  const insertMigrationBets = vi.fn(async (_userId: string, incoming: readonly Bet[]) => {
    for (const bet of incoming) {
      if (!bets.some((existing) => existing.id === bet.id)) bets.push({ ...bet })
    }
  })
  const insertMigrationAliases = vi.fn(async (_userId: string, incoming: Readonly<Record<string, string>>) => {
    for (const [alias, canonicalName] of Object.entries(incoming)) {
      if (!Object.hasOwn(aliases, alias)) aliases[alias] = canonicalName
    }
  })
  const loadWorkspace = vi.fn(async (): Promise<CloudWorkspace> => ({
    bets: [...bets],
    playerAliases: { ...aliases },
    theme,
    preferenceUpdatedAt,
    migrationCompleted,
  }))
  const completeMigration = vi.fn(async (_userId: string, nextTheme: 'light' | 'dark', _expectedUpdatedAt: string | null) => {
    theme = nextTheme
    preferenceUpdatedAt = new Date().toISOString()
    migrationCompleted = true
  })
  const repository = {
    insertMigrationBets,
    insertMigrationAliases,
    loadWorkspace,
    completeMigration,
  } as unknown as SupabaseRepository
  return { repository, bets, aliases, insertMigrationBets, completeMigration }
}

describe('secure browser-to-cloud migration', () => {
  it('validates local storage and backup sources without reseeding missing data', () => {
    const storage = createMemoryStorage()
    expect(() => readLocalMigrationData(storage)).toThrow(/No saved browser data/)

    storage.setItem(APP_DATA_STORAGE_KEY, JSON.stringify({
      version: 1,
      bets: historicalBets,
      playerAliases: DEFAULT_PLAYER_ALIASES,
      theme: 'dark',
    }))
    const local = readLocalMigrationData(storage)
    expect(local.bets).toHaveLength(146)
    expect(local.theme).toBe('dark')

    const backup = makeBackup(historicalBets, DEFAULT_PLAYER_ALIASES, 'light')
    expect(parseMigrationBackup(backup).bets).toHaveLength(146)
    expect(() => parseMigrationBackup({ ...backup, appData: { ...backup.appData, bets: [{ ...historicalBets[0], oddsAmerican: 99 }] } }))
      .toThrow()
  })

  it('migrates verified wagers and aliases idempotently and marks completion only after confirmation', async () => {
    const fake = makeMigrationRepository()
    const source = {
      bets: historicalBets,
      playerAliases: DEFAULT_PLAYER_ALIASES,
      theme: 'dark' as const,
    }

    const first = await migrateWorkspace(fake.repository, 'authenticated-user', source)
    await expect(migrateWorkspace(fake.repository, 'authenticated-user', source))
      .rejects.toThrow(/already completed/)

    expect(fake.bets).toHaveLength(146)
    expect(new Set(fake.bets.map((bet) => bet.id)).size).toBe(146)
    expect(fake.insertMigrationBets).toHaveBeenCalledTimes(1)
    expect(fake.completeMigration).toHaveBeenCalledTimes(1)
    expect(first.migrationCompleted).toBe(true)
    expect(first.theme).toBe('dark')
    expect(first.bets.map((bet) => bet.id)).toEqual(historicalBets.map((bet) => bet.id))
  })

  it('allows a safe retry after partial upload and refuses same-ID cloud records with different data', async () => {
    const partial = makeMigrationRepository()
    let failOnce = true
    partial.insertMigrationBets.mockImplementation(async (_userId, incoming) => {
      for (const bet of incoming.slice(0, 20)) {
        if (!partial.bets.some((existing) => existing.id === bet.id)) partial.bets.push({ ...bet })
      }
      if (failOnce) {
        failOnce = false
        throw new Error('simulated partial batch failure')
      }
      for (const bet of incoming) {
        if (!partial.bets.some((existing) => existing.id === bet.id)) partial.bets.push({ ...bet })
      }
    })
    const source = { bets: historicalBets, playerAliases: DEFAULT_PLAYER_ALIASES, theme: 'light' as const }

    await expect(migrateWorkspace(partial.repository, 'authenticated-user', source)).rejects.toThrow('partial batch failure')
    expect(partial.completeMigration).not.toHaveBeenCalled()
    const retry = await migrateWorkspace(partial.repository, 'authenticated-user', source)
    expect(retry.migrationCompleted).toBe(true)
    expect(partial.bets).toHaveLength(146)

    const conflicting = { ...historicalBets[0], originalPick: 'Conflicting pre-existing row' }
    const conflictRepo = makeMigrationRepository([conflicting])
    await expect(migrateWorkspace(conflictRepo.repository, 'authenticated-user', source)).rejects.toThrow(/conflicting or missing wager IDs/)
    expect(conflictRepo.completeMigration).not.toHaveBeenCalled()
    expect(conflictRepo.bets[0].originalPick).toBe('Conflicting pre-existing row')
  })
})
