import { useState, type FormEvent } from 'react'
import { useOutletContext } from 'react-router-dom'
import { Check, Database, Monitor, ShieldCheck } from 'lucide-react'
import { PageHeading } from '../components/PageHeading'
import type { DashboardContext } from '../components/DashboardLayout'
import { normalizeAliasKey } from '../data/playerAliases'

export function SettingsPage() {
  const { playerAliases, onAddPlayerAlias, theme, onThemeChange } = useOutletContext<DashboardContext>()
  const [saved, setSaved] = useState(false)

  function addAlias(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const formData = new FormData(event.currentTarget)
    const alias = String(formData.get('alias')).trim()
    const canonicalName = String(formData.get('canonicalName')).trim()
    if (!alias || !canonicalName) return
    onAddPlayerAlias(alias, canonicalName)
    event.currentTarget.reset()
    setSaved(true)
    window.setTimeout(() => setSaved(false), 2500)
  }

  const aliases = Object.entries(playerAliases)
    .sort(([left], [right]) => left.localeCompare(right))
    .filter(([alias], index, entries) => entries.findIndex(([other]) => normalizeAliasKey(other) === normalizeAliasKey(alias)) === index)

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
          <div className="settings-heading"><div className="settings-icon"><Database size={18} /></div><div><h2>Data &amp; storage</h2><p>Your betting data stays in this browser.</p></div></div>
          <div className="settings-row">
            <div><strong>Current data source</strong><span>Local browser storage · Supabase is not connected</span></div>
            <span className="storage-badge"><span /> Local storage</span>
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
          {saved && <span role="status" className="save-status"><Check size={15} /> Alias mapping saved to this browser</span>}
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
