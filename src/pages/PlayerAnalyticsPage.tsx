import { useOutletContext } from 'react-router-dom'
import { EmptyState } from '../components/EmptyState'
import { PageHeading } from '../components/PageHeading'
import type { DashboardContext } from '../components/DashboardLayout'

export function PlayerAnalyticsPage() {
  const { bets } = useOutletContext<DashboardContext>()
  return (
    <>
      <PageHeading title="Player analytics" description="Explore how your player picks perform throughout the season." />
      <section className="panel data-panel">
        <div className="panel-heading"><div><h2>Player performance</h2><p>Your tracked picks by player</p></div><span className="period-pill">All players</span></div>
        <EmptyState
          title={bets.length ? 'Player insights are on the way' : 'No player data yet'}
          description={bets.length ? 'Player performance will appear as your bets are settled.' : 'Add or import bets to start building player-level insights.'}
        />
      </section>
    </>
  )
}
