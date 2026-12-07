import type { Bet, BetClassification, BetDirection, BetMarket, BetResult, NewBet } from '../types/bet'
import { resolvePlayerAlias } from '../data/playerAliases'
import type { PlayerAliasMap } from '../data/playerAliases'
import { findDuplicateBetIds } from './dataManagement'

export interface BulkImportRow {
  rowId: string
  sourceLine: string
  wager: NewBet
  included: boolean
  errors: string[]
  warnings: string[]
  duplicateIds: string[]
}

export interface BulkImportOptions {
  year: number
  aliases: PlayerAliasMap
  existingBets: readonly Bet[]
  today?: string
}

const marketAliases: Array<{ market: BetMarket; pattern: RegExp }> = [
  { market: 'PRA', pattern: /\b(?:PRA|PTS\s*(?:\+|&|\/|AND)\s*REB\s*(?:\+|&|\/|AND)\s*AST|POINTS?\s*(?:\+|&|\/|AND)\s*REBOUNDS?\s*(?:\+|&|\/|AND)\s*ASSISTS?)\b/i },
  { market: '3PM', pattern: /\b(?:3PM|3\s*(?:PTS?|POINTS?)\s*(?:MADE|POINTERS?)|3[- ]POINTERS?|THREE(?:-|\s)?POINTERS?)\b/i },
  { market: 'PR', pattern: /\b(?:PR|PTS\s*(?:\+|&|\/|AND)\s*REB|POINTS?\s*(?:\+|&|\/|AND)\s*REBOUNDS?)\b/i },
  { market: 'PA', pattern: /\b(?:PA|PTS\s*(?:\+|&|\/|AND)\s*AST|POINTS?\s*(?:\+|&|\/|AND)\s*ASSISTS?)\b/i },
  { market: 'RA', pattern: /\b(?:RA|REB\s*(?:\+|&|\/|AND)\s*AST|REBOUNDS?\s*(?:\+|&|\/|AND)\s*ASSISTS?)\b/i },
  { market: 'PTS', pattern: /\b(?:PTS?|POINTS?)\b/i },
  { market: 'REB', pattern: /\b(?:REBS?|REBOUNDS?)\b/i },
  { market: 'AST', pattern: /\b(?:ASTS?|ASSISTS?)\b/i },
]

function localDate(year: number, month: number, day: number): string {
  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`
}

function cleanMarkdown(value: string): string {
  return value
    .replace(/^\s*(?:[-*+]|\d+[.)]\s+)\s*/, '')
    .replace(/^\s*\|\s*|\s*\|\s*$/g, '')
    .replace(/[*_`~]/g, '')
    .trim()
}

function dateHeading(value: string): { month: number; day: number; year?: number } | null {
  const match = value.match(/^\s*(?:#+\s*)?(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?(?:\s+(?:bets?|wagers?))?\s*$/i)
  if (!match) return null
  const parsedYear = match[3] ? Number(match[3]) : undefined
  return {
    month: Number(match[1]),
    day: Number(match[2]),
    ...(parsedYear === undefined ? {} : { year: parsedYear < 100 ? 2000 + parsedYear : parsedYear }),
  }
}

function parseStake(value: string): { stake: number | null; remainder: string } {
  const match = value.match(/^\s*(\d+(?:\.\d+)?|\d+\s*\/\s*\d+)\s*(?:u|units?)\s*[-:–—]\s*(.+)$/i)
  if (!match) return { stake: null, remainder: value }
  const rawStake = match[1].replace(/\s/g, '')
  const [numerator, denominator] = rawStake.split('/')
  const stake = denominator ? Number(numerator) / Number(denominator) : Number(rawStake)
  return { stake: Number.isFinite(stake) ? stake : null, remainder: match[2] }
}

function findMarket(value: string): BetMarket | null {
  if (/\bde[- ]?juicer(?:\s+parlay)?\b|\bparlay\b/i.test(value)) return 'PARLAY'
  return marketAliases.find(({ pattern }) => pattern.test(value))?.market ?? null
}

function lineAndDirection(value: string): { line: number | null; direction: BetDirection; beforeLine: string } {
  const directed = value.match(/\b(over|under|o|u)\s*(\d+(?:\.\d+)?)(?![\d.])/i)
  if (directed?.index !== undefined) {
    return {
      line: Number(directed[2]),
      direction: /^(?:u|under)$/i.test(directed[1]) ? 'under' : 'over',
      beforeLine: value.slice(0, directed.index),
    }
  }
  const alternate = value.match(/(\d+(?:\.\d+)?)\s*\+\s*(?:pts?|points?|rebs?|rebounds?|asts?|assists?|3pm|three(?:-|\s)?pointers?)/i)
  if (alternate?.index !== undefined) {
    return { line: Number(alternate[1]), direction: 'over', beforeLine: value.slice(0, alternate.index) }
  }
  return { line: null, direction: 'not_applicable', beforeLine: value }
}

function cleanSelection(value: string): {
  pick: string
  result: BetResult
  overnight: boolean
  hookLoss: boolean
  classification: BetClassification
  isDejuicerParlay: boolean
  collaborators: string[]
  sportsbook?: string
  notes?: string
} {
  let text = value
  const result: BetResult = /✅|\b(?:cashed|won|win)\b/i.test(text)
    ? 'win'
    : /❌|\b(?:missed|lost|loss)\b/i.test(text)
      ? 'loss'
      : /\b(?:push(?:ed)?|void)\b/i.test(text)
        ? 'push'
        : 'pending'
  const overnight = /\bovernight\b/i.test(text)
  const hookLoss = /🪝|hook\s*loss/i.test(text)
  const classification: BetClassification = /\bladder\b/i.test(text) ? 'ladder' : /\blotto\b/i.test(text) ? 'lotto' : 'official'
  const isDejuicerParlay = /\bde[- ]?juicer\b/i.test(text)
  const collaborators: string[] = []
  const collaborationSegments = text.split(/[-–—;]/).filter((segment) => /\bcollab(?:oration)?\b/i.test(segment))
  for (const segment of collaborationSegments) {
    const rawNames = segment.replace(/\bcollab(?:oration)?\b/gi, '').trim()
    for (const name of rawNames.split(/\s*(?:,|&|\+|\band\b|\/)\s*/i)) {
      const cleanName = name.trim()
      if (cleanName && !collaborators.some((existing) => existing.toLocaleLowerCase() === cleanName.toLocaleLowerCase())) {
        collaborators.push(cleanName)
      }
    }
  }
  const collaboratorsMatch = text.match(/\bcollaborators?\s*:\s*([^;|]+)/i)
  if (collaboratorsMatch) {
    for (const name of collaboratorsMatch[1].split(/\s*(?:,|&|\+|\band\b|\/)\s*/i)) {
      const cleanName = name.trim()
      if (cleanName && !collaborators.some((existing) => existing.toLocaleLowerCase() === cleanName.toLocaleLowerCase())) {
        collaborators.push(cleanName)
      }
    }
  }
  const sportsbookMatch = text.match(/\b(?:sportsbook|book)\s*:\s*([^;|]+)/i)
  const notesMatch = text.match(/\bnotes?\s*:\s*([^;|]+)/i)
  const knownSportsbookMatch = text.match(/\b(DraftKings|FanDuel|BetMGM|Caesars|Fanatics|ESPN\s*BET|Hard\s*Rock|bet365)\b/i)
  const sportsbook = sportsbookMatch?.[1].trim() ?? knownSportsbookMatch?.[1].trim()
  const notes = notesMatch?.[1].trim()
  text = text
    .replace(/✅|❌|🪝/g, '')
    .replace(/\b(?:cashed|won|win|missed|lost|loss|push(?:ed)?|void|pending|unsettled|not\s+settled)\b/gi, '')
    .replace(/\bovernight\b/gi, '')
    .replace(/\b(?:ladder|lotto|de[- ]?juicer(?:\s+parlay)?|parlay)\b/gi, '')
    .replace(/\bcollaborators?\s*:\s*[^;|]+/gi, '')
    .replace(/\b(?:sportsbook|book|notes?)\s*:\s*[^;|]+/gi, '')
    .replace(/\b(?:DraftKings|FanDuel|BetMGM|Caesars|Fanatics|ESPN\s*BET|Hard\s*Rock|bet365)\b/gi, '')
    .split(/[-–—;]/)
    .filter((segment) => !/\bcollab(?:oration)?\b/i.test(segment))
    .join(' ')
    .replace(/\s*[|]\s*/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
  return {
    pick: text,
    result,
    overnight,
    hookLoss,
    classification,
    isDejuicerParlay,
    collaborators,
    ...(sportsbook ? { sportsbook } : {}),
    ...(notes ? { notes } : {}),
  }
}

function newEmptyWager(date: string, pick: string, stake: number | null): NewBet {
  return {
    date,
    originalPlayerName: null,
    canonicalPlayerName: null,
    originalPick: pick,
    market: null,
    direction: 'not_applicable',
    line: null,
    oddsAmerican: 0,
    stakeUnits: stake ?? 0,
    result: 'pending',
    classification: 'official',
    isDejuicerParlay: false,
    isHookLoss: false,
    overnight: false,
    collaborators: [],
  }
}

function parseWagerLine(
  line: string,
  date: string,
  aliases: PlayerAliasMap,
): { wager: NewBet; errors: string[]; warnings: string[] } {
  const errors: string[] = []
  const warnings: string[] = []
  const { stake, remainder } = parseStake(line)
  const oddsMatch = remainder.match(/\(([+-]?\d{1,5})\)|(?<![\w.])([+-]\d{3,5})(?!\d)/)
  const odds = oddsMatch ? Number(oddsMatch[1] ?? oddsMatch[2]) : 0
  const sourceIsParlay = /\bde[- ]?juicer(?:\s+parlay)?\b|\bparlay\b/i.test(remainder)
  let selection = oddsMatch ? remainder.replace(oddsMatch[0], '') : remainder
  const meta = cleanSelection(selection)
  selection = meta.pick
  const market = sourceIsParlay ? 'PARLAY' : findMarket(selection)
  const lineInfo = lineAndDirection(selection)
  const isParlay = market === 'PARLAY'
  const playerText = lineInfo.beforeLine.replace(/(?:pts?|points?|rebs?|rebounds?|asts?|assists?|3pm|three(?:-|\s)?pointers?|pr|pa|ra|pra)\b/ig, '').trim()
  const originalPlayerName = isParlay || !playerText ? null : playerText
  const canonicalPlayerName = market === 'PARLAY' ? null : resolvePlayerAlias(originalPlayerName, aliases)
  const wager: NewBet = {
    ...newEmptyWager(date, selection, stake),
    originalPlayerName,
    canonicalPlayerName,
    market,
    direction: isParlay ? 'not_applicable' : lineInfo.direction,
    line: isParlay ? null : lineInfo.line,
    oddsAmerican: odds,
    result: meta.hookLoss ? 'loss' : meta.result,
    classification: meta.classification,
    isDejuicerParlay: meta.isDejuicerParlay,
    isHookLoss: meta.hookLoss,
    overnight: meta.overnight,
    collaborators: meta.collaborators,
    ...(meta.sportsbook ? { sportsbook: meta.sportsbook } : {}),
    ...(meta.notes ? { notes: meta.notes } : {}),
  }
  if (!date) errors.push('Add a date or date heading.')
  if (stake === null) errors.push('Stake is missing or could not be parsed.')
  if (!oddsMatch) errors.push('American odds are missing.')
  if (!Number.isInteger(odds) || Math.abs(odds) < 100) errors.push('American odds must be an integer with an absolute value of at least 100.')
  if (!market) warnings.push('Market was not recognized; select one or leave it unknown after review.')
  if (!isParlay && lineInfo.line === null) warnings.push('Line was not recognized; review the pick and direction.')
  if (!meta.pick) errors.push('Original pick description is empty.')
  if (meta.hookLoss && meta.result !== 'loss') warnings.push('Hook-loss marker sets the result to loss.')
  return { wager, errors, warnings }
}

export function parseDailyRecap(text: string, options: BulkImportOptions): BulkImportRow[] {
  const rows: BulkImportRow[] = []
  const parsedWagers: Bet[] = []
  let activeDate = ''
  let previousMonth: number | null = null
  let activeYear = options.year

  for (const rawLine of text.split(/\r?\n/)) {
    const line = cleanMarkdown(rawLine)
    if (!line) continue
    const heading = dateHeading(line)
    if (heading) {
      if (heading.month < 1 || heading.month > 12 || heading.day < 1 || heading.day > 31) {
        activeDate = ''
        rows.push({
          rowId: `row-${rows.length + 1}`,
          sourceLine: rawLine,
          wager: newEmptyWager('', line, null),
          included: false,
          errors: ['Date heading is invalid.'],
          warnings: [],
          duplicateIds: [],
        })
        continue
      }
      if (heading.year !== undefined) activeYear = heading.year
      else if (previousMonth === 12 && heading.month === 1) activeYear += 1
      const year = heading.year ?? activeYear
      activeDate = localDate(year, heading.month, heading.day)
      previousMonth = heading.month
      const checked = new Date(`${activeDate}T00:00:00Z`)
      if (checked.toISOString().slice(0, 10) !== activeDate) activeDate = ''
      continue
    }

    if (/^#{1,6}\s+\D/.test(line) ||
      /^(?:daily\s+recap|wager\s+recap|nba\s+bets?|bets?\s+recap)\s*:?$/i.test(line) ||
      /^(?:(?:\d{1,2}\/\d{1,2}(?:\/\d{2,4})?)\s*[-:|]?\s*)?(?:daily\s+)?(?:total|profit|p\/l|record|roi|units|w-?l|win\s*[-/]\s*loss|summary|net)\b/i.test(line) ||
      /^(?:daily\s+)?(?:net\s+)?[+-]?\d+(?:\.\d+)?\s*u(?:nits?)?(?:\s+(?:profit|total))?$/i.test(line)) continue
    const parsed = parseWagerLine(line, activeDate, options.aliases)
    if (!activeDate && !parsed.errors.includes('Add a date or date heading.')) parsed.errors.push('Add a date heading or enter the wager date.')
    const duplicateIds = findDuplicateBetIds(parsed.wager, [...options.existingBets, ...parsedWagers])
    parsedWagers.push({ ...parsed.wager, id: `preview-${rows.length + 1}` })
    rows.push({
      rowId: `row-${rows.length + 1}`,
      sourceLine: rawLine,
      wager: parsed.wager,
      included: parsed.errors.length === 0 && parsed.warnings.length === 0 && duplicateIds.length === 0,
      errors: parsed.errors,
      warnings: parsed.warnings,
      duplicateIds,
    })
  }
  return rows
}

