import { useState } from 'react'
import { useOutletContext } from 'react-router-dom'
import { ClipboardPaste, PenLine } from 'lucide-react'
import { BulkWagerImport } from '../components/BulkWagerImport'
import { WagerForm } from '../components/WagerForm'
import { createEmptyWager } from '../utils/wagerForm'
import { PageHeading } from '../components/PageHeading'
import type { DashboardContext } from '../components/DashboardLayout'
import type { NewBet } from '../types/bet'

type EntryTab = 'manual' | 'bulk'

export function AddBetsPage() {
  const { bets, onAddBet, onAddBets, playerAliases } = useOutletContext<DashboardContext>()
  const [activeTab, setActiveTab] = useState<EntryTab>('manual')
  const [formKey, setFormKey] = useState(0)
  const [saved, setSaved] = useState('')

  async function addManualWager(wager: NewBet) {
    await onAddBet(wager)
    setFormKey((key) => key + 1)
    setSaved('Wager saved to your Mehul 26/27 NBA Tracker account.')
    window.setTimeout(() => setSaved(''), 3500)
  }

  async function addBulkWagers(wagers: NewBet[]) {
    await onAddBets(wagers)
    setSaved(`${wagers.length} wagers saved to your Mehul 26/27 NBA Tracker account.`)
    window.setTimeout(() => setSaved(''), 3500)
  }

  return (
    <>
      <PageHeading title="Add wagers" description="Capture wagers individually or review a pasted daily recap before importing." />
      <div className="entry-tabs" role="tablist" aria-label="Wager entry method">
        <button type="button" role="tab" id="manual-entry-tab" aria-selected={activeTab === 'manual'} aria-controls="manual-entry-panel" className={activeTab === 'manual' ? 'entry-tab entry-tab--active' : 'entry-tab'} onClick={() => setActiveTab('manual')}>
          <PenLine size={16} /> Manual Entry
        </button>
        <button type="button" role="tab" id="bulk-import-tab" aria-selected={activeTab === 'bulk'} aria-controls="bulk-import-panel" className={activeTab === 'bulk' ? 'entry-tab entry-tab--active' : 'entry-tab'} onClick={() => setActiveTab('bulk')}>
          <ClipboardPaste size={16} /> Bulk Import
        </button>
      </div>
      {saved && <div className="form-success" role="status">{saved}</div>}
      {activeTab === 'manual' ? (
        <div className="add-bet-layout" role="tabpanel" id="manual-entry-panel" aria-labelledby="manual-entry-tab">
          <section className="panel form-panel">
            <div className="panel-heading"><div><h2>Wager details</h2><p>Enter the original pick, classification, timing, and result.</p></div></div>
            <WagerForm
              key={formKey}
              initialValue={createEmptyWager()}
              aliases={playerAliases}
              existingBets={bets}
              submitLabel="Save wager"
              onSubmit={addManualWager}
            />
          </section>
          <aside className="panel form-aside">
            <div className="aside-icon"><PenLine size={19} /></div>
            <h3>Keep the original details</h3>
            <p>Original names and pick descriptions stay intact. Unrecognized player aliases remain unresolved until you map them; multi-leg parlay results are not assigned to a single player.</p>
            <div className="aside-divider" />
            <div className="aside-tip"><span className="season-select__dot" /> <span>Season in focus</span></div>
            <strong>NBA 2026–27</strong>
          </aside>
        </div>
      ) : (
        <section role="tabpanel" id="bulk-import-panel" aria-labelledby="bulk-import-tab">
          <BulkWagerImport existingBets={bets} aliases={playerAliases} onImport={addBulkWagers} />
        </section>
      )}
    </>
  )
}
