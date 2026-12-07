import type { Bet } from '../types/bet'

export interface BetSummary {
  totalBets: number
  settledBets: number
  wins: number
  losses: number
  totalWagered: number
  netProfit: number
  roi: number
  winRate: number
}

export interface ProfitPoint {
  date: string
  profit: number
}

function getNetProfit(bet: Bet): number {
  if (bet.result === 'loss') return -bet.stake
  if (bet.result !== 'win') return 0

  return bet.oddsAmerican > 0
    ? bet.stake * (bet.oddsAmerican / 100)
    : bet.stake * (100 / Math.abs(bet.oddsAmerican))
}

export function getCumulativeProfitSeries(bets: readonly Bet[]): ProfitPoint[] {
  const settled = bets
    .filter((bet) => bet.result !== 'pending')
    .toSorted((left, right) => left.placedAt.localeCompare(right.placedAt))
  let profit = 0

  return settled.map((bet) => {
    profit += getNetProfit(bet)
    return { date: bet.placedAt, profit }
  })
}

export function calculateBetSummary(bets: readonly Bet[]): BetSummary {
  const settled = bets.filter((bet) => bet.result !== 'pending')
  const wins = settled.filter((bet) => bet.result === 'win').length
  const losses = settled.filter((bet) => bet.result === 'loss').length
  const decisiveBets = wins + losses
  const totalWagered = settled.reduce((total, bet) => total + bet.stake, 0)
  const netProfit = settled.reduce((total, bet) => total + getNetProfit(bet), 0)

  return {
    totalBets: bets.length,
    settledBets: settled.length,
    wins,
    losses,
    totalWagered,
    netProfit,
    roi: totalWagered === 0 ? 0 : (netProfit / totalWagered) * 100,
    winRate: decisiveBets === 0 ? 0 : (wins / decisiveBets) * 100,
  }
}
