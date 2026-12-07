import { useOutletContext } from 'react-router-dom'
import { EmptyState } from '../components/EmptyState'
import { PageHeading } from '../components/PageHeading'
import type { DashboardContext } from '../components/DashboardLayout'

export function CalendarPage() {
  const { bets } = useOutletContext<DashboardContext>()
  return (
    <>
      <PageHeading title="Calendar" description="Follow your betting activity across the NBA season." />
      <section className="panel data-panel">
        <div className="panel-heading"><div><h2>Season calendar</h2><p>Betting activity by date</p></div><span className="period-pill">2026–27 Season</span></div>
        <EmptyState
          title={bets.length ? 'Your calendar is taking shape' : 'No activity to show'}
          description={bets.length ? 'Your bet activity will appear here by game date.' : 'Once you add or import bets, your activity will appear on the calendar.'}
        />
      </section>
    </>
  )
}
