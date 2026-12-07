import { useOutletContext } from 'react-router-dom'
import { EmptyState } from '../components/EmptyState'
import { BreakdownTable } from '../components/BreakdownTable'
import { PageHeading } from '../components/PageHeading'
import type { DashboardContext } from '../components/DashboardLayout'
import { calculateDailySummaries, calculateMonthlySummaries } from '../utils/analytics'

export function CalendarPage() {
  const { bets } = useOutletContext<DashboardContext>()
  const daily = calculateDailySummaries(bets)
  const monthly = calculateMonthlySummaries(bets)

  return (
    <>
      <PageHeading title="Calendar" description="Follow your betting activity across the NBA season." />
      {bets.length === 0 ? (
        <section className="panel data-panel">
          <div className="panel-heading"><div><h2>Season activity</h2><p>Betting activity by date</p></div><span className="period-pill">2026–27 Season</span></div>
          <EmptyState title="No activity to show" description="Once you add or import bets, your daily and monthly summaries will appear here." />
        </section>
      ) : (
        <div className="analytics-stack">
          <BreakdownTable
            title="Daily summary"
            description="Settled daily profit includes lotto bets; records remain split by classification."
            labelHeader="Date"
            rows={daily.map((row) => ({
              label: new Date(`${row.date}T12:00:00`).toLocaleDateString(),
              summary: row,
            }))}
          />
          <BreakdownTable
            title="Monthly summary"
            description="A month-by-month view of your actual recorded wagers."
            labelHeader="Month"
            rows={monthly.map((row) => ({
              label: new Date(`${row.month}-01T12:00:00`).toLocaleDateString(undefined, { month: 'long', year: 'numeric' }),
              summary: row,
            }))}
          />
        </div>
      )}
    </>
  )
}
