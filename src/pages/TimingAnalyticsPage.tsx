import { lazy, Suspense, useMemo } from 'react'
import { useOutletContext } from 'react-router-dom'
import { BreakdownTable } from '../components/BreakdownTable'
import { EmptyState } from '../components/EmptyState'
import { PageHeading } from '../components/PageHeading'
import type { DashboardPageContext } from '../components/DashboardLayout'
import { calculateDailySummaries, calculateTimingAnalytics, formatPercentage, formatUnits } from '../utils/analytics'

const ProfitMetricChart = lazy(() => import('../components/ProfitMetricChart').then((module) => ({ default: module.ProfitMetricChart })))
const TimingCumulativeChart = lazy(() => import('../components/ProfitCharts').then((module) => ({ default: module.TimingCumulativeChart })))

function TimingCard({
  title,
  description,
  summary,
  accent,
}: {
  title: string
  description: string
  summary: ReturnType<typeof calculateTimingAnalytics>['overnight']
  accent: 'blue' | 'violet'
}) {
  return (
    <article className={`timing-card timing-card--${accent}`}>
      <div className="timing-card__header"><div><span className="timing-card__dot" /><div><h2>{title}</h2><p>{description}</p></div></div><strong>{summary.totalWagers} bets</strong></div>
      <div className="timing-card__record">
        <strong>{summary.officialRecord.wins}–{summary.officialRecord.losses}</strong>
        <span>official record</span>
        <b>{formatPercentage(summary.officialRecord.winPercentage)}<small> win rate</small></b>
      </div>
      <div className="timing-card__metrics">
        <div><span>Units wagered</span><strong>{formatUnits(summary.unitsWagered)}u</strong></div>
        <div><span>Net profit</span><strong className={summary.netProfit >= 0 ? 'positive-value' : 'negative-value'}>{formatUnits(summary.netProfit)}u</strong></div>
        <div><span>ROI</span><strong className={summary.roi >= 0 ? 'positive-value' : 'negative-value'}>{formatPercentage(summary.roi)}</strong></div>
      </div>
    </article>
  )
}

export function TimingAnalyticsPage() {
  const { bets } = useOutletContext<DashboardPageContext>()
  const timing = calculateTimingAnalytics(bets)
  const rows = [
    { label: 'Overnight', summary: timing.overnight },
    { label: 'Day-of', summary: timing.dayOf },
  ]
  const cumulative = useMemo(() => {
    const overnightByDate = new Map(calculateDailySummaries(bets.filter((bet) => bet.overnight)).map((row) => [row.date, row.netProfit]))
    const dayOfByDate = new Map(calculateDailySummaries(bets.filter((bet) => !bet.overnight)).map((row) => [row.date, row.netProfit]))
    const dates = [...new Set([...overnightByDate.keys(), ...dayOfByDate.keys()])].sort()
    return dates.map((date, index) => {
      const elapsedDates = dates.slice(0, index + 1)
      const overnight = elapsedDates.reduce((sum, day) => sum + (overnightByDate.get(day) ?? 0), 0)
      const dayOf = elapsedDates.reduce((sum, day) => sum + (dayOfByDate.get(day) ?? 0), 0)
      return { date, dailyProfit: overnight + dayOf, profit: overnight + dayOf, overnight, dayOf }
    })
  }, [bets])

  return (
    <>
      <PageHeading eyebrow="Timing · Performance" title="Overnight vs. day-of" description="Compare explicitly tagged night-before wagers against all day-of wagers." />
      {bets.length === 0 ? (
        <section className="panel"><EmptyState title="No timing data yet" description="Overnight is opt-in; all untagged wagers count as day-of." /></section>
      ) : (
        <Suspense fallback={<div className="chart-placeholder" />}>
        <div className="analytics-stack">
          <div className="timing-card-grid">
            <TimingCard title="Overnight performance" description="Wagers placed the night before" summary={timing.overnight} accent="blue" />
            <TimingCard title="Day-of performance" description="Wagers placed on game day" summary={timing.dayOf} accent="violet" />
          </div>

          <section className="chart-comparison-grid">
            <div className="panel chart-panel"><div className="panel-heading"><div><h2>Net profit</h2><p>All classifications · units</p></div></div>
              <ProfitMetricChart data={rows.map(({ label, summary }) => ({ label, value: summary.netProfit }))} label="Net profit" horizontal={false} height={250} />
            </div>
            <div className="panel chart-panel"><div className="panel-heading"><div><h2>Return on investment</h2><p>Push stakes excluded · percent</p></div></div>
              <ProfitMetricChart data={rows.map(({ label, summary }) => ({ label, value: summary.roi }))} label="ROI" format="percentage" horizontal={false} height={250} />
            </div>
            <div className="panel chart-panel"><div className="panel-heading"><div><h2>Official win percentage</h2><p>Official record only · percent</p></div></div>
              <ProfitMetricChart data={rows.map(({ label, summary }) => ({ label, value: summary.officialRecord.winPercentage }))} label="Win percentage" format="percentage" horizontal={false} height={250} />
            </div>
          </section>

          <section className="panel chart-panel">
            <div className="panel-heading"><div><h2>Cumulative profit by timing</h2><p>Separate cumulative curves · settled wagers</p></div></div>
            <TimingCumulativeChart data={cumulative} />
          </section>

          <BreakdownTable
            title="Timing ledger"
            description="Records and win rates use official wagers; financial totals include ladders and lottos."
            labelHeader="Timing"
            rows={rows}
          />
        </div>
        </Suspense>
      )}
    </>
  )
}
