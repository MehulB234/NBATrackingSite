import { lazy, Suspense } from 'react'
import { useOutletContext } from 'react-router-dom'
import { BreakdownTable } from '../components/BreakdownTable'
import { EmptyState } from '../components/EmptyState'
import { PageHeading } from '../components/PageHeading'
import type { DashboardContext } from '../components/DashboardLayout'
import { calculateTimingAnalytics } from '../utils/analytics'

const TimingComparisonChart = lazy(() => import('../components/TimingComparisonChart'))

export function TimingAnalyticsPage() {
  const { bets } = useOutletContext<DashboardContext>()
  const timing = calculateTimingAnalytics(bets)
  const rows = [
    { label: 'Overnight', summary: timing.overnight },
    { label: 'Day-of', summary: timing.dayOf },
  ]

  return (
    <>
      <PageHeading title="Timing Analytics" description="Compare wagers explicitly tagged overnight with day-of wagers." />
      {bets.length === 0 ? (
        <section className="panel data-panel">
          <EmptyState title="No timing data yet" description="Overnight is opt-in; all untagged wagers count as day-of." />
        </section>
      ) : (
        <div className="analytics-stack">
          <section className="panel data-panel">
            <div className="panel-heading">
              <div><h2>Overnight vs. day-of</h2><p>Profit and units wagered include official, ladder, and lotto bets.</p></div>
            </div>
            <Suspense fallback={<div className="timing-chart" aria-label="Loading timing comparison chart" />}>
              <TimingComparisonChart data={rows.map(({ label, summary }) => ({
                label,
                netProfit: summary.netProfit,
                unitsWagered: summary.unitsWagered,
              }))} />
            </Suspense>
          </section>
          <BreakdownTable
            title="Timing performance"
            description="Records and win percentage use official wagers only. Financial totals include all classifications."
            labelHeader="Timing"
            rows={rows}
          />
        </div>
      )}
    </>
  )
}
