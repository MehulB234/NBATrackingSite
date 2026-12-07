import { describe, expect, it } from 'vitest'
import type { Bet } from '../types/bet'
import {
  calculateBetSettlement,
  calculateCombinationBreakdown,
  calculateDailySummaries,
  calculateDirectionBreakdown,
  calculateHistoricalDrawdown,
  calculateLottoBreakdown,
  calculateMarketBreakdown,
  calculateMonthlySummaries,
  calculatePlayerBreakdown,
  calculateSeasonSummary,
  formatPercentage,
  formatUnits,
  getCumulativeProfitSeries,
} from './analytics'

function makeBet(
  id: string,
  overrides: Partial<Omit<Bet, 'id'>> = {},
): Bet {
  return {
    id,
    date: '2026-10-20',
    playerName: 'Jayson Tatum',
    originalPick: 'Jayson Tatum over 25.5 points',
    market: 'PTS',
    direction: 'over',
    line: 25.5,
    oddsAmerican: -110,
    stakeUnits: 1,
    result: 'win',
    classification: 'official',
    isHookLoss: false,
    ...overrides,
  }
}

const seasonBets: Bet[] = [
  makeBet('positive-odds', { oddsAmerican: 150, stakeUnits: 1.25 }),
  makeBet('negative-odds', { date: '2026-10-20', playerName: 'Jaylen Brown', market: 'REB', direction: 'under', line: 6.5, oddsAmerican: -110, stakeUnits: 0.5 }),
  makeBet('hook-loss', { date: '2026-10-21', result: 'loss', isHookLoss: true, stakeUnits: 0.75 }),
  makeBet('push', { date: '2026-11-02', result: 'push', stakeUnits: 2 }),
  makeBet('pending', { date: '2026-11-03', result: 'pending', stakeUnits: 5 }),
  makeBet('lotto-win', { date: '2026-11-04', market: 'LOTTO', direction: 'not_applicable', line: null, classification: 'lotto', oddsAmerican: 300, stakeUnits: 0.25 }),
  makeBet('lotto-loss', { date: '2026-11-05', market: 'LOTTO', direction: 'not_applicable', line: null, classification: 'lotto', result: 'loss', stakeUnits: 0.5 }),
  makeBet('combo-loss', { date: '2026-11-06', market: 'PRA', direction: 'over', line: 35.5, originalPick: 'Jayson Tatum over 35.5 PRA', result: 'loss', stakeUnits: 1 }),
]

describe('calculateSeasonSummary', () => {
  it('returns an empty summary for a season with no bets', () => {
    expect(calculateSeasonSummary([])).toEqual({
      totalBets: 0,
      settledBets: 0,
      pendingBets: 0,
      unitsWagered: 0,
      roiUnitsWagered: 0,
      netProfit: 0,
      roi: 0,
      official: {
        totalBets: 0, settledBets: 0, pendingBets: 0, wins: 0, losses: 0,
        pushes: 0, unitsWagered: 0, roiUnitsWagered: 0, netProfit: 0, roi: 0, winRate: 0,
      },
      lotto: {
        totalBets: 0, settledBets: 0, pendingBets: 0, wins: 0, losses: 0,
        pushes: 0, unitsWagered: 0, roiUnitsWagered: 0, netProfit: 0, roi: 0, winRate: 0,
      },
      maxDrawdown: 0,
    })
  })

  it('uses the correct positive and negative American odds formulas without intermediate rounding', () => {
    const positive = calculateSeasonSummary([makeBet('plus', { oddsAmerican: 150, stakeUnits: 1.25 })])
    const negative = calculateSeasonSummary([makeBet('minus', { oddsAmerican: -110, stakeUnits: 0.5 })])

    expect(positive.netProfit).toBe(1.875)
    expect(negative.netProfit).toBe(50 / 110)
    expect(negative.netProfit).not.toBe(0.45)
  })

  it('counts hook losses as ordinary full-stake losses', () => {
    const summary = calculateSeasonSummary([
      makeBet('hook', { result: 'loss', isHookLoss: true, stakeUnits: 0.375 }),
    ])

    expect(summary.official.losses).toBe(1)
    expect(summary.official.netProfit).toBe(-0.375)
    expect(summary.official.winRate).toBe(0)
  })

  it('returns pushes at zero profit and excludes their stakes from the ROI denominator', () => {
    const summary = calculateSeasonSummary([
      makeBet('win', { oddsAmerican: 100, stakeUnits: 0.5 }),
      makeBet('push', { result: 'push', stakeUnits: 2 }),
    ])

    expect(summary.netProfit).toBe(0.5)
    expect(summary.unitsWagered).toBe(2.5)
    expect(summary.roiUnitsWagered).toBe(0.5)
    expect(summary.roi).toBe(100)
    expect(summary.official.pushes).toBe(1)
  })

  it('returns a push stake in full and represents pending bets as unsettled', () => {
    expect(calculateBetSettlement(makeBet('push-settlement', { result: 'push', stakeUnits: 1.375 }))).toEqual({
      returnedUnits: 1.375,
      netProfitUnits: 0,
    })
    expect(calculateBetSettlement(makeBet('pending-settlement', { result: 'pending' }))).toBeNull()
  })

  it('excludes pending bets from financials and settled records', () => {
    const summary = calculateSeasonSummary([
      makeBet('settled', { oddsAmerican: 100, stakeUnits: 1 }),
      makeBet('pending', { result: 'pending', stakeUnits: 20 }),
    ])

    expect(summary.totalBets).toBe(2)
    expect(summary.pendingBets).toBe(1)
    expect(summary.settledBets).toBe(1)
    expect(summary.unitsWagered).toBe(1)
    expect(summary.netProfit).toBe(1)
    expect(summary.official.pendingBets).toBe(1)
  })

  it('includes lotto finances in overall totals but excludes lotto results from the official record', () => {
    const summary = calculateSeasonSummary(seasonBets)

    expect(summary.totalBets).toBe(8)
    expect(summary.netProfit).toBeCloseTo(0.8295454545454546)
    expect(summary.unitsWagered).toBe(6.25)
    expect(summary.roiUnitsWagered).toBe(4.25)
    expect(summary.official.wins).toBe(2)
    expect(summary.official.losses).toBe(2)
    expect(summary.official.pushes).toBe(1)
    expect(summary.official.winRate).toBe(50)
    expect(summary.lotto.wins).toBe(1)
    expect(summary.lotto.losses).toBe(1)
    expect(summary.lotto.netProfit).toBe(0.25)
    expect(summary.lotto.winRate).toBe(50)
  })
})

describe('bet analytics breakdowns', () => {
  it('groups daily and monthly summaries chronologically', () => {
    const daily = calculateDailySummaries(seasonBets)
    const monthly = calculateMonthlySummaries(seasonBets)

    expect(daily.map(({ date }) => date)).toEqual([
      '2026-10-20', '2026-10-21', '2026-11-02', '2026-11-03', '2026-11-04', '2026-11-05', '2026-11-06',
    ])
    expect(daily[0].official.wins).toBe(2)
    expect(daily[3].netProfit).toBe(0)
    expect(monthly.map(({ month }) => month)).toEqual(['2026-10', '2026-11'])
    expect(monthly[1].pendingBets).toBe(1)
    expect(monthly[1].netProfit).toBeCloseTo(-0.75)
  })

  it('calculates daily cumulative profit while omitting pending profit', () => {
    const points = getCumulativeProfitSeries(seasonBets)

    expect(points[0]).toEqual({ date: '2026-10-20', dailyProfit: 2.3295454545454546, profit: 2.3295454545454546 })
    expect(points[3]).toEqual({ date: '2026-11-03', dailyProfit: 0, profit: 1.5795454545454546 })
    expect(points.at(-1)?.profit).toBeCloseTo(0.8295454545454546)
  })

  it('breaks down market, over/under, player, combination, and lotto performance', () => {
    const markets = calculateMarketBreakdown(seasonBets)
    const directions = calculateDirectionBreakdown(seasonBets)
    const players = calculatePlayerBreakdown(seasonBets)
    const combinations = calculateCombinationBreakdown(seasonBets)
    const lotto = calculateLottoBreakdown(seasonBets)

    expect(markets.map(({ market }) => market)).toEqual(['LOTTO', 'PRA', 'PTS', 'REB'])
    expect(markets.find(({ market }) => market === 'PRA')?.official.losses).toBe(1)
    expect(directions.map(({ direction }) => direction)).toEqual(['over', 'under'])
    expect(directions.find(({ direction }) => direction === 'under')?.official.wins).toBe(1)
    expect(players).toHaveLength(2)
    expect(players.find(({ playerName }) => playerName === 'Jayson Tatum')).toBeDefined()
    expect(combinations.totalBets).toBe(1)
    expect(combinations.markets.map(({ market }) => market)).toEqual(['PRA'])
    expect(lotto.totalBets).toBe(2)
    expect(lotto.netProfit).toBe(0.25)
  })

  it('calculates historical drawdown from daily cumulative profit', () => {
    const drawdown = calculateHistoricalDrawdown(seasonBets)

    expect(drawdown.maxDrawdown).toBeCloseTo(1.5)
    expect(drawdown.series.at(-1)?.drawdown).toBeCloseTo(1.5)
  })

  it('formats final units and percentages to two decimal places', () => {
    expect(formatUnits(1 / 3)).toBe('0.33')
    expect(formatPercentage(12.345)).toBe('12.35%')
  })
})

describe('bet data integrity', () => {
  it('rejects duplicate IDs, invalid odds, and mismatched lotto classification', () => {
    expect(() => calculateSeasonSummary([makeBet('same'), makeBet('same', { date: '2026-10-21' })])).toThrow('Duplicate bet ID')
    expect(() => calculateSeasonSummary([makeBet('zero-odds', { oddsAmerican: 0 })])).toThrow('non-zero, finite American odds')
    expect(() => calculateSeasonSummary([makeBet('bad-lotto', { market: 'LOTTO' })])).toThrow('LOTTO market only with lotto classification')
  })
})
