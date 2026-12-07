import { describe, expect, it } from 'vitest'
import { DEFAULT_PLAYER_ALIASES } from '../data/playerAliases'
import { parseDailyRecap } from './bulkImport'

describe('daily recap parser', () => {
  const options = { year: 2026, aliases: DEFAULT_PLAYER_ALIASES, existingBets: [] }

  it('parses dates, fractional stakes, signs, alternate lines, tags, and full market names', () => {
    const rows = parseDailyRecap(`
12/6 Bets

1u - Ajay o19.5 PA (-120) ✅ - Overnight
1/2u - Kenrich u16.5 PRA (+125) cashed - Overnight
0.25 units - Franz Wagner 15+ Points (+110) won - A1 Collab
1.5u - Ingram over 27.5 points and rebounds (-105) ❌ 🪝 - Gally Collab
`, options)

    expect(rows).toHaveLength(4)
    expect(rows[0].wager).toMatchObject({
      date: '2026-12-06', originalPlayerName: 'Ajay', market: 'PA', direction: 'over',
      line: 19.5, oddsAmerican: -120, stakeUnits: 1, result: 'win', overnight: true,
    })
    expect(rows[1].wager).toMatchObject({ market: 'PRA', direction: 'under', oddsAmerican: 125, stakeUnits: 0.5 })
    expect(rows[2].wager).toMatchObject({ originalPlayerName: 'Franz Wagner', market: 'PTS', direction: 'over', line: 15, collaborators: ['A1'] })
    expect(rows[3].wager).toMatchObject({
      originalPlayerName: 'Ingram', market: 'PR', result: 'loss', isHookLoss: true, collaborators: ['Gally'],
    })
    expect(rows.every((row) => row.errors.length === 0)).toBe(true)
  })

  it('advances the selected year across December to January and honors explicit years', () => {
    const rows = parseDailyRecap(`
12/31 Bets
1u - Player o1.5 PTS (-110) ✅
1/1 Bets
1u - Player o2.5 PTS (-110) ✅
1/2/2028 Bets
1u - Player o3.5 PTS (-110) ✅
`, options)

    expect(rows.map((row) => row.wager.date)).toEqual(['2026-12-31', '2027-01-01', '2028-01-02'])
  })

  it('marks unknown lines and invalid odds for manual review instead of discarding them', () => {
    const rows = parseDailyRecap(`
12/6 Bets
1u - A mystery wager (+90) ✅
not a wager line at all
Daily total: +4 units
12/6 record: 3-1 · +2.2u
# Closing recap
`, options)

    expect(rows).toHaveLength(2)
    expect(rows[0].errors).toContain('American odds must be an integer with an absolute value of at least 100.')
    expect(rows[0].warnings).toContain('Market was not recognized; select one or leave it unknown after review.')
    expect(rows[1].sourceLine).toContain('not a wager line')
    expect(rows[1].errors.length).toBeGreaterThan(0)
    expect(rows.some((row) => row.sourceLine.includes('Daily total'))).toBe(false)
  })

  it('parses parlay, ladder, lotto, hooks, pushes, pending results, collaborators, sportsbook, and notes', () => {
    const rows = parseDailyRecap(`
12/6 Bets
1u - Multi selection Dejuicer parlay (+450) cashed - A1 and Gally Collab - DraftKings - Notes: boosted
0.25u - Player 15+ rebounds (+900) missed - Lotto
0.5u - Player 20+ points (+300) ❌ 🪝 - Ladder
1u - Player o10.5 AST (-110) push
1u - Player u11.5 AST (-115) pending
`, options)

    expect(rows[0].wager).toMatchObject({
      market: 'PARLAY', originalPlayerName: null, classification: 'official',
      isDejuicerParlay: true, collaborators: ['A1', 'Gally'], sportsbook: 'DraftKings', notes: 'boosted',
    })
    expect(rows[1].wager.classification).toBe('lotto')
    expect(rows[2].wager).toMatchObject({ classification: 'ladder', result: 'loss', isHookLoss: true })
    expect(rows[3].wager.result).toBe('push')
    expect(rows[4].wager.result).toBe('pending')
  })

  it('warns about potential exact duplicates but preserves legitimate repeat choices', () => {
    const recap = '12/6 Bets\n1u - Ajay o19.5 PA (-120) ✅ - Overnight'
    const parsed = parseDailyRecap(recap, options)[0]
    const existing = { ...parsed.wager, id: 'existing-id' }
    const rows = parseDailyRecap(recap, { ...options, existingBets: [existing] })

    expect(rows).toHaveLength(1)
    expect(rows[0].duplicateIds).toContain(existing.id)
    expect(rows[0].included).toBe(false)
  })
})
