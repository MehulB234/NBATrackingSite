import { useState, type FormEvent } from 'react'
import { Check, X } from 'lucide-react'
import { resolvePlayerAlias } from '../data/playerAliases'
import type { PlayerAliasMap } from '../data/playerAliases'
import { BET_CLASSIFICATIONS, BET_DIRECTIONS, BET_MARKETS, BET_RESULTS } from '../types/bet'
import type { Bet, BetClassification, BetDirection, BetMarket, BetResult, NewBet } from '../types/bet'
import { validateNewBet } from '../utils/betValidation'
import { getCollaboratorNames } from '../utils/analytics'
import { splitCollaborators } from '../utils/wagerForm'

export function WagerForm({
  initialValue,
  aliases,
  existingBets,
  submitLabel,
  onSubmit,
  onCancel,
}: {
  initialValue: NewBet
  aliases: PlayerAliasMap
  existingBets: readonly Bet[]
  submitLabel: string
  onSubmit: (wager: NewBet) => void | Promise<void>
  onCancel?: () => void
}) {
  const [market, setMarket] = useState<BetMarket | null>(initialValue.market)
  const [direction, setDirection] = useState<BetDirection>(initialValue.direction)
  const [classification, setClassification] = useState<BetClassification>(initialValue.classification)
  const [result, setResult] = useState<BetResult>(initialValue.result)
  const [originalPlayerName, setOriginalPlayerName] = useState(initialValue.originalPlayerName ?? '')
  const [canonicalPlayerName, setCanonicalPlayerName] = useState(initialValue.canonicalPlayerName ?? '')
  const [isHookLoss, setIsHookLoss] = useState(initialValue.isHookLoss)
  const [isDejuicerParlay, setIsDejuicerParlay] = useState(initialValue.isDejuicerParlay)
  const [overnight, setOvernight] = useState(initialValue.overnight)
  const [validationErrors, setValidationErrors] = useState<string[]>([])
  const playerNameSuggestions = [...new Set(
    Object.entries(aliases).flatMap(([alias, canonicalName]) => [alias, canonicalName]),
  )]
  const collaborators = getCollaboratorNames(existingBets)

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = event.currentTarget
    const data = new FormData(form)
    const lineValue = String(data.get('line') ?? '').trim()
    const sportsbook = String(data.get('sportsbook') ?? '').trim()
    const notes = String(data.get('notes') ?? '').trim()
    const wager: NewBet = {
      date: String(data.get('date') ?? ''),
      originalPlayerName: originalPlayerName.trim() || null,
      canonicalPlayerName: market === 'PARLAY' ? null : canonicalPlayerName.trim() || null,
      originalPick: String(data.get('originalPick') ?? '').trim(),
      market,
      direction,
      line: lineValue ? Number(lineValue) : null,
      oddsAmerican: Number(data.get('odds')),
      stakeUnits: Number(data.get('stakeUnits')),
      result,
      classification,
      isDejuicerParlay,
      isHookLoss,
      overnight,
      collaborators: splitCollaborators(String(data.get('collaborators') ?? '')),
      ...(sportsbook ? { sportsbook } : {}),
      ...(notes ? { notes } : {}),
    }
    const errors = validateNewBet(wager)
    setValidationErrors(errors)
    if (errors.length) {
      form.reportValidity()
      return
    }
    const duplicate = existingBets.some((bet) => (
      bet.date === wager.date &&
      bet.originalPick.trim().toLocaleLowerCase() === wager.originalPick.trim().toLocaleLowerCase() &&
      bet.oddsAmerican === wager.oddsAmerican &&
      bet.stakeUnits === wager.stakeUnits &&
      bet.result === wager.result
    ))
    if (duplicate && !window.confirm('A similar wager already exists. Save this wager anyway?')) return
    try {
      await onSubmit(wager)
    } catch (caught) {
      setValidationErrors([caught instanceof Error ? `Could not save wager: ${caught.message}` : 'Could not save wager. Please try again.'])
    }
  }

  return (
    <form onSubmit={submit} className="bet-form">
      {validationErrors.length > 0 && <div className="validation-summary" role="alert"><strong>Review these fields:</strong><ul>{validationErrors.map((error) => <li key={error}>{error}</li>)}</ul></div>}
      <div className="form-row">
        <label className="form-field"><span>Date</span><input name="date" type="date" defaultValue={initialValue.date} required /></label>
        <label className="form-field"><span>Statistical market</span>
          <select name="market" value={market ?? ''} onChange={(event) => {
            const selected = BET_MARKETS.find((option) => option === event.target.value) ?? null
            setMarket(selected)
            if (selected === 'PARLAY') setCanonicalPlayerName('')
            else if (originalPlayerName) setCanonicalPlayerName(resolvePlayerAlias(originalPlayerName, aliases) ?? '')
          }}>
            <option value="">Unknown / not recorded</option>
            {BET_MARKETS.map((option) => <option key={option} value={option}>{option === 'PARLAY' ? 'PARLAY (multi-leg)' : option}</option>)}
          </select>
        </label>
      </div>
      <label className="form-field"><span>Original pick description</span><input name="originalPick" defaultValue={initialValue.originalPick} placeholder="Enter the original wager description" required /></label>
      <div className="form-row">
        <label className="form-field"><span>Original player name <small>(optional)</small></span>
          <input name="originalPlayerName" type="text" list="player-alias-suggestions" value={originalPlayerName} onChange={(event) => {
            setOriginalPlayerName(event.target.value)
            setCanonicalPlayerName(resolvePlayerAlias(event.target.value, aliases) ?? '')
          }} placeholder="Name as written on the wager" />
        </label>
        <label className="form-field"><span>Canonical player name <small>(optional)</small></span>
          <input name="canonicalPlayerName" value={canonicalPlayerName} disabled={market === 'PARLAY'} onChange={(event) => setCanonicalPlayerName(event.target.value)} placeholder="Verified name; aliases resolve exactly" />
        </label>
        <datalist id="player-alias-suggestions">{playerNameSuggestions.map((name) => <option key={name} value={name} />)}</datalist>
      </div>
      <div className="form-row form-row--compact">
        <label className="form-field"><span>Direction</span><select name="direction" value={direction} onChange={(event) => {
          const selected = BET_DIRECTIONS.find((option) => option === event.target.value)
          if (selected) setDirection(selected)
        }}>{BET_DIRECTIONS.map((option) => <option key={option} value={option}>{option === 'not_applicable' ? 'Not applicable' : option}</option>)}</select></label>
        <label className="form-field"><span>Line <small>(optional)</small></span><input name="line" type="number" step="any" defaultValue={initialValue.line ?? ''} placeholder="27.5" /></label>
        <label className="form-field"><span>Classification</span><select name="classification" value={classification} onChange={(event) => {
          const selected = BET_CLASSIFICATIONS.find((option) => option === event.target.value)
          if (selected) setClassification(selected)
        }}>{BET_CLASSIFICATIONS.map((option) => <option key={option} value={option}>{option}</option>)}</select></label>
      </div>
      <div className="form-row form-row--compact">
        <label className="form-field"><span>American odds</span><input name="odds" type="number" step="1" defaultValue={initialValue.oddsAmerican} required onChange={(event) => {
          const odds = Number(event.target.value)
          event.target.setCustomValidity(event.target.value && (!Number.isInteger(odds) || Math.abs(odds) < 100)
            ? 'American odds must be an integer with an absolute value of at least 100.' : '')
        }} /></label>
        <label className="form-field"><span>Stake (units)</span><div className="input-prefix"><span>u</span><input name="stakeUnits" type="number" min="0" step="any" defaultValue={initialValue.stakeUnits} required onChange={(event) => {
          const stake = Number(event.target.value)
          event.target.setCustomValidity(event.target.value && stake <= 0 ? 'Stake must be greater than zero.' : '')
        }} /></div></label>
        <label className="form-field"><span>Result</span><select name="result" value={result} onChange={(event) => {
          const selected = BET_RESULTS.find((option) => option === event.target.value)
          if (!selected) return
          setResult(selected)
          if (selected !== 'loss') setIsHookLoss(false)
        }}>{BET_RESULTS.map((option) => <option key={option} value={option}>{option}</option>)}</select></label>
      </div>
      <div className="form-row">
        <label className="form-field"><span>Collaborators <small>(comma separated)</small></span><input name="collaborators" list="known-collaborators" defaultValue={initialValue.collaborators.join(', ')} placeholder="A1, Gally, or add someone new" /><datalist id="known-collaborators">{collaborators.map((name) => <option key={name} value={name} />)}</datalist></label>
        <label className="form-field"><span>Sportsbook <small>(optional)</small></span><input name="sportsbook" defaultValue={initialValue.sportsbook ?? ''} placeholder="Sportsbook name" /></label>
      </div>
      <label className="form-field"><span>Notes <small>(optional)</small></span><textarea name="notes" rows={2} defaultValue={initialValue.notes ?? ''} placeholder="Optional context" /></label>
      <div className="bet-flags">
        <label className="hook-loss-control"><input type="checkbox" name="overnight" checked={overnight} onChange={(event) => setOvernight(event.target.checked)} /><span>Overnight</span><small>Explicitly placed the night before.</small></label>
        <label className="hook-loss-control"><input type="checkbox" name="dejuicer" checked={isDejuicerParlay} onChange={(event) => setIsDejuicerParlay(event.target.checked)} /><span>Dejuicer parlay</span><small>Tracked separately from combo props.</small></label>
        <label className="hook-loss-control"><input type="checkbox" name="hookLoss" checked={isHookLoss} disabled={result !== 'loss'} onChange={(event) => setIsHookLoss(event.target.checked)} /><span>Hook loss</span><small>Counts as a normal loss.</small></label>
      </div>
      <div className="form-actions">
        <p><Check size={15} /> Changes are confirmed by Supabase before they are reported as saved.</p>
        <div className="button-row">
          {onCancel && <button type="button" className="button button--secondary" onClick={onCancel}><X size={15} /> Cancel</button>}
          <button type="submit" className="button button--primary">{submitLabel}</button>
        </div>
      </div>
    </form>
  )
}
