import type { Bet, NewBet } from '../types/bet'

export interface BetRepository {
  getAll(): Promise<Bet[]>
  add(bet: NewBet): Promise<Bet>
}
