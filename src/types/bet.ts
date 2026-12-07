export const STATISTICAL_MARKETS = ['PTS', 'REB', 'AST', '3PM', 'PR', 'PA', 'RA', 'PRA'] as const
export const BET_MARKETS = [...STATISTICAL_MARKETS, 'PARLAY'] as const
export const BET_DIRECTIONS = ['over', 'under', 'not_applicable'] as const
export const BET_RESULTS = ['win', 'loss', 'push', 'pending'] as const
export const BET_CLASSIFICATIONS = ['official', 'ladder', 'lotto'] as const

export type StatisticalMarket = (typeof STATISTICAL_MARKETS)[number]
export type BetMarket = (typeof BET_MARKETS)[number]
export type BetDirection = (typeof BET_DIRECTIONS)[number]
export type BetResult = (typeof BET_RESULTS)[number]
export type BetClassification = (typeof BET_CLASSIFICATIONS)[number]

export interface Bet {
  id: string
  updatedAt?: string
  date: string
  originalPlayerName: string | null
  canonicalPlayerName: string | null
  originalPick: string
  market: BetMarket | null
  direction: BetDirection
  line: number | null
  oddsAmerican: number
  stakeUnits: number
  result: BetResult
  classification: BetClassification
  isDejuicerParlay: boolean
  isHookLoss: boolean
  overnight: boolean
  collaborators: string[]
  sportsbook?: string
  notes?: string
}

export type NewBet = Omit<Bet, 'id' | 'updatedAt'>
