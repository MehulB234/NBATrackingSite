import { DEFAULT_COLLABORATORS } from '../data/collaborators'
import { normalizeAliasKey, resolvePlayerAlias } from '../data/playerAliases'
import type { PlayerAliasMap } from '../data/playerAliases'
import { BET_CLASSIFICATIONS, BET_DIRECTIONS, BET_MARKETS, BET_RESULTS, STATISTICAL_MARKETS } from '../types/bet'
import type { Bet, BetDirection, BetMarket, StatisticalMarket } from '../types/bet'

export interface ClassifiedPerformance {
  totalWagers: number
  settledWagers: number
  pendingWagers: number
  wins: number
  losses: number
  pushes: number
  winPercentage: number
  unitsWagered: number
  roiUnitsWagered: number
  unitsReturned: number
  netProfit: number
  roi: number
}

export interface PerformanceSummary {
  totalWagers: number
  settledWagers: number
  pendingWagers: number
  unitsWagered: number
  roiUnitsWagered: number
  unitsReturned: number
  netProfit: number
  roi: number
  winPercentage: number
  officialRecord: ClassifiedPerformance
  ladderRecord: ClassifiedPerformance
  lottoRecord: ClassifiedPerformance
}

export interface StreakSummary {
  currentWinning: number
  longestWinning: number
  currentLosing: number
  longestLosing: number
}

export interface SeasonSummary extends PerformanceSummary {
  maxDrawdown: number
  officialStreaks: StreakSummary
}

export interface DailySummary extends PerformanceSummary {
  date: string
}

export interface MonthlySummary extends PerformanceSummary {
  month: string
}

export interface MarketBreakdown extends PerformanceSummary {
  market: BetMarket | null
}

export interface DirectionBreakdown extends PerformanceSummary {
  direction: Exclude<BetDirection, 'not_applicable'>
}

export interface MarketDirectionBreakdown {
  market: StatisticalMarket
  direction: Exclude<BetDirection, 'not_applicable'>
  summary: PerformanceSummary
}

export interface PlayerBreakdown extends PerformanceSummary {
  canonicalPlayerName: string
}

export interface NamedPerformance {
  name: string
  summary: PerformanceSummary
}

export interface TimingAnalytics {
  overnight: PerformanceSummary
  dayOf: PerformanceSummary
}

export interface CollaboratorPerformance {
  collaborator: string
  overall: PerformanceSummary
  overnight: PerformanceSummary
  dayOf: PerformanceSummary
}

export interface CollaborationAnalytics {
  solo: PerformanceSummary
  collaborative: PerformanceSummary
  overnightCollaborative: PerformanceSummary
  dayOfCollaborative: PerformanceSummary
  individual: CollaboratorPerformance[]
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

export interface HookLossAnalytics {
  totalHookLosses: number
  settledWagers: number
  hookLossFrequency: number
  unitsLost: number
  netProfit: number
}

export interface UnresolvedPlayerAlias {
  originalName: string
  wagerCount: number
}

export interface BetSettlement {
  returnedUnits: number
  netProfitUnits: number
}

const combinationMarkets: ReadonlySet<StatisticalMarket> = new Set(['PR', 'PA', 'RA', 'PRA'])
const singleStatMarkets: ReadonlySet<StatisticalMarket> = new Set(['PTS', 'REB', 'AST', '3PM'])
const directionSet: ReadonlySet<string> = new Set(BET_DIRECTIONS)
const classificationSet: ReadonlySet<string> = new Set(BET_CLASSIFICATIONS)
const resultSet: ReadonlySet<string> = new Set(BET_RESULTS)
const marketSet: ReadonlySet<string> = new Set(BET_MARKETS)

function assertValidBetCollection(bets: readonly Bet[]): void {
  const ids = new Set<string>()

  for (const bet of bets) {
    if (!bet.id.trim()) throw new Error('Every bet must have a non-empty ID.')
    const id = bet.id.trim()
    if (ids.has(id)) throw new Error(`Duplicate bet ID: ${id}`)
    ids.add(id)

    const parsedDate = new Date(`${bet.date}T00:00:00.000Z`)
    if (!/^\d{4}-\d{2}-\d{2}$/.test(bet.date) || Number.isNaN(parsedDate.valueOf()) || parsedDate.toISOString().slice(0, 10) !== bet.date) {
      throw new Error(`Bet ${bet.id} has an invalid date.`)
    }
    if (bet.market !== null && !marketSet.has(bet.market)) {
      throw new Error(`Bet ${bet.id} has an unsupported market.`)
    }
    if (!directionSet.has(bet.direction)) throw new Error(`Bet ${bet.id} has an unsupported direction.`)
    if (!resultSet.has(bet.result)) throw new Error(`Bet ${bet.id} has an unsupported result.`)
    if (!classificationSet.has(bet.classification)) throw new Error(`Bet ${bet.id} has an unsupported classification.`)
    if (!bet.originalPick.trim()) throw new Error(`Bet ${bet.id} must include the original pick description.`)
    if (bet.originalPlayerName !== null && !bet.originalPlayerName.trim()) {
      throw new Error(`Bet ${bet.id} must use null for a missing original player name.`)
    }
    if (bet.canonicalPlayerName !== null && !bet.canonicalPlayerName.trim()) {
      throw new Error(`Bet ${bet.id} must use null for an unresolved canonical player name.`)
    }
    if (!Number.isInteger(bet.oddsAmerican) || Math.abs(bet.oddsAmerican) < 100) {
      throw new Error(`Bet ${bet.id} must have integer American odds with an absolute value of at least 100.`)
    }
    if (!Number.isFinite(bet.stakeUnits) || bet.stakeUnits <= 0) {
      throw new Error(`Bet ${bet.id} must have a positive, finite stake in units.`)
    }
    if (bet.line !== null && !Number.isFinite(bet.line)) {
      throw new Error(`Bet ${bet.id} must have a finite line or no line.`)
    }
    if (typeof bet.isDejuicerParlay !== 'boolean' || typeof bet.isHookLoss !== 'boolean' || typeof bet.overnight !== 'boolean') {
      throw new Error(`Bet ${bet.id} must use boolean values for its tracking indicators.`)
    }
    if (bet.isHookLoss && bet.result !== 'loss') {
      throw new Error(`Bet ${bet.id} can only be marked as a hook loss when its result is a loss.`)
    }
    if (!Array.isArray(bet.collaborators)) throw new Error(`Bet ${bet.id} must have a collaborators array.`)
    const collaborators = new Set<string>()
    for (const collaborator of bet.collaborators) {
      if (typeof collaborator !== 'string' || !collaborator.trim()) {
        throw new Error(`Bet ${bet.id} collaborators must be non-empty names.`)
      }
      const key = normalizeAliasKey(collaborator)
      if (collaborators.has(key)) throw new Error(`Bet ${bet.id} has a duplicate collaborator: ${collaborator.trim()}`)
      collaborators.add(key)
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

function settlementFor(bet: Bet): BetSettlement | null {
  if (bet.result === 'pending') return null
  const netProfitUnits = netProfitFor(bet)
  return {
    returnedUnits: bet.result === 'loss' ? 0 : bet.stakeUnits + netProfitUnits,
    netProfitUnits,
  }
}

function financialMetrics(bets: readonly Bet[]) {
  const settled = bets.filter((bet) => bet.result !== 'pending')
  const unitsWagered = settled.reduce((sum, bet) => sum + bet.stakeUnits, 0)
  const roiUnitsWagered = settled
    .filter((bet) => bet.result !== 'push')
    .reduce((sum, bet) => sum + bet.stakeUnits, 0)
  const unitsReturned = settled.reduce((sum, bet) => sum + (settlementFor(bet)?.returnedUnits ?? 0), 0)
  const netProfit = settled.reduce((sum, bet) => sum + netProfitFor(bet), 0)

  return {
    totalWagers: bets.length,
    settledWagers: settled.length,
    pendingWagers: bets.length - settled.length,
    unitsWagered,
    roiUnitsWagered,
    unitsReturned,
    netProfit,
    roi: roiUnitsWagered === 0 ? 0 : netProfit / roiUnitsWagered * 100,
  }
}

function classifiedPerformance(bets: readonly Bet[]): ClassifiedPerformance {
  const metrics = financialMetrics(bets)
  const wins = bets.filter((bet) => bet.result === 'win').length
  const losses = bets.filter((bet) => bet.result === 'loss').length
  const pushes = bets.filter((bet) => bet.result === 'push').length

  return {
    ...metrics,
    wins,
    losses,
    pushes,
    winPercentage: wins + losses === 0 ? 0 : wins / (wins + losses) * 100,
  }
}

function performanceFor(bets: readonly Bet[]): PerformanceSummary {
  const official = bets.filter((bet) => bet.classification === 'official')
  const ladders = bets.filter((bet) => bet.classification === 'ladder')
  const lottos = bets.filter((bet) => bet.classification === 'lotto')
  const officialRecord = classifiedPerformance(official)

  return {
    ...financialMetrics(bets),
    winPercentage: officialRecord.winPercentage,
    officialRecord,
    ladderRecord: classifiedPerformance(ladders),
    lottoRecord: classifiedPerformance(lottos),
  }
}

function groupBy<Item, Key extends string | null>(
  items: readonly Item[],
  keyOf: (item: Item) => Key,
): Map<Key, Item[]> {
  const groups = new Map<Key, Item[]>()
  for (const item of items) {
    const key = keyOf(item)
    const group = groups.get(key)
    if (group) group.push(item)
    else groups.set(key, [item])
  }
  return groups
}

function groupByDate<T extends { date: string }>(bets: readonly T[]): Map<string, T[]> {
  return groupBy(bets, (bet) => bet.date)
}

function cumulativeProfitSeries(bets: readonly Bet[]): ProfitPoint[] {
  let cumulativeProfit = 0
  return [...groupByDate(bets).entries()]
    .sort(([left], [right]) => left.localeCompare(right))
    .map(([date, dailyBets]) => {
      const dailyProfit = dailyBets.reduce((sum, bet) => sum + netProfitFor(bet), 0)
      cumulativeProfit += dailyProfit
      return { date, dailyProfit, profit: cumulativeProfit }
    })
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

function marketBreakdownFor(bets: readonly Bet[]): MarketBreakdown[] {
  const grouped = groupBy(bets, (bet) => bet.market)
  const marketOrder: Array<BetMarket | null> = [...STATISTICAL_MARKETS, 'PARLAY', null]
  return marketOrder.map((market) => ({
    market,
    ...performanceFor(grouped.get(market) ?? []),
  }))
}

export function calculateBetSettlement(bet: Bet): BetSettlement | null {
  assertValidBetCollection([bet])
  return settlementFor(bet)
}

export function calculateSeasonSummary(bets: readonly Bet[]): SeasonSummary {
  assertValidBetCollection(bets)
  return {
    ...performanceFor(bets),
    maxDrawdown: drawdownFromSeries(cumulativeProfitSeries(bets)).maxDrawdown,
    officialStreaks: calculateOfficialStreaksUnchecked(bets),
  }
}

export function calculateDailySummaries(bets: readonly Bet[]): DailySummary[] {
  assertValidBetCollection(bets)
  return [...groupByDate(bets).entries()]
    .sort(([left], [right]) => left.localeCompare(right))
    .map(([date, dailyBets]) => ({ date, ...performanceFor(dailyBets) }))
}

export function calculateMonthlySummaries(bets: readonly Bet[]): MonthlySummary[] {
  assertValidBetCollection(bets)
  return [...groupBy(bets, (bet) => bet.date.slice(0, 7)).entries()]
    .sort(([left], [right]) => left.localeCompare(right))
    .map(([month, monthlyBets]) => ({ month, ...performanceFor(monthlyBets) }))
}

export function getCumulativeProfitSeries(bets: readonly Bet[]): ProfitPoint[] {
  assertValidBetCollection(bets)
  return cumulativeProfitSeries(bets)
}

export function calculateHistoricalDrawdown(bets: readonly Bet[]): HistoricalDrawdown {
  assertValidBetCollection(bets)
  return drawdownFromSeries(cumulativeProfitSeries(bets))
}

export function calculateMarketBreakdown(bets: readonly Bet[]): MarketBreakdown[] {
  assertValidBetCollection(bets)
  return marketBreakdownFor(bets)
}

export function calculateSingleStatBreakdown(bets: readonly Bet[]): PerformanceSummary {
  assertValidBetCollection(bets)
  return performanceFor(bets.filter((bet) => bet.market !== null && singleStatMarkets.has(bet.market as StatisticalMarket)))
}

export function calculateComboPropBreakdown(bets: readonly Bet[]): PerformanceSummary {
  assertValidBetCollection(bets)
  return performanceFor(bets.filter((bet) => bet.market !== null && combinationMarkets.has(bet.market as StatisticalMarket)))
}

export function calculateDejuicerParlayBreakdown(bets: readonly Bet[]): PerformanceSummary {
  assertValidBetCollection(bets)
  return performanceFor(bets.filter((bet) => bet.isDejuicerParlay))
}

export function calculateDirectionBreakdown(bets: readonly Bet[]): DirectionBreakdown[] {
  assertValidBetCollection(bets)
  const directional = bets.filter(
    (bet): bet is Bet & { direction: DirectionBreakdown['direction'] } => bet.direction === 'over' || bet.direction === 'under',
  )
  return [...groupBy(directional, (bet) => bet.direction).entries()]
    .sort(([left], [right]) => left.localeCompare(right))
    .map(([direction, directionBets]) => ({ direction, ...performanceFor(directionBets) }))
}

export function calculateMarketDirectionBreakdown(bets: readonly Bet[]): MarketDirectionBreakdown[] {
  assertValidBetCollection(bets)
  const applicable = bets.filter(
    (bet): bet is Bet & { market: StatisticalMarket; direction: Exclude<BetDirection, 'not_applicable'> } =>
      bet.market !== null &&
      (STATISTICAL_MARKETS as readonly string[]).includes(bet.market) &&
      (bet.direction === 'over' || bet.direction === 'under'),
  )
  const groups = new Map<string, Bet[]>()
  for (const bet of applicable) {
    const key = `${bet.market}:${bet.direction}`
    const group = groups.get(key)
    if (group) group.push(bet)
    else groups.set(key, [bet])
  }
  return [...groups.entries()]
    .sort(([left], [right]) => left.localeCompare(right))
    .map(([key, marketBets]) => {
      const [market, direction] = key.split(':') as [StatisticalMarket, Exclude<BetDirection, 'not_applicable'>]
      return { market, direction, summary: performanceFor(marketBets) }
    })
}

export function calculatePlayerBreakdown(
  bets: readonly Bet[],
  aliases?: PlayerAliasMap,
): PlayerBreakdown[] {
  assertValidBetCollection(bets)
  const playerBets = bets.filter((bet) => bet.market !== 'PARLAY')
  const groups = groupBy(playerBets, (bet) =>
    bet.canonicalPlayerName?.trim() || resolvePlayerAlias(bet.originalPlayerName, aliases),
  )
  return [...groups.entries()]
    .filter(([canonicalPlayerName]) => canonicalPlayerName !== null)
    .sort(([left], [right]) => (left ?? '').localeCompare(right ?? ''))
    .map(([canonicalPlayerName, playerGroup]) => ({
      canonicalPlayerName: canonicalPlayerName as string,
      ...performanceFor(playerGroup),
    }))
}

export function getUnresolvedPlayerAliases(
  bets: readonly Bet[],
  aliases?: PlayerAliasMap,
): UnresolvedPlayerAlias[] {
  assertValidBetCollection(bets)
  const unresolved = new Map<string, UnresolvedPlayerAlias>()
  for (const bet of bets) {
    if (bet.market === 'PARLAY' || bet.canonicalPlayerName || !bet.originalPlayerName) continue
    if (resolvePlayerAlias(bet.originalPlayerName, aliases)) continue
    const key = normalizeAliasKey(bet.originalPlayerName)
    const existing = unresolved.get(key)
    if (existing) existing.wagerCount += 1
    else unresolved.set(key, { originalName: bet.originalPlayerName.trim(), wagerCount: 1 })
  }
  return [...unresolved.values()].sort((left, right) => left.originalName.localeCompare(right.originalName))
}

export function calculateTimingAnalytics(bets: readonly Bet[]): TimingAnalytics {
  assertValidBetCollection(bets)
  return {
    overnight: performanceFor(bets.filter((bet) => bet.overnight)),
    dayOf: performanceFor(bets.filter((bet) => !bet.overnight)),
  }
}

export function getCollaboratorNames(bets: readonly Bet[]): string[] {
  assertValidBetCollection(bets)
  const names = new Map<string, string>()
  for (const name of DEFAULT_COLLABORATORS) names.set(normalizeAliasKey(name), name)
  for (const bet of bets) {
    for (const name of bet.collaborators) {
      const key = normalizeAliasKey(name)
      if (!names.has(key)) names.set(key, name.trim())
    }
  }
  return [...names.values()].sort((left, right) => left.localeCompare(right))
}

export function calculateCollaborationAnalytics(bets: readonly Bet[]): CollaborationAnalytics {
  assertValidBetCollection(bets)
  const collaborative = bets.filter((bet) => bet.collaborators.length > 0)
  const individual = getCollaboratorNamesUnchecked(bets).map((collaborator) => {
    const key = normalizeAliasKey(collaborator)
    const collaboratorBets = bets.filter((bet) => bet.collaborators.some((name) => normalizeAliasKey(name) === key))
    return {
      collaborator,
      overall: performanceFor(collaboratorBets),
      overnight: performanceFor(collaboratorBets.filter((bet) => bet.overnight)),
      dayOf: performanceFor(collaboratorBets.filter((bet) => !bet.overnight)),
    }
  })
  return {
    solo: performanceFor(bets.filter((bet) => bet.collaborators.length === 0)),
    collaborative: performanceFor(collaborative),
    overnightCollaborative: performanceFor(collaborative.filter((bet) => bet.overnight)),
    dayOfCollaborative: performanceFor(collaborative.filter((bet) => !bet.overnight)),
    individual,
  }
}

function getCollaboratorNamesUnchecked(bets: readonly Bet[]): string[] {
  const names = new Map<string, string>()
  for (const name of DEFAULT_COLLABORATORS) names.set(normalizeAliasKey(name), name)
  for (const bet of bets) {
    for (const name of bet.collaborators) {
      const key = normalizeAliasKey(name)
      if (!names.has(key)) names.set(key, name.trim())
    }
  }
  return [...names.values()].sort((left, right) => left.localeCompare(right))
}

export function calculateLadderBreakdown(bets: readonly Bet[]): PerformanceSummary {
  assertValidBetCollection(bets)
  return performanceFor(bets.filter((bet) => bet.classification === 'ladder'))
}

export function calculateLottoBreakdown(bets: readonly Bet[]): PerformanceSummary {
  assertValidBetCollection(bets)
  return performanceFor(bets.filter((bet) => bet.classification === 'lotto'))
}

export function calculateHookLossAnalytics(bets: readonly Bet[]): HookLossAnalytics {
  assertValidBetCollection(bets)
  const settledWagers = bets.filter((bet) => bet.result !== 'pending').length
  const hookLosses = bets.filter((bet) => bet.isHookLoss)
  const unitsLost = hookLosses.reduce((sum, bet) => sum + bet.stakeUnits, 0)
  return {
    totalHookLosses: hookLosses.length,
    settledWagers,
    hookLossFrequency: settledWagers === 0 ? 0 : hookLosses.length / settledWagers * 100,
    unitsLost,
    netProfit: -unitsLost,
  }
}

function calculateOfficialStreaksUnchecked(bets: readonly Bet[]): StreakSummary {
  const official = bets
    .filter((bet) => bet.classification === 'official' && bet.result !== 'pending')
    .toSorted((left, right) => left.date.localeCompare(right.date) || left.id.localeCompare(right.id))
  let currentWinning = 0
  let currentLosing = 0
  let longestWinning = 0
  let longestLosing = 0

  for (const bet of official) {
    if (bet.result === 'push') continue
    if (bet.result === 'win') {
      currentWinning += 1
      currentLosing = 0
      longestWinning = Math.max(longestWinning, currentWinning)
    } else {
      currentLosing += 1
      currentWinning = 0
      longestLosing = Math.max(longestLosing, currentLosing)
    }
  }
  return { currentWinning, longestWinning, currentLosing, longestLosing }
}

export function calculateOfficialStreaks(bets: readonly Bet[]): StreakSummary {
  assertValidBetCollection(bets)
  return calculateOfficialStreaksUnchecked(bets)
}

export function formatUnits(value: number): string {
  return value.toFixed(2)
}

export function formatPercentage(value: number): string {
  return `${value.toFixed(2)}%`
}
