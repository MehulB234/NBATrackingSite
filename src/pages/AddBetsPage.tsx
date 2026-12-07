import { useState, type FormEvent } from 'react'
import { useOutletContext } from 'react-router-dom'
import { Check, Info, Plus } from 'lucide-react'
import { PageHeading } from '../components/PageHeading'
import type { DashboardContext } from '../components/DashboardLayout'
import type { BetResult } from '../types/bet'

const today = new Date().toISOString().slice(0, 10)

export function AddBetsPage() {
  const { onAddBet } = useOutletContext<DashboardContext>()
  const [saved, setSaved] = useState(false)

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const formData = new FormData(event.currentTarget)
    const odds = Number(formData.get('odds'))
    const stake = Number(formData.get('stake'))
    const result = String(formData.get('result')) as BetResult

    onAddBet({
      placedAt: String(formData.get('date')),
      game: String(formData.get('game')).trim(),
      market: String(formData.get('market')).trim(),
      selection: String(formData.get('selection')).trim(),
      oddsAmerican: odds,
      stake,
      result,
    })
    event.currentTarget.reset()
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
            <label className="form-field">
              <span>Date placed</span>
              <input name="date" type="date" defaultValue={today} required />
            </label>
            <label className="form-field">
              <span>Matchup</span>
              <input name="game" type="text" placeholder="e.g. BOS at NYK" required />
            </label>
            <div className="form-row">
              <label className="form-field">
                <span>Market</span>
                <input name="market" type="text" placeholder="e.g. Player points" required />
              </label>
              <label className="form-field">
                <span>Selection</span>
                <input name="selection" type="text" placeholder="e.g. Jayson Tatum over 27.5" required />
              </label>
            </div>
            <div className="form-row form-row--compact">
              <label className="form-field">
                <span>American odds</span>
                <input name="odds" type="number" placeholder="-110" min="-10000" max="10000" step="1" required
                  onChange={(event) => { if (event.target.value === '0') event.target.setCustomValidity('Odds cannot be zero.'); else event.target.setCustomValidity('') }}
                />
              </label>
              <label className="form-field">
                <span>Stake (USD)</span>
                <div className="input-prefix"><span>$</span><input name="stake" type="number" placeholder="25.00" min="0.01" step="0.01" required /></div>
              </label>
              <label className="form-field">
                <span>Result</span>
                <select name="result" defaultValue="pending">
                  <option value="pending">Pending</option>
                  <option value="win">Win</option>
                  <option value="loss">Loss</option>
                  <option value="push">Push</option>
                </select>
              </label>
            </div>
            <div className="form-actions">
              <p><Info size={15} /> Stored for this session only.</p>
              <button type="submit" className="button button--primary"><Plus size={17} /> Save bet</button>
            </div>
          </form>
        </section>
        <aside className="panel form-aside">
          <div className="aside-icon"><Info size={19} /></div>
          <h3>Make it count</h3>
          <p>Accurate odds, stakes, and results make your analytics more useful. Your entries stay in this browser session until a persistent data source is connected.</p>
          <div className="aside-divider" />
          <div className="aside-tip"><span className="season-select__dot" /> <span>Season in focus</span></div>
          <strong>NBA 2026–27</strong>
        </aside>
      </div>
    </>
  )
}
