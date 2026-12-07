import { useState, type FormEvent } from 'react'
import { useOutletContext } from 'react-router-dom'
import { Check, Info, Plus } from 'lucide-react'
import { getCollaboratorNames } from '../utils/analytics'
import { resolvePlayerAlias } from '../data/playerAliases'
import { PageHeading } from '../components/PageHeading'
import type { DashboardContext } from '../components/DashboardLayout'
import {
  BET_CLASSIFICATIONS,
  BET_DIRECTIONS,
  BET_MARKETS,
  BET_RESULTS,
} from '../types/bet'
import type { BetClassification, BetDirection, BetMarket, BetResult } from '../types/bet'

const now = new Date()
const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`

function parseCollaborators(value: string): string[] {
  const names = new Map<string, string>()
  for (const rawName of value.split(',')) {
    const name = rawName.trim()
    if (name && !names.has(name.toLocaleLowerCase())) names.set(name.toLocaleLowerCase(), name)
  }
  return [...names.values()]
}

export function AddBetsPage() {
  const { bets, onAddBet, playerAliases } = useOutletContext<DashboardContext>()
  const [saved, setSaved] = useState(false)
  const [market, setMarket] = useState<BetMarket | null>('PTS')
  const [classification, setClassification] = useState<BetClassification>('official')
  const [direction, setDirection] = useState<BetDirection>('over')
  const [result, setResult] = useState<BetResult>('pending')
  const [originalPlayerName, setOriginalPlayerName] = useState('')
  const [canonicalPlayerName, setCanonicalPlayerName] = useState('')
  const [isHookLoss, setIsHookLoss] = useState(false)
  const [isDejuicerParlay, setIsDejuicerParlay] = useState(false)
  const [overnight, setOvernight] = useState(false)
  const collaborators = getCollaboratorNames(bets)
  const playerNameSuggestions = [...new Set(
    Object.entries(playerAliases).flatMap(([alias, canonicalName]) => [alias, canonicalName]),
  )]

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const formData = new FormData(event.currentTarget)
    const lineValue = String(formData.get('line')).trim()
    const sportsbook = String(formData.get('sportsbook')).trim()
    const notes = String(formData.get('notes')).trim()

    onAddBet({
      date: String(formData.get('date')),
      originalPlayerName: originalPlayerName.trim() || null,
      canonicalPlayerName: market === 'PARLAY' ? null : canonicalPlayerName.trim() || null,
      originalPick: String(formData.get('originalPick')).trim(),
      market,
      direction,
      line: lineValue ? Number(lineValue) : null,
      oddsAmerican: Number(formData.get('odds')),
      stakeUnits: Number(formData.get('stakeUnits')),
      result,
      classification,
      isDejuicerParlay,
      isHookLoss,
      overnight,
      collaborators: parseCollaborators(String(formData.get('collaborators'))),
      ...(sportsbook ? { sportsbook } : {}),
      ...(notes ? { notes } : {}),
    })
    event.currentTarget.reset()
    setMarket('PTS')
    setClassification('official')
    setDirection('over')
    setResult('pending')
    setOriginalPlayerName('')
    setCanonicalPlayerName('')
    setIsHookLoss(false)
    setIsDejuicerParlay(false)
    setOvernight(false)
    setSaved(true)
    window.setTimeout(() => setSaved(false), 3500)
  }

  return (
    <>
      <PageHeading title="Add a bet" description="Capture the wager as placed, without losing its original wording." />
      <div className="add-bet-layout">
        <section className="panel form-panel">
          <div className="panel-heading">
            <div><h2>Wager details</h2><p>Enter the original pick, classification, timing, and result.</p></div>
          </div>
          {saved && <div className="form-success" role="status"><Check size={16} /> Wager added to this session.</div>}
          <form onSubmit={handleSubmit} className="bet-form">
            <div className="form-row">
              <label className="form-field">
                <span>Date</span>
                <input name="date" type="date" defaultValue={today} required />
              </label>
              <label className="form-field">
                <span>Statistical market</span>
                <select
                  name="market"
                  value={market ?? ''}
                  onChange={(event) => {
                    const value = event.target.value
                    const selected = BET_MARKETS.find((option) => option === value)
                    setMarket(selected ?? null)
                    if (selected === 'PARLAY') setCanonicalPlayerName('')
                    else if (originalPlayerName) setCanonicalPlayerName(resolvePlayerAlias(originalPlayerName, playerAliases) ?? '')
                  }}
                >
                  <option value="">Unknown / not recorded</option>
                  {BET_MARKETS.map((option) => <option key={option} value={option}>{option === 'PARLAY' ? 'PARLAY (multi-leg)' : option}</option>)}
                </select>
              </label>
            </div>
            <label className="form-field">
              <span>Original pick description</span>
              <input name="originalPick" type="text" placeholder="Enter the original wager description" required />
            </label>
            <div className="form-row">
              <label className="form-field">
                <span>Original player name <small>(optional)</small></span>
                <input
                  name="originalPlayerName"
                  type="text"
                  list="player-alias-suggestions"
                  placeholder="Name as written on the wager"
                  value={originalPlayerName}
                  onChange={(event) => {
                    setOriginalPlayerName(event.target.value)
                    setCanonicalPlayerName(resolvePlayerAlias(event.target.value, playerAliases) ?? '')
                  }}
                />
              </label>
              <label className="form-field">
                <span>Canonical player name <small>(optional)</small></span>
                <input
                  name="canonicalPlayerName"
                  type="text"
                  placeholder={market === 'PARLAY' ? 'Multi-player parlays are not attributed' : 'Alias resolves automatically; you can correct it'}
                  value={canonicalPlayerName}
                  disabled={market === 'PARLAY'}
                  onChange={(event) => setCanonicalPlayerName(event.target.value)}
                />
              </label>
              <datalist id="player-alias-suggestions">
                {playerNameSuggestions.map((name) => <option key={name} value={name} />)}
              </datalist>
            </div>
            <div className="form-row form-row--compact">
              <label className="form-field">
                <span>Direction</span>
                <select name="direction" value={direction} onChange={(event) => {
                  const selected = BET_DIRECTIONS.find((option) => option === event.target.value)
                  if (selected) setDirection(selected)
                }}>
                  {BET_DIRECTIONS.map((option) => <option key={option} value={option}>{option === 'not_applicable' ? 'Not applicable' : option}</option>)}
                </select>
              </label>
              <label className="form-field">
                <span>Line <small>(optional)</small></span>
                <input name="line" type="number" step="any" placeholder="27.5" />
              </label>
              <label className="form-field">
                <span>Classification</span>
                <select name="classification" value={classification} onChange={(event) => {
                  const selected = BET_CLASSIFICATIONS.find((option) => option === event.target.value)
                  if (selected) setClassification(selected)
                }}>
                  {BET_CLASSIFICATIONS.map((option) => <option key={option} value={option}>{option}</option>)}
                </select>
              </label>
            </div>
            <div className="form-row form-row--compact">
              <label className="form-field">
                <span>American odds</span>
                <input
                  name="odds"
                  type="number"
                  placeholder="-110"
                  step="1"
                  required
                  onChange={(event) => {
                    const odds = Number(event.target.value)
                    if (event.target.value && (!Number.isInteger(odds) || Math.abs(odds) < 100)) {
                      event.target.setCustomValidity('American odds must be an integer with an absolute value of at least 100.')
                    } else {
                      event.target.setCustomValidity('')
                    }
                  }}
                />
              </label>
              <label className="form-field">
                <span>Stake (units)</span>
                <div className="input-prefix"><span>u</span><input name="stakeUnits" type="number" placeholder="1.00" min="0" step="any" required onChange={(event) => {
                  const stake = Number(event.target.value)
                  event.target.setCustomValidity(event.target.value && stake <= 0 ? 'Stake must be greater than zero.' : '')
                }} /></div>
              </label>
              <label className="form-field">
                <span>Result</span>
                <select name="result" value={result} onChange={(event) => {
                  const selected = BET_RESULTS.find((option) => option === event.target.value)
                  if (!selected) return
                  setResult(selected)
                  if (selected !== 'loss') setIsHookLoss(false)
                }}>
                  {BET_RESULTS.map((option) => <option key={option} value={option}>{option}</option>)}
                </select>
              </label>
            </div>
            <div className="form-row">
              <label className="form-field">
                <span>Collaborators <small>(comma separated)</small></span>
                <input
                  name="collaborators"
                  type="text"
                  list="known-collaborators"
                  placeholder="A1, Gally, or add someone new"
                />
                <datalist id="known-collaborators">
                  {collaborators.map((name) => <option key={name} value={name} />)}
                </datalist>
              </label>
              <label className="form-field">
                <span>Sportsbook <small>(optional)</small></span>
                <input name="sportsbook" type="text" placeholder="Sportsbook name" />
              </label>
            </div>
            <label className="form-field">
              <span>Notes <small>(optional)</small></span>
              <textarea name="notes" rows={2} placeholder="Optional context" />
            </label>
            <div className="bet-flags">
              <label className="hook-loss-control">
                <input type="checkbox" name="overnight" checked={overnight} onChange={(event) => setOvernight(event.target.checked)} />
                <span>Overnight</span>
                <small>Explicitly placed the night before.</small>
              </label>
              <label className="hook-loss-control">
                <input type="checkbox" name="dejuicer" checked={isDejuicerParlay} onChange={(event) => setIsDejuicerParlay(event.target.checked)} />
                <span>Dejuicer parlay</span>
                <small>Tracked separately from combo props.</small>
              </label>
              <label className="hook-loss-control">
                <input
                  type="checkbox"
                  name="hookLoss"
                  checked={isHookLoss}
                  disabled={result !== 'loss'}
                  onChange={(event) => setIsHookLoss(event.target.checked)}
                />
                <span>Hook loss</span>
                <small>Counts as a normal loss.</small>
              </label>
            </div>
            <div className="form-actions">
              <p><Info size={15} /> Stored for this session only.</p>
              <button type="submit" className="button button--primary"><Plus size={17} /> Save wager</button>
            </div>
          </form>
        </section>
        <aside className="panel form-aside">
          <div className="aside-icon"><Info size={19} /></div>
          <h3>Keep the original details</h3>
          <p>Original names and pick descriptions stay intact. Unrecognized player aliases remain unresolved until you map them; multi-leg parlay results are not assigned to a single player.</p>
          <div className="aside-divider" />
          <div className="aside-tip"><span className="season-select__dot" /> <span>Season in focus</span></div>
          <strong>NBA 2026–27</strong>
        </aside>
      </div>
    </>
  )
}
