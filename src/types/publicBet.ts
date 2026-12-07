import type { Bet } from './bet'

export type PublicBet = Pick<
  Bet,
  | 'id'
  | 'date'
  | 'originalPlayerName'
  | 'canonicalPlayerName'
  | 'originalPick'
  | 'market'
  | 'direction'
  | 'line'
  | 'oddsAmerican'
  | 'stakeUnits'
  | 'result'
  | 'classification'
  | 'isDejuicerParlay'
  | 'isHookLoss'
  | 'overnight'
  | 'collaborators'
  | 'sportsbook'
>
