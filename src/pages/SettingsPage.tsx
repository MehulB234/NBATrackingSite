import { useState, type FormEvent } from 'react'
import { useOutletContext } from 'react-router-dom'
import { Check, Database, Moon, ShieldCheck } from 'lucide-react'
import { PageHeading } from '../components/PageHeading'
import type { DashboardContext } from '../components/DashboardLayout'
import { normalizeAliasKey } from '../data/playerAliases'

export function SettingsPage() {
  const { playerAliases, onAddPlayerAlias } = useOutletContext<DashboardContext>()
  const [compact, setCompact] = useState(false)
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
          <div className="settings-heading"><div className="settings-icon"><Moon size={18} /></div><div><h2>Appearance</h2><p>Make your workspace feel right.</p></div></div>
          <div className="settings-row">
            <div><strong>Compact layout</strong><span>Reduce spacing across tables and lists.</span></div>
            <button className={`toggle${compact ? ' toggle--on' : ''}`} type="button" role="switch" aria-checked={compact} aria-label="Compact layout" onClick={() => setCompact((value) => !value)}><span /></button>
          </div>
        </section>
        <section className="panel settings-panel">
          <div className="settings-heading"><div className="settings-icon"><Database size={18} /></div><div><h2>Data &amp; storage</h2><p>Your betting data is yours.</p></div></div>
          <div className="settings-row">
            <div><strong>Current data source</strong><span>Session-only storage · Supabase integration not connected</span></div>
            <span className="storage-badge"><span /> Local session</span>
          </div>
        </section>
        <section className="panel settings-panel">
          <div className="settings-heading"><div className="settings-icon"><ShieldCheck size={18} /></div><div><h2>Season preferences</h2><p>Set the season shown throughout your dashboard.</p></div></div>
          <div className="settings-row">
            <div><strong>Active season</strong><span>Season context for your analytics.</span></div>
            <select className="season-setting" defaultValue="2026-27"><option value="2026-27">NBA 2026–27</option></select>
          </div>
          <div className="settings-save">
            {saved && <span role="status" className="save-status"><Check size={15} /> Preferences saved</span>}
            <button className="button button--secondary" type="button" onClick={() => { setSaved(true); window.setTimeout(() => setSaved(false), 2500) }}>Save preferences</button>
          </div>
        </section>
        <section className="panel settings-panel">
          <div className="settings-heading"><div className="settings-icon"><Database size={18} /></div><div><h2>Player aliases</h2><p>Exact, configurable mappings only. Unknown names remain unresolved.</p></div></div>
          <form className="alias-form" onSubmit={addAlias}>
            <label className="form-field"><span>Alias</span><input name="alias" placeholder="Nickname or abbreviation" required /></label>
            <label className="form-field"><span>Verified canonical name</span><input name="canonicalName" placeholder="Full player name" required /></label>
            <button type="submit" className="button button--primary">Add mapping</button>
          </form>
          {saved && <span role="status" className="save-status"><Check size={15} /> Alias mapping saved for this session</span>}
          <div className="alias-map-list">
            {aliases.map(([alias, canonicalName]) => (
              <div className="alias-map-row" key={alias}><span>{alias}</span><span>→</span><strong>{canonicalName}</strong></div>
            ))}
          </div>
          <p className="alias-note">Unresolved wager names can be reviewed and mapped on Player Analytics. Alias changes update matching wagers in this session.</p>
        </section>
      </div>
    </>
  )
}
