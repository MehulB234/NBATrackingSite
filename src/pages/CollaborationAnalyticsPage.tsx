import { lazy, Suspense } from 'react'
import { useOutletContext } from 'react-router-dom'
import { BreakdownTable } from '../components/BreakdownTable'
import { EmptyState } from '../components/EmptyState'
import { PageHeading } from '../components/PageHeading'
import type { DashboardPageContext } from '../components/DashboardLayout'
import { calculateCollaborationAnalytics, formatPercentage, formatUnits } from '../utils/analytics'
import type { PerformanceSummary } from '../utils/analytics'

const ProfitMetricChart = lazy(() => import('../components/ProfitMetricChart').then((module) => ({ default: module.ProfitMetricChart })))

function CollaboratorCard({
  name,
  summary,
  overnight,
  dayOf,
}: {
  name: string
  summary: PerformanceSummary
  overnight: PerformanceSummary
  dayOf: PerformanceSummary
}) {
  const tone = summary.netProfit >= 0 ? 'positive-value' : 'negative-value'
  return (
    <article className="collaborator-card">
      <div className="collaborator-card__header">
        <div className="collaborator-avatar" aria-hidden="true">{name.slice(0, 2).toUpperCase()}</div>
        <div><h3>{name}</h3><span>{summary.totalWagers} shared wager{summary.totalWagers === 1 ? '' : 's'}</span></div>
        <strong className={tone}>{formatUnits(summary.netProfit)}u</strong>
      </div>
      <div className="collaborator-card__metrics">
        <div><span>Record</span><strong>{summary.officialRecord.wins}–{summary.officialRecord.losses}</strong></div>
        <div><span>Win %</span><strong>{formatPercentage(summary.officialRecord.winPercentage)}</strong></div>
        <div><span>ROI</span><strong className={summary.roi >= 0 ? 'positive-value' : 'negative-value'}>{formatPercentage(summary.roi)}</strong></div>
      </div>
      <div className="collaborator-card__timing">
        <div><span>Overnight</span><strong>{overnight.officialRecord.wins}–{overnight.officialRecord.losses}</strong><small>{formatUnits(overnight.netProfit)}u net</small></div>
        <div><span>Day-of</span><strong>{dayOf.officialRecord.wins}–{dayOf.officialRecord.losses}</strong><small>{formatUnits(dayOf.netProfit)}u net</small></div>
      </div>
    </article>
  )
}

export function CollaborationAnalyticsPage() {
  const { bets } = useOutletContext<DashboardPageContext>()
  const collaboration = calculateCollaborationAnalytics(bets)
  const groupRows = [
    { label: 'Solo', summary: collaboration.solo },
    { label: 'Collaborative', summary: collaboration.collaborative },
  ]
  const collaborators = collaboration.individual

  return (
    <>
      <PageHeading eyebrow="Team performance" title="Collaboration analytics" description="Compare shared picks while keeping overlapping collaborator views transparent." />
      {bets.length === 0 ? (
        <section className="panel"><EmptyState title="No collaboration data yet" description="Add collaborator names to actual wagers to see shared performance." /></section>
      ) : (
        <Suspense fallback={<div className="chart-placeholder" />}>
        <div className="analytics-stack">
          <section className="collaborator-section">
            <div className="section-heading"><div><h2>Collaborators</h2><p>Dynamic roster · shared wagers are attributed in full to each listed person here.</p></div><span className="tag tag--blue">{collaborators.length} collaborators</span></div>
            <div className="collaborator-card-grid">
              {collaborators.map(({ collaborator, overall, overnight, dayOf }) => (
                <CollaboratorCard
                  key={collaborator}
                  name={collaborator}
                  summary={overall}
                  overnight={overnight}
                  dayOf={dayOf}
                />
              ))}
            </div>
          </section>

          <section className="panel chart-panel">
            <div className="panel-heading"><div><h2>Solo vs. collaborative</h2><p>Each wager appears once in these mutually exclusive groups.</p></div></div>
            <div className="chart-comparison-grid chart-comparison-grid--two">
              <div><h3>Net profit</h3><ProfitMetricChart data={groupRows.map(({ label, summary }) => ({ label, value: summary.netProfit }))} label="Net profit" horizontal={false} height={230} /></div>
              <div><h3>Official win percentage</h3><ProfitMetricChart data={groupRows.map(({ label, summary }) => ({ label, value: summary.officialRecord.winPercentage }))} label="Win percentage" format="percentage" horizontal={false} height={230} /></div>
            </div>
          </section>

          <BreakdownTable
            title="Collaborator performance ledger"
            description="Sortable detail by individual collaborator. These rows overlap and must not be summed."
            labelHeader="Collaborator"
            rows={collaborators.map(({ collaborator, overall }) => ({ label: collaborator, summary: overall }))}
          />
          <BreakdownTable
            title="Solo and collaborative comparison"
            description="Solo and collaborative wagers partition the season; timing rows below are overlapping views."
            labelHeader="Group"
            rows={[
              ...groupRows,
              { label: 'Overnight collaboration', summary: collaboration.overnightCollaborative },
              { label: 'Day-of collaboration', summary: collaboration.dayOfCollaborative },
            ]}
          />
        </div>
        </Suspense>
      )}
    </>
  )
}
