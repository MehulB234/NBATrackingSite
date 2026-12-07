import { BET_MARKETS } from '../types/bet'
import type { Bet, BetDirection, BetMarket } from '../types/bet'

export interface BetPerformance {
  totalBets: number
  settledBets: number
  pendingBets: number
  wins: number
  losses: number
  pushes: number
  unitsWagered: number
  roiUnitsWagered: number
  netProfit: number
  roi: number
  winRate: number
}

export interface AggregateBetSummary {
  totalBets: number
  settledBets: number
  pendingBets: number
  unitsWagered: number
  roiUnitsWagered: number
  netProfit: number
  roi: number
  official: BetPerformance
  lotto: BetPerformance
}

export interface SeasonSummary extends AggregateBetSummary {
  maxDrawdown: number
}

export interface DailySummary extends AggregateBetSummary {
  date: string
}

export interface MonthlySummary extends AggregateBetSummary {
  month: string
}

export interface MarketBreakdown extends AggregateBetSummary {
  market: BetMarket
}

export interface DirectionBreakdown extends AggregateBetSummary {
  direction: Exclude<BetDirection, 'not_applicable'>
}

export interface PlayerBreakdown extends AggregateBetSummary {
  playerName: string
}

export interface CombinationBreakdown extends AggregateBetSummary {
  markets: MarketBreakdown[]
}

export interface ProfitPoint {
  date: string
  dailyProfit: number
  profit: number
}

export interface DrawdownPoint extends ProfitPoint {
  peak: number
  drawdown: number
}

export interface HistoricalDrawdown {
  maxDrawdown: number
  series: DrawdownPoint[]
}

export interface BetSettlement {
  returnedUnits: number
  netProfitUnits: number
}

const combinationMarkets: ReadonlySet<BetMarket> = new Set(['PR', 'PA', 'RA', 'PRA', 'COMBO'])

function assertValidBetCollection(bets: readonly Bet[]): void {
  const ids = new Set<string>()
  const directions = new Set<BetDirection>(['over', 'under', 'not_applicable'])

  for (const bet of bets) {
    if (!bet.id.trim()) throw new Error('Every bet must have a non-empty ID.')
    if (ids.has(bet.id)) throw new Error(`Duplicate bet ID: ${bet.id}`)
    ids.add(bet.id)

    const parsedDate = new Date(`${bet.date}T00:00:00.000Z`)
    if (!/^\d{4}-\d{2}-\d{2}$/.test(bet.date) || Number.isNaN(parsedDate.valueOf()) || parsedDate.toISOString().slice(0, 10) !== bet.date) {
      throw new Error(`Bet ${bet.id} has an invalid date.`)
    }
    if (!(BET_MARKETS as readonly string[]).includes(bet.market)) {
      throw new Error(`Bet ${bet.id} has an unsupported market.`)
    }
    if (!directions.has(bet.direction)) throw new Error(`Bet ${bet.id} has an unsupported direction.`)
    if (!['win', 'loss', 'push', 'pending'].includes(bet.result)) {
      throw new Error(`Bet ${bet.id} has an unsupported result.`)
    }
    if (bet.classification !== 'official' && bet.classification !== 'lotto') {
      throw new Error(`Bet ${bet.id} has an unsupported classification.`)
    }
    if (!bet.playerName.trim()) throw new Error(`Bet ${bet.id} must include a player name.`)
    if (!bet.originalPick.trim()) throw new Error(`Bet ${bet.id} must include the original pick description.`)
    if (!Number.isFinite(bet.oddsAmerican) || bet.oddsAmerican === 0) {
      throw new Error(`Bet ${bet.id} must have non-zero, finite American odds.`)
    }
    if (!Number.isFinite(bet.stakeUnits) || bet.stakeUnits <= 0) {
      throw new Error(`Bet ${bet.id} must have a positive, finite stake in units.`)
    }
    if (bet.line !== null && !Number.isFinite(bet.line)) {
      throw new Error(`Bet ${bet.id} must have a finite line or no line.`)
    }
    if (bet.isHookLoss && bet.result !== 'loss') {
      throw new Error(`Bet ${bet.id} can only be marked as a hook loss when its result is a loss.`)
    }
    if ((bet.market === 'LOTTO') !== (bet.classification === 'lotto')) {
      throw new Error(`Bet ${bet.id} must use the LOTTO market only with lotto classification.`)
    }
    if (bet.market === 'LOTTO' && (bet.direction !== 'not_applicable' || bet.line !== null)) {
      throw new Error(`Lotto bet ${bet.id} must not have a direction or line.`)
    }
  }
}

function netProfitFor(bet: Bet): number {
  if (bet.result === 'loss') return -bet.stakeUnits
  if (bet.result !== 'win') return 0

  return bet.oddsAmerican > 0
    ? bet.stakeUnits * bet.oddsAmerican / 100
    : bet.stakeUnits * 100 / Math.abs(bet.oddsAmerican)
}

export function calculateBetSettlement(bet: Bet): BetSettlement | null {
  assertValidBetCollection([bet])
  if (bet.result === 'pending') return null

  const netProfitUnits = netProfitFor(bet)
  return {
    returnedUnits: bet.result === 'loss' ? 0 : bet.stakeUnits + netProfitUnits,
    netProfitUnits,
  }
}

function performanceFor(bets: readonly Bet[]): BetPerformance {
  const pending = bets.filter((bet) => bet.result === 'pending')
  const settled = bets.filter((bet) => bet.result !== 'pending')
  const wins = settled.filter((bet) => bet.result === 'win').length
  const losses = settled.filter((bet) => bet.result === 'loss').length
  const pushes = settled.filter((bet) => bet.result === 'push').length
  const unitsWagered = settled.reduce((total, bet) => total + bet.stakeUnits, 0)
  const roiUnitsWagered = settled
    .filter((bet) => bet.result !== 'push')
    .reduce((total, bet) => total + bet.stakeUnits, 0)
  const netProfit = settled.reduce((total, bet) => total + netProfitFor(bet), 0)

  return {
    totalBets: bets.length,
    settledBets: settled.length,
    pendingBets: pending.length,
    wins,
    losses,
    pushes,
    unitsWagered,
    roiUnitsWagered,
    netProfit,
    roi: roiUnitsWagered === 0 ? 0 : netProfit / roiUnitsWagered * 100,
    winRate: wins + losses === 0 ? 0 : wins / (wins + losses) * 100,
  }
}

function aggregateFor(bets: readonly Bet[]): AggregateBetSummary {
  const settled = bets.filter((bet) => bet.result !== 'pending')
  const unitsWagered = settled.reduce((total, bet) => total + bet.stakeUnits, 0)
  const roiUnitsWagered = settled
    .filter((bet) => bet.result !== 'push')
    .reduce((total, bet) => total + bet.stakeUnits, 0)
  const netProfit = settled.reduce((total, bet) => total + netProfitFor(bet), 0)

  return {
    totalBets: bets.length,
    settledBets: settled.length,
    pendingBets: bets.length - settled.length,
    unitsWagered,
    roiUnitsWagered,
    netProfit,
    roi: roiUnitsWagered === 0 ? 0 : netProfit / roiUnitsWagered * 100,
    official: performanceFor(bets.filter((bet) => bet.classification === 'official')),
    lotto: performanceFor(bets.filter((bet) => bet.classification === 'lotto')),
  }
}

function groupBy<Item extends Bet, Key extends string>(bets: readonly Item[], keyOf: (bet: Item) => Key): Map<Key, Item[]> {
  const groups = new Map<Key, Item[]>()
  for (const bet of bets) {
    const key = keyOf(bet)
    const group = groups.get(key)
    if (group) group.push(bet)
    else groups.set(key, [bet])
  }
  return groups
}

function isDirectionalBet(bet: Bet): bet is Bet & { direction: DirectionBreakdown['direction'] } {
  return bet.direction === 'over' || bet.direction === 'under'
}

function dailyProfitSeries(bets: readonly Bet[]): ProfitPoint[] {
  let cumulativeProfit = 0
  return [...groupBy(bets, (bet) => bet.date).entries()]
    .sort(([left], [right]) => left.localeCompare(right))
    .map(([date, dailyBets]) => {
      const dailyProfit = dailyBets.reduce((total, bet) => total + netProfitFor(bet), 0)
      cumulativeProfit += dailyProfit
      return { date, dailyProfit, profit: cumulativeProfit }
    })
}

export function calculateSeasonSummary(bets: readonly Bet[]): SeasonSummary {
  assertValidBetCollection(bets)
  const summary = aggregateFor(bets)
  return {
    ...summary,
    maxDrawdown: drawdownFromSeries(dailyProfitSeries(bets)).maxDrawdown,
  }
}

export function calculateDailySummaries(bets: readonly Bet[]): DailySummary[] {
  assertValidBetCollection(bets)
  return [...groupBy(bets, (bet) => bet.date).entries()]
    .sort(([left], [right]) => left.localeCompare(right))
    .map(([date, dailyBets]) => ({ date, ...aggregateFor(dailyBets) }))
}

export function calculateMonthlySummaries(bets: readonly Bet[]): MonthlySummary[] {
  assertValidBetCollection(bets)
  return [...groupBy(bets, (bet) => bet.date.slice(0, 7)).entries()]
    .sort(([left], [right]) => left.localeCompare(right))
    .map(([month, monthlyBets]) => ({ month, ...aggregateFor(monthlyBets) }))
}

export function getCumulativeProfitSeries(bets: readonly Bet[]): ProfitPoint[] {
  assertValidBetCollection(bets)
  return dailyProfitSeries(bets)
}

export function calculateMarketBreakdown(bets: readonly Bet[]): MarketBreakdown[] {
  assertValidBetCollection(bets)
  return [...groupBy(bets, (bet) => bet.market).entries()]
    .sort(([left], [right]) => left.localeCompare(right))
    .map(([market, marketBets]) => ({ market, ...aggregateFor(marketBets) }))
}

export function calculateDirectionBreakdown(bets: readonly Bet[]): DirectionBreakdown[] {
  assertValidBetCollection(bets)
  const directionalBets = bets.filter(isDirectionalBet)
  return [...groupBy(directionalBets, (bet) => bet.direction).entries()]
    .sort(([left], [right]) => left.localeCompare(right))
    .map(([direction, directionBets]) => ({ direction, ...aggregateFor(directionBets) }))
}

export function calculatePlayerBreakdown(bets: readonly Bet[]): PlayerBreakdown[] {
  assertValidBetCollection(bets)
  const groups = groupBy(bets, (bet) => bet.playerName.trim().toLocaleLowerCase())
  return [...groups.entries()]
    .sort(([left], [right]) => left.localeCompare(right))
    .map(([, playerBets]) => ({
      playerName: playerBets[0].playerName.trim(),
      ...aggregateFor(playerBets),
    }))
}

export function calculateCombinationBreakdown(bets: readonly Bet[]): CombinationBreakdown {
  assertValidBetCollection(bets)
  const combinationBets = bets.filter((bet) => combinationMarkets.has(bet.market))
  return {
    ...aggregateFor(combinationBets),
    markets: calculateMarketBreakdownUnchecked(combinationBets),
  }
}

export function calculateLottoBreakdown(bets: readonly Bet[]): BetPerformance {
  assertValidBetCollection(bets)
  return performanceFor(bets.filter((bet) => bet.classification === 'lotto'))
}

export function calculateHistoricalDrawdown(bets: readonly Bet[]): HistoricalDrawdown {
  assertValidBetCollection(bets)
  return drawdownFromSeries(dailyProfitSeries(bets))
}

function calculateMarketBreakdownUnchecked(bets: readonly Bet[]): MarketBreakdown[] {
  return [...groupBy(bets, (bet) => bet.market).entries()]
    .sort(([left], [right]) => left.localeCompare(right))
    .map(([market, marketBets]) => ({ market, ...aggregateFor(marketBets) }))
}

function drawdownFromSeries(series: readonly ProfitPoint[]): HistoricalDrawdown {
  let peak = 0
  let maxDrawdown = 0
  const drawdownSeries = series.map((point) => {
    peak = Math.max(peak, point.profit)
    const drawdown = peak - point.profit
    maxDrawdown = Math.max(maxDrawdown, drawdown)
    return { ...point, peak, drawdown }
  })

  return { maxDrawdown, series: drawdownSeries }
}

export function formatUnits(value: number): string {
  return value.toFixed(2)
}

export function formatPercentage(value: number): string {
  return `${value.toFixed(2)}%`
}
