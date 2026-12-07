import { useOutletContext } from 'react-router-dom'
import { BreakdownTable } from '../components/BreakdownTable'
import { EmptyState } from '../components/EmptyState'
import { PageHeading } from '../components/PageHeading'
import type { DashboardContext } from '../components/DashboardLayout'
import { calculateCollaborationAnalytics } from '../utils/analytics'

export function CollaborationAnalyticsPage() {
  const { bets } = useOutletContext<DashboardContext>()
  const collaboration = calculateCollaborationAnalytics(bets)
  const collectiveRows = [
    { label: 'Solo', summary: collaboration.solo },
    { label: 'Collaborative', summary: collaboration.collaborative },
    { label: 'Overnight collaboration', summary: collaboration.overnightCollaborative },
    { label: 'Day-of collaboration', summary: collaboration.dayOfCollaborative },
  ]

  return (
    <>
      <PageHeading title="Collaboration Analytics" description="Review shared wagers without double-counting them in season totals." />
      {bets.length === 0 ? (
        <section className="panel data-panel">
          <EmptyState title="No collaboration data yet" description="Add collaborator names to actual wagers to see individual and shared performance." />
        </section>
      ) : (
        <div className="analytics-stack">
          <BreakdownTable
            title="Solo vs. collaborative"
            description="A wager with multiple collaborators appears once in this collective comparison."
            labelHeader="Group"
            rows={collectiveRows}
          />
          <BreakdownTable
            title="Individual collaborator performance"
            description="A shared wager is attributed in full to each named collaborator here; these overlapping rows are not additive."
            labelHeader="Collaborator"
            rows={collaboration.individual.map(({ collaborator, overall }) => ({
              label: collaborator,
              summary: overall,
            }))}
          />
          <BreakdownTable
            title="Timing by collaborator"
            description="Overnight and day-of rows are independent views of each collaborator's wagers."
            labelHeader="Collaborator · timing"
            rows={collaboration.individual.flatMap(({ collaborator, overnight, dayOf }) => [
              { label: `${collaborator} · overnight`, summary: overnight },
              { label: `${collaborator} · day-of`, summary: dayOf },
            ])}
          />
        </div>
      )}
    </>
  )
}
