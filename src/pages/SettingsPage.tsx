import { useState, type ChangeEvent, type FormEvent } from 'react'
import { useOutletContext } from 'react-router-dom'
import { AlertTriangle, Check, Database, Download, Monitor, ShieldCheck, Upload } from 'lucide-react'
import { PageHeading } from '../components/PageHeading'
import type { DashboardContext } from '../components/DashboardLayout'
import type { BackupRestoreSnapshot } from '../data/supabaseRepository'
import { normalizeAliasKey } from '../data/playerAliases'
import { betsToCsv, downloadTextFile, makeBackup, planBackupRestore, validateBackup } from '../utils/dataManagement'
import type { BackupData } from '../utils/dataManagement'

export function SettingsPage() {
  const { bets, playerAliases, onAddPlayerAlias, onRestoreData, theme, preferenceUpdatedAt, onThemeChange } = useOutletContext<DashboardContext>()
  const [saved, setSaved] = useState(false)
  const [backupErrors, setBackupErrors] = useState<string[]>([])
  const [restorePreview, setRestorePreview] = useState<BackupData | null>(null)
  const [restoreSnapshot, setRestoreSnapshot] = useState<BackupRestoreSnapshot | null>(null)
  const [restoreMode, setRestoreMode] = useState<'merge' | 'replace'>('merge')
  const [skipDuplicates, setSkipDuplicates] = useState(true)
  const [dataMessage, setDataMessage] = useState('')

  async function addAlias(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const formData = new FormData(event.currentTarget)
    const alias = String(formData.get('alias')).trim()
    const canonicalName = String(formData.get('canonicalName')).trim()
    if (!alias || !canonicalName) return
    try {
      await onAddPlayerAlias(alias, canonicalName)
    } catch (caught) {
      setDataMessage(caught instanceof Error ? `Alias save failed: ${caught.message}` : 'Alias save was not confirmed.')
      return
    }
    event.currentTarget.reset()
    setSaved(true)
    window.setTimeout(() => setSaved(false), 2500)
  }

  const aliases = Object.entries(playerAliases)
    .sort(([left], [right]) => left.localeCompare(right))
    .filter(([alias], index, entries) => entries.findIndex(([other]) => normalizeAliasKey(other) === normalizeAliasKey(alias)) === index)
  const restorePlan = restorePreview
    ? planBackupRestore(bets, restorePreview.bets, restoreMode, skipDuplicates)
    : null

  function exportBackup() {
    const backup = makeBackup(bets, playerAliases, theme)
    downloadTextFile(`courtside-iq-backup-${new Date().toISOString().slice(0, 10)}.json`, JSON.stringify(backup, null, 2), 'application/json')
  }

  async function previewBackup(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]
    if (!file) return
    setRestorePreview(null)
    setRestoreSnapshot(null)
    setBackupErrors([])
    setDataMessage('')
    try {
      const parsed: unknown = JSON.parse(await file.text())
      const validation = validateBackup(parsed)
      if (!validation.data) {
        setBackupErrors(validation.errors)
        return
      }
      setRestorePreview(validation.data)
      setRestoreSnapshot({ bets, playerAliases, theme, preferenceUpdatedAt })
    } catch (error) {
      setBackupErrors([error instanceof Error ? `Could not read backup: ${error.message}` : 'Could not read the selected backup file.'])
    } finally {
      event.target.value = ''
    }
  }

  async function restoreBackup() {
    if (!restorePreview || !restorePlan || !restoreSnapshot) return
    if (restorePlan.idConflicts.length > 0) {
      setBackupErrors([`The merge has conflicting wager IDs: ${restorePlan.idConflicts.join(', ')}. Choose replace or resolve the conflicting backup first.`])
      return
    }
    if (restoreMode === 'replace' && !window.confirm(`Replace ${bets.length} current wagers and settings with ${restorePreview.bets.length} backup wagers? This cannot be undone.`)) return

    try {
      await onRestoreData({
        bets: restorePreview.bets,
        playerAliases: restorePreview.playerAliases,
        theme: restorePreview.theme,
      }, restoreMode, skipDuplicates, restoreSnapshot)
      setDataMessage(`${restorePlan.bets.length} wagers restored and confirmed by Supabase. ${restorePlan.duplicateIds.length} duplicate wager${restorePlan.duplicateIds.length === 1 ? '' : 's'} ${skipDuplicates && restoreMode === 'merge' ? 'skipped' : 'reviewed'}.`)
      setRestorePreview(null)
      setRestoreSnapshot(null)
      setBackupErrors([])
    } catch (caught) {
      setBackupErrors([caught instanceof Error ? `Restore failed: ${caught.message}` : 'Restore was not confirmed. Your existing cloud data remains available.'])
    }
  }

  return (
    <>
      <PageHeading title="Settings" description="Tune your workspace and manage your data preferences." />
      <div className="settings-stack">
        <section className="panel settings-panel">
          <div className="settings-heading"><div className="settings-icon"><Monitor size={18} /></div><div><h2>Appearance</h2><p>Choose the dashboard color theme. Your preference is saved automatically.</p></div></div>
          <div className="settings-row">
            <div><strong>Color theme</strong><span>Light mode is the default; dark mode uses navy and slate.</span></div>
            <select
              className="season-setting"
              aria-label="Color theme"
              value={theme}
              onChange={(event) => onThemeChange(event.target.value as 'light' | 'dark')}
            >
              <option value="light">Light</option>
              <option value="dark">Dark</option>
            </select>
          </div>
        </section>
        <section className="panel settings-panel">
          <div className="settings-heading"><div className="settings-icon"><Database size={18} /></div><div><h2>Data &amp; storage</h2><p>Your private betting data is stored in your authenticated Supabase account.</p></div></div>
          <div className="settings-row">
            <div><strong>Current data source</strong><span>Authenticated Supabase account · Row Level Security enabled</span></div>
            <span className="storage-badge"><span /> Supabase cloud</span>
          </div>
          <div className="data-management-actions">
            <div className="panel-heading"><div><h3>Export</h3><p>Download your current wagers and app preferences.</p></div></div>
            <div className="button-row">
              <button type="button" className="button button--secondary" disabled={!bets.length} onClick={() => downloadTextFile('courtside-iq-wagers.csv', betsToCsv(bets), 'text/csv;charset=utf-8')}><Download size={15} /> Export all wagers as CSV</button>
              <button type="button" className="button button--primary" onClick={exportBackup}><Download size={15} /> Download JSON backup</button>
            </div>
            <div className="backup-restore">
              <h3>Restore JSON backup</h3>
              <p>Validate and preview the file before merging or replacing saved cloud data.</p>
              <label className="button button--secondary backup-file-button"><Upload size={15} /> Choose backup file<input type="file" accept="application/json,.json" onChange={(event) => void previewBackup(event)} /></label>
            </div>
            {backupErrors.length > 0 && <div className="validation-summary" role="alert"><strong>Backup not applied:</strong><ul>{backupErrors.map((error) => <li key={error}>{error}</li>)}</ul></div>}
            {restorePreview && restorePlan && (
              <div className="restore-preview">
                <h3>Restore preview</h3>
                <p>{restorePreview.bets.length} wagers · {Object.keys(restorePreview.playerAliases).length} player aliases · {restorePreview.theme} theme</p>
                <div className="restore-mode-options">
                  <label><input type="radio" name="restore-mode" checked={restoreMode === 'merge'} onChange={() => setRestoreMode('merge')} /> Merge into current data</label>
                  <label><input type="radio" name="restore-mode" checked={restoreMode === 'replace'} onChange={() => setRestoreMode('replace')} /> Replace current data</label>
                </div>
                {restoreMode === 'merge' && <label className="filter-check"><input type="checkbox" checked={skipDuplicates} onChange={(event) => setSkipDuplicates(event.target.checked)} /> Skip exact duplicate wagers (recommended)</label>}
                <p className={restorePlan.idConflicts.length ? 'bulk-error' : restorePlan.duplicateIds.length ? 'bulk-warning' : 'bulk-ready'}>
                  <AlertTriangle size={14} /> {restorePlan.idConflicts.length
                    ? `${restorePlan.idConflicts.length} conflicting IDs prevent merge.`
                    : `${restorePlan.duplicateIds.length} potential duplicate wagers detected.`}
                </p>
                <div className="button-row"><button type="button" className="button button--secondary" onClick={() => { setRestorePreview(null); setRestoreSnapshot(null) }}>Cancel</button><button type="button" className="button button--primary" disabled={!restoreSnapshot || (restoreMode === 'merge' && restorePlan.idConflicts.length > 0)} onClick={restoreBackup}>{restoreMode === 'replace' ? 'Confirm replacement' : 'Apply merge'}</button></div>
              </div>
            )}
            {dataMessage && <span className="save-status" role="status"><Check size={15} /> {dataMessage}</span>}
          </div>
        </section>
        <section className="panel settings-panel">
          <div className="settings-heading"><div className="settings-icon"><ShieldCheck size={18} /></div><div><h2>Season</h2><p>Current analytics season.</p></div></div>
          <div className="settings-row">
            <div><strong>Active season</strong><span>Season context for your analytics.</span></div>
            <span className="storage-badge">NBA 2026–27</span>
          </div>
        </section>
        <section className="panel settings-panel">
          <div className="settings-heading"><div className="settings-icon"><Database size={18} /></div><div><h2>Player aliases</h2><p>Exact, configurable mappings only. Unknown names remain unresolved.</p></div></div>
          <form className="alias-form" onSubmit={addAlias}>
            <label className="form-field"><span>Alias</span><input name="alias" placeholder="Nickname or abbreviation" required /></label>
            <label className="form-field"><span>Verified canonical name</span><input name="canonicalName" placeholder="Full player name" required /></label>
            <button type="submit" className="button button--primary">Add mapping</button>
          </form>
          {saved && <span role="status" className="save-status"><Check size={15} /> Alias mapping confirmed by Supabase</span>}
          <div className="alias-map-list">
            {aliases.map(([alias, canonicalName]) => (
              <div className="alias-map-row" key={alias}><span>{alias}</span><span>→</span><strong>{canonicalName}</strong></div>
            ))}
          </div>
          <p className="alias-note">Unresolved wager names can be reviewed and mapped on Player Analytics. Alias changes update matching wagers and are saved automatically.</p>
        </section>
      </div>
    </>
  )
}
