import type { Bet, NewBet } from '../types/bet'

export function splitCollaborators(value: string): string[] {
  return [...new Map(value.split(',').map((name) => name.trim()).filter(Boolean)
    .map((name) => [name.toLocaleLowerCase(), name])).values()]
}

function localToday(): string {
  const now = new Date()
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`
}

export function createEmptyWager(date = localToday()): NewBet {
  return {
    date,
    originalPlayerName: null,
    canonicalPlayerName: null,
    originalPick: '',
    market: 'PTS',
    direction: 'over',
    line: null,
    oddsAmerican: -110,
    stakeUnits: 1,
    result: 'pending',
    classification: 'official',
    isDejuicerParlay: false,
    isHookLoss: false,
    overnight: false,
    collaborators: [],
  }
}

export function wagerToFormValue(bet: Bet): NewBet {
  return {
    date: bet.date,
    originalPlayerName: bet.originalPlayerName,
    canonicalPlayerName: bet.canonicalPlayerName,
    originalPick: bet.originalPick,
    market: bet.market,
    direction: bet.direction,
    line: bet.line,
    oddsAmerican: bet.oddsAmerican,
    stakeUnits: bet.stakeUnits,
    result: bet.result,
    classification: bet.classification,
    isDejuicerParlay: bet.isDejuicerParlay,
    isHookLoss: bet.isHookLoss,
    overnight: bet.overnight,
    collaborators: [...bet.collaborators],
    ...(bet.sportsbook ? { sportsbook: bet.sportsbook } : {}),
    ...(bet.notes ? { notes: bet.notes } : {}),
  }
}
