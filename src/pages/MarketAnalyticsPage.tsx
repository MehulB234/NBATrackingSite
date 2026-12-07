import { useOutletContext } from 'react-router-dom'
import { EmptyState } from '../components/EmptyState'
import { PageHeading } from '../components/PageHeading'
import type { DashboardContext } from '../components/DashboardLayout'

export function MarketAnalyticsPage() {
  const { bets } = useOutletContext<DashboardContext>()
  return (
    <>
      <PageHeading title="Market analytics" description="See where your picks perform best across the board." />
      <section className="panel data-panel">
        <div className="panel-heading"><div><h2>Performance by market</h2><p>Results grouped by the markets you play</p></div><span className="period-pill">All markets</span></div>
        <EmptyState
          title={bets.length ? 'Market insights are on the way' : 'No market data yet'}
          description={bets.length ? 'Market comparisons will appear as your bets are settled.' : 'Add or import bets to see performance broken down by market.'}
        />
      </section>
    </>
  )
}
