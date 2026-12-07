import { useState, type FormEvent } from 'react'
import { useOutletContext } from 'react-router-dom'
import { BreakdownTable } from '../components/BreakdownTable'
import { EmptyState } from '../components/EmptyState'
import { PageHeading } from '../components/PageHeading'
import type { DashboardContext } from '../components/DashboardLayout'
import { calculatePlayerBreakdown, getUnresolvedPlayerAliases } from '../utils/analytics'

export function PlayerAnalyticsPage() {
  const { bets, playerAliases, onAddPlayerAlias } = useOutletContext<DashboardContext>()
  const [canonicalNames, setCanonicalNames] = useState<Record<string, string>>({})
  const players = calculatePlayerBreakdown(bets, playerAliases)
  const unresolved = getUnresolvedPlayerAliases(bets, playerAliases)

  function resolveAlias(event: FormEvent<HTMLFormElement>, alias: string) {
    event.preventDefault()
    const canonicalName = canonicalNames[alias]?.trim()
    if (!canonicalName) return
    onAddPlayerAlias(alias, canonicalName)
    setCanonicalNames((current) => ({ ...current, [alias]: '' }))
  }

  return (
    <>
      <PageHeading title="Player Analytics" description="Explore how your player picks perform throughout the season." />
      {bets.length === 0 ? (
        <section className="panel data-panel"><EmptyState title="No player data yet" description="Add actual player wagers to begin building player-level analytics." /></section>
      ) : (
        <div className="analytics-stack">
          <BreakdownTable
            title="Player performance"
            description="Only resolved single-player wagers are attributed; parlay outcomes are not assigned to a player."
            labelHeader="Canonical player"
            rows={players.map((row) => ({ label: row.canonicalPlayerName, summary: row }))}
          />
          {unresolved.length > 0 && (
            <section className="panel data-panel">
              <div className="panel-heading">
                <div><h2>Unresolved player names</h2><p>No identity is guessed. Map each name when you can verify it.</p></div>
              </div>
              <div className="alias-review-list">
                {unresolved.map(({ originalName, wagerCount }) => (
                  <form className="alias-review-row" key={originalName} onSubmit={(event) => resolveAlias(event, originalName)}>
                    <div><strong>{originalName}</strong><span>{wagerCount} wager{wagerCount === 1 ? '' : 's'} awaiting review</span></div>
                    <input
                      aria-label={`Canonical name for ${originalName}`}
                      value={canonicalNames[originalName] ?? ''}
                      onChange={(event) => setCanonicalNames((current) => ({ ...current, [originalName]: event.target.value }))}
                      placeholder="Verified canonical name"
                      required
                    />
                    <button className="button button--secondary" type="submit">Resolve</button>
                  </form>
                ))}
              </div>
            </section>
          )}
        </div>
      )}
    </>
  )
}
