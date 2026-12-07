import { describe, expect, it } from 'vitest'
import { historicalBets } from '../data/historicalBets'
import { DEFAULT_PLAYER_ALIASES } from '../data/playerAliases'
import {
  betsToCsv,
  findDuplicateBetIds,
  makeBackup,
  planBackupRestore,
  validateBackup,
} from './dataManagement'

describe('wager exports and backups', () => {
  it('creates a versioned backup with wagers, aliases, and theme and validates round trips', () => {
    const backup = makeBackup(historicalBets, DEFAULT_PLAYER_ALIASES, 'dark', '2026-12-07T12:00:00.000Z')
    const result = validateBackup(JSON.parse(JSON.stringify(backup)))

    expect(backup.backupVersion).toBe(1)
    expect(result.errors).toEqual([])
    expect(result.data).toMatchObject({
      bets: historicalBets,
      playerAliases: DEFAULT_PLAYER_ALIASES,
      theme: 'dark',
    })
  })

  it('does not export cloud concurrency tokens in portable backups', () => {
    const cloudWager = { ...historicalBets[0], updatedAt: '2026-12-07T12:00:00.000Z' }
    const backup = makeBackup([cloudWager], DEFAULT_PLAYER_ALIASES, 'light')

    expect(backup.appData.bets[0]).not.toHaveProperty('updatedAt')
  })

  it('rejects invalid backups without returning partial data', () => {
    const invalid = makeBackup([{ ...historicalBets[0], oddsAmerican: 99 }], DEFAULT_PLAYER_ALIASES, 'light')
    const result = validateBackup(invalid)

    expect(result.data).toBeNull()
    expect(result.errors.join(' ')).toContain('American odds')
  })

  it('plans merge and replace without mutating either input and reports ID conflicts', () => {
    const current = [historicalBets[0]]
    const incoming = [historicalBets[1], { ...historicalBets[0], originalPick: 'Different selection' }]
    const merge = planBackupRestore(current, incoming, 'merge', true)
    const replace = planBackupRestore(current, incoming, 'replace', true)

    expect(merge.bets.map((bet) => bet.id)).toEqual([current[0].id, incoming[0].id])
    expect(merge.idConflicts).toContain(current[0].id)
    expect(replace.bets).toEqual(incoming)
    expect(current).toHaveLength(1)
    expect(incoming).toHaveLength(2)
  })

  it('detects exact duplicate wagers but supports explicitly including repeated picks', () => {
    const first = historicalBets[0]
    const sameWager = { ...first, id: 'another-id' }

    expect(findDuplicateBetIds(sameWager, [first])).toEqual([first.id])
    expect(planBackupRestore([first], [sameWager], 'merge', true).bets).toEqual([first])
    expect(planBackupRestore([first], [sameWager], 'merge', false).bets).toHaveLength(2)
  })

  it('exports all wager fields as escaped CSV', () => {
    const wager = {
      ...historicalBets[0],
      originalPick: 'Player "quoted", pick',
      collaborators: ['A1', 'Gally'],
      notes: 'First line\nsecond line',
    }
    const csv = betsToCsv([wager])

    expect(csv.startsWith('\uFEFF"id","date"')).toBe(true)
    expect(csv).toContain('"Player ""quoted"", pick"')
    expect(csv).toContain('"A1; Gally"')
    expect(csv).toContain('"First line\nsecond line"')
  })
})
