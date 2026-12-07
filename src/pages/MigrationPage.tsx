import { useMemo, useState, type ChangeEvent } from 'react'
import { Activity, AlertTriangle, CheckCircle2, CloudUpload, FileUp, LogOut, ShieldCheck } from 'lucide-react'
import { calculateSeasonSummary, formatPercentage, formatUnits } from '../utils/analytics'
import type { BackupData } from '../utils/dataManagement'
import type { CloudWorkspace } from '../data/supabaseRepository'
import { parseMigrationBackup, readLocalMigrationData } from '../data/migration'

function getInitialMigrationSource(): { source: BackupData | null; error: string } {
  try {
    return { source: readLocalMigrationData(window.localStorage), error: '' }
  } catch (caught) {
    return {
      source: null,
      error: caught instanceof Error ? caught.message : 'Could not read saved browser data.',
    }
  }
}

export function MigrationPage({
  cloudWorkspace,
  onMigrate,
  onSignOut,
}: {
  cloudWorkspace: CloudWorkspace
  onMigrate: (data: BackupData) => Promise<void>
  onSignOut: () => void
}) {
  const [initialSource] = useState(getInitialMigrationSource)
  const [source, setSource] = useState<BackupData | null>(initialSource.source)
  const [sourceLabel, setSourceLabel] = useState('Browser data')
  const [error, setError] = useState(initialSource.error)
  const [busy, setBusy] = useState(false)

  const summary = useMemo(() => source ? calculateSeasonSummary(source.bets) : null, [source])
  const conflictCount = source
    ? source.bets.filter((bet) => cloudWorkspace.bets.some((cloudBet) => cloudBet.id === bet.id)).length
    : 0

  async function loadBackup(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]
    if (!file) return
    setSource(null)
    setError('')
    try {
      const data = parseMigrationBackup(JSON.parse(await file.text()))
      setSource(data)
      setSourceLabel(file.name)
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not validate this backup.')
    } finally {
      event.target.value = ''
    }
  }

  async function confirmMigration() {
    if (!source || busy) return
    setBusy(true)
    setError('')
    try {
      await onMigrate(source)
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Migration failed. Your local backup remains available; retry after resolving the error.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <main className="migration-page">
      <header className="migration-header">
        <div className="migration-brand"><span className="migration-brand__mark"><Activity size={17} /></span><strong>Mehul 26/27 NBA Tracker</strong></div>
        <button type="button" className="button button--secondary" onClick={onSignOut}><LogOut size={15} /> Sign out</button>
      </header>
      <section className="migration-card panel">
        <div className="migration-icon"><ShieldCheck size={23} /></div>
        <span className="eyebrow">One-time secure setup</span>
        <h1>Review your existing wagers</h1>
        <p className="migration-intro">Choose the browser data or a verified JSON backup to copy into your private Mehul 26/27 NBA Tracker account. Nothing uploads until you confirm.</p>

        <label className="button button--secondary migration-file">
          <FileUp size={16} /> Choose JSON backup
          <input type="file" accept="application/json,.json" onChange={(event) => void loadBackup(event)} />
        </label>
        <p className="migration-source">Current source: <strong>{sourceLabel}</strong></p>

        {error && <div className="migration-error" role="alert"><AlertTriangle size={17} /><span>{error}</span></div>}

        {source && summary && (
          <div className="migration-preview">
            <div className="panel-heading">
              <div><h2>Migration preview</h2><p>{source.bets.length} wagers · {Object.keys(source.playerAliases).length} player aliases · {source.theme} theme</p></div>
              <span className="tag tag--blue">{conflictCount} matching cloud IDs</span>
            </div>
            <div className="migration-metrics">
              <div><span>Official record</span><strong>{summary.officialRecord.wins}–{summary.officialRecord.losses}</strong></div>
              <div><span>Official win rate</span><strong>{formatPercentage(summary.officialRecord.winPercentage)}</strong></div>
              <div><span>Net profit</span><strong className={summary.netProfit >= 0 ? 'positive-value' : 'negative-value'}>{formatUnits(summary.netProfit)}u</strong></div>
              <div><span>ROI</span><strong className={summary.roi >= 0 ? 'positive-value' : 'negative-value'}>{formatPercentage(summary.roi)}</strong></div>
            </div>
            <p className="migration-safety"><CheckCircle2 size={16} /> Existing cloud rows are never overwritten. Matching IDs are verified before migration can complete. Your local backup will not be deleted.</p>
            <button type="button" className="button button--primary migration-confirm" disabled={busy} onClick={() => void confirmMigration()}>
              <CloudUpload size={16} /> {busy ? 'Uploading and verifying…' : 'Confirm secure migration'}
            </button>
          </div>
        )}
      </section>
    </main>
  )
}
