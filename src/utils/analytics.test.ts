import { describe, expect, it } from 'vitest'
import type { Bet } from '../types/bet'
import { calculateBetSummary, getCumulativeProfitSeries } from './analytics'

const bets: Bet[] = [
  { id: 'win-plus', placedAt: '2026-10-20', game: 'BOS at NYK', market: 'Moneyline', selection: 'BOS', oddsAmerican: 150, stake: 10, result: 'win' },
  { id: 'win-minus', placedAt: '2026-10-21', game: 'LAL at GSW', market: 'Spread', selection: 'LAL', oddsAmerican: -110, stake: 11, result: 'win' },
  { id: 'loss', placedAt: '2026-10-22', game: 'MIA at ORL', market: 'Total', selection: 'Over', oddsAmerican: -105, stake: 10, result: 'loss' },
  { id: 'push', placedAt: '2026-10-23', game: 'CHI at IND', market: 'Spread', selection: 'CHI', oddsAmerican: -110, stake: 20, result: 'push' },
  { id: 'pending', placedAt: '2026-10-24', game: 'PHX at DEN', market: 'Moneyline', selection: 'DEN', oddsAmerican: -120, stake: 15, result: 'pending' },
]

describe('calculateBetSummary', () => {
  it('returns a zeroed summary when no bets have been entered', () => {
    expect(calculateBetSummary([])).toEqual({
      totalBets: 0,
      settledBets: 0,
      wins: 0,
      losses: 0,
      totalWagered: 0,
      netProfit: 0,
      roi: 0,
      winRate: 0,
    })
  })

  it('calculates profit and rates from settled bets only', () => {
    const summary = calculateBetSummary(bets)

    expect(summary.totalBets).toBe(5)
    expect(summary.settledBets).toBe(4)
    expect(summary.wins).toBe(2)
    expect(summary.losses).toBe(1)
    expect(summary.totalWagered).toBe(51)
    expect(summary.netProfit).toBeCloseTo(15)
    expect(summary.roi).toBeCloseTo((15 / 51) * 100)
    expect(summary.winRate).toBeCloseTo((2 / 3) * 100)
  })

  it('builds a date-ordered profit series from settled bets only', () => {
    expect(getCumulativeProfitSeries(bets)).toEqual([
      { date: '2026-10-20', profit: 15 },
      { date: '2026-10-21', profit: 25 },
      { date: '2026-10-22', profit: 15 },
      { date: '2026-10-23', profit: 15 },
    ])
  })
})
