export const BET_MARKETS = ['PTS', 'REB', 'AST', '3PM', 'PR', 'PA', 'RA', 'PRA', 'COMBO', 'LOTTO'] as const
export const BET_DIRECTIONS = ['over', 'under', 'not_applicable'] as const
export const BET_RESULTS = ['win', 'loss', 'push', 'pending'] as const
export const BET_CLASSIFICATIONS = ['official', 'lotto'] as const

export type BetMarket = (typeof BET_MARKETS)[number]
export type BetDirection = (typeof BET_DIRECTIONS)[number]
export type BetResult = (typeof BET_RESULTS)[number]
export type BetClassification = (typeof BET_CLASSIFICATIONS)[number]

export interface Bet {
  id: string
  date: string
  playerName: string
  originalPick: string
  market: BetMarket
  direction: BetDirection
  line: number | null
  oddsAmerican: number
  stakeUnits: number
  result: BetResult
  classification: BetClassification
  isHookLoss: boolean
  sportsbook?: string
}

export type NewBet = Omit<Bet, 'id'>
