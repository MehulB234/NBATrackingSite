import { describe, expect, it } from 'vitest'
import type { Bet } from '../types/bet'
import {
  calculateBetSettlement,
  calculateCollaborationAnalytics,
  calculateComboPropBreakdown,
  calculateDailySummaries,
  calculateDejuicerParlayBreakdown,
  calculateDirectionBreakdown,
  calculateHistoricalDrawdown,
  calculateHookLossAnalytics,
  calculateLadderBreakdown,
  calculateLottoBreakdown,
  calculateMarketBreakdown,
  calculateMarketDirectionBreakdown,
  calculateMonthlySummaries,
  calculateOfficialStreaks,
  calculatePlayerBreakdown,
  calculateSeasonSummary,
  calculateSingleStatBreakdown,
  calculateTimingAnalytics,
  formatPercentage,
  formatUnits,
  getCumulativeProfitSeries,
  getUnresolvedPlayerAliases,
} from './analytics'
import { resolvePlayerAlias } from '../data/playerAliases'
import { historicalBets } from '../data/historicalBets'

function makeBet(id: string, overrides: Partial<Omit<Bet, 'id'>> = {}): Bet {
  return {
    id,
    date: '2026-10-20',
    originalPlayerName: 'PG',
    canonicalPlayerName: 'Paul George',
    originalPick: 'PG over 25.5 points',
    market: 'PTS',
    direction: 'over',
    line: 25.5,
    oddsAmerican: -110,
    stakeUnits: 1,
    result: 'win',
    classification: 'official',
    isDejuicerParlay: false,
    isHookLoss: false,
    overnight: false,
    collaborators: [],
    ...overrides,
  }
}

const seasonBets: Bet[] = [
  makeBet('positive', { oddsAmerican: 150, stakeUnits: 1.25, overnight: true, collaborators: ['A1', 'Gally'] }),
  makeBet('negative-fractional', {
    originalPlayerName: 'Franz', canonicalPlayerName: 'Franz Wagner',
    originalPick: 'Franz under 4.5 assists', market: 'AST', direction: 'under', line: 4.5,
    oddsAmerican: -110, stakeUnits: 0.5, collaborators: ['Gally'],
  }),
  makeBet('hook-loss', {
    date: '2026-10-21', originalPlayerName: 'AD', canonicalPlayerName: 'Anthony Davis',
    originalPick: 'AD over 9.5 rebounds', market: 'REB', direction: 'over', line: 9.5,
    oddsAmerican: -120, stakeUnits: 0.75, result: 'loss', isHookLoss: true,
    overnight: true, collaborators: ['A1', 'Gally'],
  }),
  makeBet('push', {
    date: '2026-11-02', originalPlayerName: 'Quickley', canonicalPlayerName: 'Immanuel Quickley',
    originalPick: 'Quickley under 2.5 threes', market: '3PM', direction: 'under', line: 2.5,
    oddsAmerican: -100, stakeUnits: 2, result: 'push',
  }),
  makeBet('pending', {
    date: '2026-11-03', originalPlayerName: 'New Player', canonicalPlayerName: null,
    originalPick: 'New Player over 20.5 points', oddsAmerican: 100, stakeUnits: 5, result: 'pending',
  }),
  makeBet('ladder-win', {
    date: '2026-11-04', originalPlayerName: 'PJ', canonicalPlayerName: 'PJ Washington',
    originalPick: 'PJ alternate points line', oddsAmerican: 200, stakeUnits: 0.5,
    classification: 'ladder', collaborators: ['A1'],
  }),
  makeBet('lotto-win', {
    date: '2026-11-05', originalPlayerName: 'AD', canonicalPlayerName: 'Anthony Davis',
    originalPick: 'AD PRA longshot', market: 'PRA', direction: 'over', line: 44.5,
    oddsAmerican: 300, stakeUnits: 0.25, classification: 'lotto',
    overnight: true, collaborators: ['Rook'],
  }),
  makeBet('lotto-loss', {
    date: '2026-11-06', originalPlayerName: 'PG', canonicalPlayerName: 'Paul George',
    originalPick: 'PG points longshot', market: 'PTS', direction: 'under', line: 30.5,
    oddsAmerican: -110, stakeUnits: 0.5, result: 'loss', classification: 'lotto',
  }),
  makeBet('combo-prop', {
    date: '2026-11-07', originalPlayerName: 'Franz', canonicalPlayerName: 'Franz Wagner',
    originalPick: 'Franz over 35.5 PRA', market: 'PRA', direction: 'over', line: 35.5,
    oddsAmerican: 100, stakeUnits: 1, collaborators: ['Rook'],
  }),
  makeBet('dejuicer-parlay', {
    date: '2026-11-08', originalPlayerName: null, canonicalPlayerName: null,
    originalPick: 'Player prop combined with another selection', market: 'PARLAY',
    direction: 'not_applicable', line: null, oddsAmerican: 250, stakeUnits: 1,
    isDejuicerParlay: true, collaborators: ['A1', 'Rook'],
  }),
  makeBet('loss-after-peak', {
    date: '2026-11-09', originalPlayerName: 'AD', canonicalPlayerName: 'Anthony Davis',
    originalPick: 'AD under 24.5 points', market: 'PTS',
    direction: 'under', line: 24.5, oddsAmerican: 100, stakeUnits: 0.5,
    result: 'loss',
  }),
]

describe('bet settlement and season financials', () => {
  it('matches the independent historical dataset regression totals', () => {
    const summary = calculateSeasonSummary(historicalBets)
    const timing = calculateTimingAnalytics(historicalBets)
    const collaboration = calculateCollaborationAnalytics(historicalBets)
    const a1 = collaboration.individual.find(({ collaborator }) => collaborator === 'A1')
    const gally = collaboration.individual.find(({ collaborator }) => collaborator === 'Gally')
    const hooks = calculateHookLossAnalytics(historicalBets)

    expect(summary.totalWagers).toBe(146)
    expect(summary.officialRecord.wins).toBe(89)
    expect(summary.officialRecord.losses).toBe(52)
    expect(formatPercentage(summary.winPercentage)).toBe('63.12%')
    expect(summary.unitsWagered).toBe(137.49)
    expect(summary.netProfit).toBeCloseTo(23.594774415793484, 12)
    expect(formatPercentage(summary.roi)).toBe('17.16%')
    expect(summary.ladderRecord.wins).toBe(0)
    expect(summary.ladderRecord.losses).toBe(2)
    expect(formatPercentage(summary.ladderRecord.winPercentage)).toBe('0.00%')
    expect(summary.ladderRecord.netProfit).toBe(-0.35)
    expect(formatPercentage(summary.ladderRecord.roi)).toBe('-100.00%')
    expect(summary.lottoRecord.wins).toBe(0)
    expect(summary.lottoRecord.losses).toBe(3)
    expect(formatPercentage(summary.lottoRecord.winPercentage)).toBe('0.00%')
    expect(summary.lottoRecord.netProfit).toBeCloseTo(-0.45, 12)
    expect(formatPercentage(summary.lottoRecord.roi)).toBe('-100.00%')

    expect(timing.overnight.officialRecord.wins).toBe(31)
    expect(timing.overnight.officialRecord.losses).toBe(9)
    expect(timing.overnight.netProfit).toBeCloseTo(16.379926, 6)
    expect(timing.dayOf.officialRecord.wins).toBe(58)
    expect(timing.dayOf.officialRecord.losses).toBe(43)
    expect(timing.dayOf.netProfit).toBeCloseTo(7.214848, 6)

    expect(a1?.overall.officialRecord.wins).toBe(7)
    expect(a1?.overall.officialRecord.losses).toBe(2)
    expect(gally?.overall.officialRecord.wins).toBe(3)
    expect(gally?.overall.officialRecord.losses).toBe(0)
    expect(hooks.totalHookLosses).toBe(8)
    expect(hooks.unitsLost).toBe(7.5)
  })

  it('calculates positive and negative American odds without rounding intermediates', () => {
    const positive = calculateSeasonSummary([makeBet('positive', { oddsAmerican: 150, stakeUnits: 1.25 })])
    const negative = calculateSeasonSummary([makeBet('negative', { oddsAmerican: -110, stakeUnits: 0.5 })])

    expect(positive.netProfit).toBe(1.875)
    expect(negative.netProfit).toBe(50 / 110)
    expect(negative.netProfit).not.toBe(0.45)
  })

  it('calculates wins, full-stake losses, and fractional stake settlements', () => {
    const wins = calculateBetSettlement(makeBet('win', { oddsAmerican: -125, stakeUnits: 0.375 }))
    const losses = calculateBetSettlement(makeBet('loss', { result: 'loss', stakeUnits: 0.375 }))

    expect(wins).toEqual({ returnedUnits: 0.675, netProfitUnits: 0.3 })
    expect(losses).toEqual({ returnedUnits: 0, netProfitUnits: -0.375 })
  })

  it('returns a push stake in full and represents pending bets as unsettled', () => {
    expect(calculateBetSettlement(makeBet('push', { result: 'push', stakeUnits: 1.375 }))).toEqual({
      returnedUnits: 1.375,
      netProfitUnits: 0,
    })
    expect(calculateBetSettlement(makeBet('pending', { result: 'pending' }))).toBeNull()
  })

  it('counts hook losses as ordinary full-stake losses and tracks hook frequency', () => {
    const summary = calculateSeasonSummary([
      makeBet('hook', { result: 'loss', isHookLoss: true, stakeUnits: 0.375 }),
      makeBet('regular-loss', { result: 'loss', stakeUnits: 1 }),
    ])
    const hookStats = calculateHookLossAnalytics([
      makeBet('hook', { result: 'loss', isHookLoss: true, stakeUnits: 0.375 }),
      makeBet('regular-loss', { result: 'loss', stakeUnits: 1 }),
    ])

    expect(summary.officialRecord.losses).toBe(2)
    expect(summary.netProfit).toBe(-1.375)
    expect(hookStats).toEqual({
      totalHookLosses: 1,
      settledWagers: 2,
      hookLossFrequency: 50,
      unitsLost: 0.375,
      netProfit: -0.375,
    })
  })

  it('excludes pending bets from settled financial totals', () => {
    const summary = calculateSeasonSummary([
      makeBet('settled', { oddsAmerican: 100, stakeUnits: 1 }),
      makeBet('pending', { result: 'pending', stakeUnits: 20 }),
    ])

    expect(summary.totalWagers).toBe(2)
    expect(summary.settledWagers).toBe(1)
    expect(summary.pendingWagers).toBe(1)
    expect(summary.unitsWagered).toBe(1)
    expect(summary.unitsReturned).toBe(2)
    expect(summary.netProfit).toBe(1)
  })

  it('excludes pushes from ROI stake while counting their wagered and returned units', () => {
    const summary = calculateSeasonSummary([
      makeBet('win', { oddsAmerican: 100, stakeUnits: 0.5 }),
      makeBet('push', { result: 'push', stakeUnits: 2 }),
    ])

    expect(summary.netProfit).toBe(0.5)
    expect(summary.unitsWagered).toBe(2.5)
    expect(summary.roiUnitsWagered).toBe(0.5)
    expect(summary.unitsReturned).toBe(3)
    expect(summary.roi).toBe(100)
    expect(summary.officialRecord.pushes).toBe(1)
  })

  it('excludes ladders and lottos from official win percentage but includes their finances overall', () => {
    const summary = calculateSeasonSummary(seasonBets)

    expect(summary.totalWagers).toBe(11)
    expect(summary.pendingWagers).toBe(1)
    expect(summary.unitsWagered).toBe(8.25)
    expect(summary.roiUnitsWagered).toBe(6.25)
    expect(summary.unitsReturned).toBeCloseTo(14.079545454545455)
    expect(summary.netProfit).toBeCloseTo(5.829545454545455)
    expect(summary.officialRecord.wins).toBe(4)
    expect(summary.officialRecord.losses).toBe(2)
    expect(summary.officialRecord.pushes).toBe(1)
    expect(summary.officialRecord.winPercentage).toBeCloseTo(400 / 6)
    expect(summary.ladderRecord.wins).toBe(1)
    expect(summary.ladderRecord.winPercentage).toBe(100)
    expect(summary.lottoRecord.wins).toBe(1)
    expect(summary.lottoRecord.losses).toBe(1)
    expect(summary.lottoRecord.winPercentage).toBe(50)
  })

  it('counts only settled wins and losses in classification records while tracking pushes separately', () => {
    const ladder = calculateLadderBreakdown([
      makeBet('ladder-loss', { classification: 'ladder', result: 'loss' }),
      makeBet('ladder-push', { classification: 'ladder', result: 'push' }),
      makeBet('ladder-pending', { classification: 'ladder', result: 'pending' }),
    ])

    expect(ladder.ladderRecord).toMatchObject({
      totalWagers: 3,
      settledWagers: 2,
      wins: 0,
      losses: 1,
      pushes: 1,
      winPercentage: 0,
    })
  })

  it('does not double-count wagers with overlapping collaborators', () => {
    const summary = calculateSeasonSummary(seasonBets)
    const allStake = seasonBets.filter((bet) => bet.result !== 'pending').reduce((sum, bet) => sum + bet.stakeUnits, 0)
    const allProfit = seasonBets.reduce((sum, bet) => {
      if (bet.result === 'pending' || bet.result === 'push') return sum
      if (bet.result === 'loss') return sum - bet.stakeUnits
      return sum + (bet.oddsAmerican > 0
        ? bet.stakeUnits * bet.oddsAmerican / 100
        : bet.stakeUnits * 100 / Math.abs(bet.oddsAmerican))
    }, 0)

    expect(summary.unitsWagered).toBe(allStake)
    expect(summary.netProfit).toBe(allProfit)
    expect(summary.totalWagers).toBe(seasonBets.length)
  })
})

describe('market, timing, and collaboration analytics', () => {
  it('separates combo props from dejuicer parlays and reports single-stat markets', () => {
    const combo = calculateComboPropBreakdown(seasonBets)
    const singles = calculateSingleStatBreakdown(seasonBets)
    const dejuicers = calculateDejuicerParlayBreakdown(seasonBets)
    const markets = calculateMarketBreakdown(seasonBets)

    expect(combo.totalWagers).toBe(2)
    expect(combo.officialRecord.wins).toBe(1)
    expect(dejuicers.totalWagers).toBe(1)
    expect(dejuicers.netProfit).toBe(2.5)
    expect(singles.totalWagers).toBe(8)
    expect(markets.map(({ market }) => market)).toEqual([
      'PTS', 'REB', 'AST', '3PM', 'PR', 'PA', 'RA', 'PRA', 'PARLAY', null,
    ])
    expect(markets.find(({ market }) => market === 'PARLAY')?.totalWagers).toBe(1)
    expect(markets.find(({ market }) => market === 'PTS')?.lottoRecord.losses).toBe(1)
  })

  it('breaks down overs and unders within each statistical market', () => {
    const directions = calculateDirectionBreakdown(seasonBets)
    const marketDirections = calculateMarketDirectionBreakdown(seasonBets)

    expect(directions.map(({ direction }) => direction)).toEqual(['over', 'under'])
    expect(marketDirections.find(({ market, direction }) => market === 'PTS' && direction === 'under')?.summary.lottoRecord.losses).toBe(1)
    expect(marketDirections.some(({ market }) => market === 'PRA')).toBe(true)
    expect(marketDirections.map(({ market }) => market)).toContain('PTS')
  })

  it('summarizes applicable directions with official records and all-classification financials', () => {
    const directions = calculateDirectionBreakdown([
      makeBet('official-over-win'),
      makeBet('ladder-over-loss', { classification: 'ladder', result: 'loss', stakeUnits: 0.25 }),
      makeBet('lotto-over-push', { classification: 'lotto', result: 'push', stakeUnits: 0.25 }),
      makeBet('pending-over', { result: 'pending', stakeUnits: 3 }),
      makeBet('official-under-loss', { direction: 'under', result: 'loss', stakeUnits: 0.5 }),
      makeBet('not-applicable', { market: 'PARLAY', direction: 'not_applicable', line: null, result: 'loss' }),
    ])
    const over = directions.find(({ direction }) => direction === 'over')
    const under = directions.find(({ direction }) => direction === 'under')

    expect(directions.map(({ direction }) => direction)).toEqual(['over', 'under'])
    expect(over).toMatchObject({
      totalWagers: 4,
      netProfit: 100 / 110 - 0.25,
      roiUnitsWagered: 1.25,
    })
    expect(over?.officialRecord).toMatchObject({ wins: 1, losses: 0, winPercentage: 100 })
    expect(under).toMatchObject({
      totalWagers: 1,
      netProfit: -0.5,
      roiUnitsWagered: 0.5,
    })
    expect(under?.officialRecord).toMatchObject({ wins: 0, losses: 1, winPercentage: 0 })
  })

  it('compares overnight and day-of performance without double counting overall bets', () => {
    const timing = calculateTimingAnalytics(seasonBets)
    const overall = calculateSeasonSummary(seasonBets)

    expect(timing.overnight.totalWagers).toBe(3)
    expect(timing.dayOf.totalWagers).toBe(seasonBets.length - 3)
    expect(timing.overnight.netProfit + timing.dayOf.netProfit).toBeCloseTo(overall.netProfit)
    expect(timing.overnight.unitsWagered + timing.dayOf.unitsWagered).toBe(overall.unitsWagered)
  })

  it('supports solo, collective, individual, and overlapping collaborator performance', () => {
    const collaboration = calculateCollaborationAnalytics(seasonBets)
    const a1 = collaboration.individual.find(({ collaborator }) => collaborator === 'A1')
    const gally = collaboration.individual.find(({ collaborator }) => collaborator === 'Gally')
    const rook = collaboration.individual.find(({ collaborator }) => collaborator === 'Rook')

    expect(collaboration.solo.totalWagers).toBe(4)
    expect(collaboration.collaborative.totalWagers).toBe(7)
    expect(collaboration.overnightCollaborative.totalWagers).toBe(3)
    expect(collaboration.dayOfCollaborative.totalWagers).toBe(4)
    expect(a1?.overall.totalWagers).toBe(4)
    expect(gally?.overall.totalWagers).toBe(3)
    expect(rook?.overall.totalWagers).toBe(3)
    expect(a1?.overnight.totalWagers).toBe(2)
    expect(collaboration.solo.totalWagers + collaboration.collaborative.totalWagers).toBe(seasonBets.length)
  })

  it('keeps ladder, lotto, and hook-loss analytics separate', () => {
    expect(calculateLadderBreakdown(seasonBets).unitsWagered).toBe(0.5)
    expect(calculateLottoBreakdown(seasonBets).netProfit).toBe(0.25)
    expect(calculateHookLossAnalytics(seasonBets).unitsLost).toBe(0.75)
  })
})

describe('calendar, cumulative profit, drawdown, and streaks', () => {
  it('aggregates daily and monthly performance by wager date', () => {
    const daily = calculateDailySummaries(seasonBets)
    const monthly = calculateMonthlySummaries(seasonBets)

    expect(daily.map(({ date }) => date)).toEqual([
      '2026-10-20', '2026-10-21', '2026-11-02', '2026-11-03', '2026-11-04',
      '2026-11-05', '2026-11-06', '2026-11-07', '2026-11-08', '2026-11-09',
    ])
    expect(daily[0].officialRecord.wins).toBe(2)
    expect(monthly.map(({ month }) => month)).toEqual(['2026-10', '2026-11'])
    expect(monthly[1].pendingWagers).toBe(1)
    expect(monthly[1].netProfit).toBeCloseTo(4.25)
  })

  it('calculates cumulative daily profit without pending results', () => {
    const points = getCumulativeProfitSeries(seasonBets)

    expect(points[0].dailyProfit).toBeCloseTo(2.3295454545454546)
    expect(points[3]).toEqual({ date: '2026-11-03', dailyProfit: 0, profit: 1.5795454545454546 })
    expect(points.at(-1)?.profit).toBeCloseTo(5.829545454545455)
  })

  it('calculates historical drawdown and official win/loss streaks', () => {
    const drawdown = calculateHistoricalDrawdown(seasonBets)
    const streaks = calculateOfficialStreaks(seasonBets)

    expect(drawdown.maxDrawdown).toBeCloseTo(0.75)
    expect(drawdown.series.at(-1)?.drawdown).toBeCloseTo(0.5)
    expect(streaks).toEqual({
      currentWinning: 0,
      longestWinning: 2,
      currentLosing: 1,
      longestLosing: 1,
    })
    expect(calculateSeasonSummary(seasonBets).officialStreaks).toEqual(streaks)
  })

  it('uses original input order rather than IDs to break same-day streak ties', () => {
    const sameDayBets = [
      makeBet('z-original-first', { result: 'loss' }),
      makeBet('a-original-second', { result: 'win' }),
    ]

    expect(calculateOfficialStreaks(sameDayBets)).toEqual({
      currentWinning: 1,
      longestWinning: 1,
      currentLosing: 0,
      longestLosing: 1,
    })
  })
})

describe('player aliases and data integrity', () => {
  it('resolves configured aliases and exact canonical names without guessing', () => {
    expect(resolvePlayerAlias(' PG ')).toBe('Paul George')
    expect(resolvePlayerAlias('Franz')).toBe('Franz Wagner')
    expect(resolvePlayerAlias('AD')).toBe('Anthony Davis')
    expect(resolvePlayerAlias('PJ')).toBe('PJ Washington')
    expect(resolvePlayerAlias('IHart')).toBe('Isaiah Hartenstein')
    expect(resolvePlayerAlias('Quickley')).toBe('Immanuel Quickley')
    expect(resolvePlayerAlias('Unknown')).toBeNull()
    expect(resolvePlayerAlias('Rookie', { Rookie: 'New Player' })).toBe('New Player')
    expect(resolvePlayerAlias('New Player', { Rookie: 'New Player' })).toBe('New Player')
  })

  it('groups resolved players, reports unresolved aliases, and excludes parlays from player totals', () => {
    const playerBets = [
      makeBet('unresolved-alias', { originalPlayerName: 'PG', canonicalPlayerName: null }),
      makeBet('unresolved-name', { originalPlayerName: 'New Player', canonicalPlayerName: null }),
      makeBet('parlay-player', { market: 'PARLAY', originalPlayerName: 'PG', canonicalPlayerName: 'Paul George' }),
    ]
    const players = calculatePlayerBreakdown(playerBets)
    const unresolved = getUnresolvedPlayerAliases(playerBets)

    expect(players).toHaveLength(1)
    expect(players[0].canonicalPlayerName).toBe('Paul George')
    expect(players[0].totalWagers).toBe(1)
    expect(unresolved).toEqual([{ originalName: 'New Player', wagerCount: 1 }])
    expect(getUnresolvedPlayerAliases([playerBets[1]], { 'New Player': 'New Player' })).toEqual([])
  })

  it('rejects duplicate IDs, invalid American odds, and malformed tracking data', () => {
    expect(() => calculateSeasonSummary([makeBet('duplicate'), makeBet('duplicate', { date: '2026-10-21' })])).toThrow('Duplicate bet ID')
    expect(() => calculateSeasonSummary([makeBet('too-short', { oddsAmerican: 99 })])).toThrow('absolute value of at least 100')
    expect(() => calculateSeasonSummary([makeBet('decimal-odds', { oddsAmerican: 110.5 })])).toThrow('integer American odds')
    expect(() => calculateSeasonSummary([makeBet('hook-win', { isHookLoss: true })])).toThrow('only be marked as a hook loss')
    expect(() => calculateSeasonSummary([makeBet('duplicate-collaborator', { collaborators: ['A1', ' a1 '] })])).toThrow('duplicate collaborator')
  })

  it('formats final units and percentages to two decimal places', () => {
    expect(formatUnits(1 / 3)).toBe('0.33')
    expect(formatPercentage(12.345)).toBe('12.35%')
  })
})
