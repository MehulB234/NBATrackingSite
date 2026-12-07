import { BET_CLASSIFICATIONS, BET_DIRECTIONS, BET_MARKETS, BET_RESULTS } from '../types/bet'
import type { NewBet } from '../types/bet'

export function validateNewBet(bet: NewBet): string[] {
  const errors: string[] = []
  const date = new Date(`${bet.date}T00:00:00.000Z`)
  if (!/^\d{4}-\d{2}-\d{2}$/.test(bet.date) || Number.isNaN(date.valueOf()) || date.toISOString().slice(0, 10) !== bet.date) {
    errors.push('Enter a valid wager date.')
  }
  if (!bet.originalPick.trim()) errors.push('Original pick description is required.')
  if (bet.market !== null && !BET_MARKETS.includes(bet.market)) errors.push('Select a supported market.')
  if (!BET_DIRECTIONS.includes(bet.direction)) errors.push('Select a supported direction.')
  if (!BET_RESULTS.includes(bet.result)) errors.push('Select a supported result.')
  if (!BET_CLASSIFICATIONS.includes(bet.classification)) errors.push('Select a supported classification.')
  if (!Number.isInteger(bet.oddsAmerican) || Math.abs(bet.oddsAmerican) < 100) {
    errors.push('American odds must be an integer with an absolute value of at least 100.')
  }
  if (!Number.isFinite(bet.stakeUnits) || bet.stakeUnits <= 0) errors.push('Stake must be greater than zero.')
  if (bet.line !== null && !Number.isFinite(bet.line)) errors.push('Line must be a finite number or empty.')
  if (bet.isHookLoss && bet.result !== 'loss') errors.push('Hook losses must have a loss result.')
  const collaborators = bet.collaborators.map((name) => name.trim().toLocaleLowerCase())
  if (collaborators.some((name) => !name)) errors.push('Collaborator names cannot be empty.')
  if (new Set(collaborators).size !== collaborators.length) errors.push('Collaborator names must be unique.')
  return errors
}

