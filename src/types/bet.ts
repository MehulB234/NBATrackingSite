export type BetResult = 'pending' | 'win' | 'loss' | 'push'

export interface Bet {
  id: string
  placedAt: string
  game: string
  market: string
  selection: string
  oddsAmerican: number
  stake: number
  result: BetResult
}

export type NewBet = Omit<Bet, 'id'>
