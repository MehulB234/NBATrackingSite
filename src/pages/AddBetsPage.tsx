import { useState, type FormEvent } from 'react'
import { useOutletContext } from 'react-router-dom'
import { Check, Info, Plus } from 'lucide-react'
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

export function AddBetsPage() {
  const { onAddBet } = useOutletContext<DashboardContext>()
  const [saved, setSaved] = useState(false)
  const [market, setMarket] = useState<BetMarket>('PTS')
  const [classification, setClassification] = useState<BetClassification>('official')
  const [direction, setDirection] = useState<BetDirection>('over')
  const [result, setResult] = useState<BetResult>('pending')
  const [isHookLoss, setIsHookLoss] = useState(false)

  function handleMarketChange(value: string) {
    const nextMarket = BET_MARKETS.find((option) => option === value)
    if (!nextMarket) return

    setMarket(nextMarket)
    if (nextMarket === 'LOTTO') {
      setClassification('lotto')
      setDirection('not_applicable')
    } else if (classification === 'lotto') {
      setClassification('official')
      setDirection('over')
    }
  }

  function handleClassificationChange(value: string) {
    const nextClassification = BET_CLASSIFICATIONS.find((option) => option === value)
    if (!nextClassification) return

    setClassification(nextClassification)
    if (nextClassification === 'lotto') {
      setMarket('LOTTO')
      setDirection('not_applicable')
    } else if (market === 'LOTTO') {
      setMarket('PTS')
      setDirection('over')
    }
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const formData = new FormData(event.currentTarget)
    const oddsAmerican = Number(formData.get('odds'))
    const stakeUnits = Number(formData.get('stakeUnits'))
    const line = market === 'LOTTO' ? null : Number(formData.get('line'))
    const sportsbook = String(formData.get('sportsbook')).trim()

    onAddBet({
      date: String(formData.get('date')),
      playerName: String(formData.get('playerName')).trim(),
      originalPick: String(formData.get('originalPick')).trim(),
      market,
      direction,
      line,
      oddsAmerican,
      stakeUnits,
      result,
      classification,
      isHookLoss,
      ...(sportsbook ? { sportsbook } : {}),
    })
    event.currentTarget.reset()
    setMarket('PTS')
    setClassification('official')
    setDirection('over')
    setResult('pending')
    setIsHookLoss(false)
    setSaved(true)
    window.setTimeout(() => setSaved(false), 3500)
  }

  return (
    <>
      <PageHeading title="Add a bet" description="Log a wager to start building your season's picture." />
      <div className="add-bet-layout">
        <section className="panel form-panel">
          <div className="panel-heading">
            <div><h2>Bet details</h2><p>Enter the details exactly as you placed them.</p></div>
          </div>
          {saved && <div className="form-success" role="status"><Check size={16} /> Bet added to this session.</div>}
          <form onSubmit={handleSubmit} className="bet-form">
            <div className="form-row">
              <label className="form-field">
                <span>Date</span>
                <input name="date" type="date" defaultValue={today} required />
              </label>
              <label className="form-field">
                <span>Player name</span>
                <input name="playerName" type="text" placeholder="e.g. Jayson Tatum" required />
              </label>
            </div>
            <label className="form-field">
              <span>Original pick description</span>
              <input name="originalPick" type="text" placeholder="e.g. Jayson Tatum over 27.5 points" required />
            </label>
            <div className="form-row form-row--compact">
              <label className="form-field">
                <span>Market</span>
                <select name="market" value={market} onChange={(event) => handleMarketChange(event.target.value)}>
                  {BET_MARKETS.map((option) => <option key={option} value={option}>{option}</option>)}
                </select>
              </label>
              <label className="form-field">
                <span>Classification</span>
                <select name="classification" value={classification} onChange={(event) => handleClassificationChange(event.target.value)}>
                  {BET_CLASSIFICATIONS.map((option) => <option key={option} value={option}>{option}</option>)}
                </select>
              </label>
              <label className="form-field">
                <span>Direction</span>
                <select
                  name="direction"
                  value={direction}
                  disabled={market === 'LOTTO'}
                  onChange={(event) => {
                    const nextDirection = BET_DIRECTIONS.find((option) => option === event.target.value)
                    if (nextDirection) setDirection(nextDirection)
                  }}
                >
                  {BET_DIRECTIONS.map((option) => (
                    <option key={option} value={option}>{option === 'not_applicable' ? 'Not applicable' : option}</option>
                  ))}
                </select>
              </label>
            </div>
            <div className="form-row form-row--compact">
              <label className="form-field">
                <span>Line</span>
                <input name="line" type="number" step="any" placeholder="27.5" required={market !== 'LOTTO'} disabled={market === 'LOTTO'} />
              </label>
              <label className="form-field">
                <span>American odds</span>
                <input
                  name="odds"
                  type="number"
                  placeholder="-110"
                  step="any"
                  required
                  onChange={(event) => {
                    if (event.target.value && Number(event.target.value) === 0) event.target.setCustomValidity('Odds cannot be zero.')
                    else event.target.setCustomValidity('')
                  }}
                />
              </label>
              <label className="form-field">
                <span>Stake (units)</span>
                <div className="input-prefix"><span>u</span><input name="stakeUnits" type="number" placeholder="1.00" min="0.000001" step="any" required /></div>
              </label>
            </div>
            <div className="form-row">
              <label className="form-field">
                <span>Result</span>
                <select
                  name="result"
                  value={result}
                  onChange={(event) => {
                    const nextResult = BET_RESULTS.find((option) => option === event.target.value)
                    if (!nextResult) return
                    setResult(nextResult)
                    if (nextResult !== 'loss') setIsHookLoss(false)
                  }}
                >
                  {BET_RESULTS.map((option) => <option key={option} value={option}>{option}</option>)}
                </select>
              </label>
              <label className="form-field">
                <span>Sportsbook <small>(optional)</small></span>
                <input name="sportsbook" type="text" placeholder="e.g. DraftKings" />
              </label>
            </div>
            <label className="hook-loss-control">
              <input
                type="checkbox"
                name="hookLoss"
                checked={isHookLoss}
                disabled={result !== 'loss'}
                onChange={(event) => setIsHookLoss(event.target.checked)}
              />
              <span>Hook loss</span>
              <small>Counts as a normal loss in all calculations.</small>
            </label>
            <div className="form-actions">
              <p><Info size={15} /> Stored for this session only.</p>
              <button type="submit" className="button button--primary"><Plus size={17} /> Save bet</button>
            </div>
          </form>
        </section>
        <aside className="panel form-aside">
          <div className="aside-icon"><Info size={19} /></div>
          <h3>Make it count</h3>
          <p>Record the original line, odds, and stake in units. Pushes count as wagered units, but are excluded from ROI stake.</p>
          <div className="aside-divider" />
          <div className="aside-tip"><span className="season-select__dot" /> <span>Season in focus</span></div>
          <strong>NBA 2026–27</strong>
        </aside>
      </div>
    </>
  )
}
