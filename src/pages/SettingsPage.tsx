import { useState } from 'react'
import { Check, Database, Moon, ShieldCheck } from 'lucide-react'
import { PageHeading } from '../components/PageHeading'

export function SettingsPage() {
  const [compact, setCompact] = useState(false)
  const [saved, setSaved] = useState(false)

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
      </div>
    </>
  )
}
