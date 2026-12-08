import { lazy, Suspense, useMemo, useState } from 'react'
import { Link, useOutletContext } from 'react-router-dom'
import {
  ArrowDownLeft,
  ArrowUpRight,
  CalendarDays,
  CircleDollarSign,
  Percent,
  Plus,
  Ticket,
  TrendingUp,
} from 'lucide-react'
import { BreakdownTable } from '../components/BreakdownTable'
import { EmptyState } from '../components/EmptyState'
import { MetricCard } from '../components/MetricCard'
import { PageHeading } from '../components/PageHeading'
import type { DashboardPageContext } from '../components/DashboardLayout'
import {
  calculateBetSettlement,
  calculateCollaborationAnalytics,
  calculateDailySummaries,
  calculateHookLossAnalytics,
  calculateLadderBreakdown,
  calculateLottoBreakdown,
  calculateMarketBreakdown,
  calculateMonthlySummaries,
  calculateSeasonSummary,
  calculateTimingAnalytics,
  formatPercentage,
  formatUnits,
  getCumulativeProfitSeries,
} from '../utils/analytics'
import type { Bet } from '../types/bet'

const CumulativeProfitChart = lazy(() => import('../components/ProfitCharts').then((module) => ({ default: module.CumulativeProfitChart })))
const DailyProfitChart = lazy(() => import('../components/ProfitCharts').then((module) => ({ default: module.DailyProfitChart })))
const ProfitMetricChart = lazy(() => import('../components/ProfitMetricChart').then((module) => ({ default: module.ProfitMetricChart })))

type DateRange = 'all' | 'this-month' | 'last-7' | 'last-30' | 'custom'

function localDateString(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}

function formatDate(date: string): string {
  return new Date(`${date}T12:00:00`).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })
}

function resultProfit(bet: Bet): number | null {
  return calculateBetSettlement(bet)?.netProfitUnits ?? null
}

function QuickStat({
  label,
  value,
  detail,
  tone = 'neutral',
}: {
  label: string
  value: string
  detail: string
  tone?: 'positive' | 'negative' | 'neutral'
}) {
  return (
    <div className="quick-stat">
      <span>{label}</span>
      <strong className={tone === 'neutral' ? undefined : `${tone}-value`}>{value}</strong>
      <small>{detail}</small>
    </div>
  )
}

export function OverviewPage() {
  const { bets, isAdmin } = useOutletContext<DashboardPageContext>()
  const [range, setRange] = useState<DateRange>('all')
  const [customFrom, setCustomFrom] = useState('')
  const [customTo, setCustomTo] = useState('')
  const [today] = useState(() => localDateString(new Date()))

  const filteredBets = useMemo(() => {
    let from = ''
    let to = ''
    if (range === 'this-month') {
      from = `${today.slice(0, 7)}-01`
      to = today
    } else if (range === 'last-7' || range === 'last-30') {
      const start = new Date(`${today}T12:00:00`)
      start.setDate(start.getDate() - (range === 'last-7' ? 6 : 29))
      from = localDateString(start)
      to = today
    } else if (range === 'custom') {
      from = customFrom
      to = customTo
    }
    return bets.filter((bet) => (!from || bet.date >= from) && (!to || bet.date <= to))
  }, [bets, customFrom, customTo, range, today])

  const summary = calculateSeasonSummary(filteredBets)
  const daily = calculateDailySummaries(filteredBets)
  const monthly = calculateMonthlySummaries(filteredBets)
  const timing = calculateTimingAnalytics(filteredBets)
  const collaboration = calculateCollaborationAnalytics(filteredBets)
  const ladder = calculateLadderBreakdown(filteredBets)
  const lotto = calculateLottoBreakdown(filteredBets)
  const hooks = calculateHookLossAnalytics(filteredBets)
  const marketRows = calculateMarketBreakdown(filteredBets).filter((row) => row.market && row.totalWagers > 0)
  const recent = filteredBets
    .toSorted((left, right) => right.date.localeCompare(left.date))
    .slice(0, 6)
  const hasSettled = summary.settledWagers > 0
  const categories = [
    { label: 'Ladders', summary: ladder, record: ladder.ladderRecord },
    { label: 'Lottos', summary: lotto, record: lotto.lottoRecord },
  ]

  return (
    <>
      <PageHeading
        eyebrow="2026–27 season · Executive overview"
        title="Your season at a glance"
        description="A clear read on your returns, trends, and latest wagers."
        action={isAdmin ? <Link className="button button--primary" to="/add"><Plus size={17} /> Add wager</Link> : undefined}
      />

      <section className="date-filter-bar" aria-label="Overview date range">
        <div className="date-filter-title"><CalendarDays size={17} /><div><strong>Performance window</strong><span>Filter all overview metrics and charts</span></div></div>
        <div className="date-filter-controls">
          <label className="visually-hidden" htmlFor="overview-range">Date range</label>
          <select id="overview-range" value={range} onChange={(event) => setRange(event.target.value as DateRange)}>
            <option value="all">All time</option>
            <option value="this-month">Current month</option>
            <option value="last-7">Last 7 days</option>
            <option value="last-30">Last 30 days</option>
            <option value="custom">Custom range</option>
          </select>
          {range === 'custom' && (
            <div className="date-range-inputs">
              <label><span>From</span><input type="date" value={customFrom} onChange={(event) => setCustomFrom(event.target.value)} /></label>
              <label><span>To</span><input type="date" value={customTo} onChange={(event) => setCustomTo(event.target.value)} /></label>
            </div>
          )}
        </div>
      </section>

      <div className="metric-grid metric-grid--six">
        <MetricCard
          label="Net profit"
          value={hasSettled ? `${summary.netProfit >= 0 ? '+' : ''}${formatUnits(summary.netProfit)}u` : '—'}
          detail={`${summary.totalWagers} wagers · all classifications`}
          tone={summary.netProfit > 0 ? 'positive' : summary.netProfit < 0 ? 'negative' : 'neutral'}
          icon={summary.netProfit >= 0 ? <ArrowUpRight size={18} /> : <ArrowDownLeft size={18} />}
        />
        <MetricCard label="ROI" value={hasSettled ? formatPercentage(summary.roi) : '—'} detail="Pushes excluded from stake" tone={summary.roi > 0 ? 'positive' : summary.roi < 0 ? 'negative' : 'neutral'} icon={<Percent size={18} />} />
        <MetricCard label="Official record" value={`${summary.officialRecord.wins}–${summary.officialRecord.losses}`} detail="Ladders and lottos excluded" icon={<TrendingUp size={18} />} />
        <MetricCard label="Official win rate" value={summary.officialRecord.wins + summary.officialRecord.losses ? formatPercentage(summary.winPercentage) : '—'} detail="Settled official wagers" icon={<CircleDollarSign size={18} />} />
        <MetricCard label="Units wagered" value={`${formatUnits(summary.unitsWagered)}u`} detail="Settled wagers · includes pushes" icon={<Ticket size={18} />} />
        <MetricCard label="Units returned" value={`${formatUnits(summary.unitsReturned)}u`} detail="Includes returned push stakes" icon={<ArrowUpRight size={18} />} />
      </div>

      {filteredBets.length === 0 ? (
        <section className="panel"><EmptyState title="No wagers in this date range" description="Choose another range to see performance." /></section>
      ) : (
        <>
          <div className="dashboard-grid dashboard-grid--balanced">
            <section className="panel chart-panel">
              <div className="panel-heading">
                <div><h2>Cumulative profit</h2><p>Settled net profit over time · all classifications</p></div>
                <span className="chart-kicker">Max drawdown {formatUnits(summary.maxDrawdown)}u</span>
              </div>
              <Suspense fallback={<div className="chart-placeholder" />}>
                <CumulativeProfitChart data={getCumulativeProfitSeries(filteredBets)} />
              </Suspense>
            </section>
            <section className="panel chart-panel">
              <div className="panel-heading">
                <div><h2>Daily profit &amp; loss</h2><p>Settled results by wager date</p></div>
              </div>
              <Suspense fallback={<div className="chart-placeholder" />}>
                <DailyProfitChart data={daily.map(({ date, netProfit }) => ({ date, profit: netProfit }))} />
              </Suspense>
            </section>
          </div>

          <div className="dashboard-grid dashboard-grid--balanced dashboard-grid--spaced">
            <section className="panel chart-panel">
              <div className="panel-heading"><div><h2>Monthly performance</h2><p>Net profit by month · all classifications</p></div></div>
              <Suspense fallback={<div className="chart-placeholder" />}>
                <ProfitMetricChart
                  data={monthly.map((month) => ({
                    label: new Date(`${month.month}-01T12:00:00`).toLocaleDateString(undefined, { month: 'short', year: '2-digit' }),
                    value: month.netProfit,
                  }))}
                  label="Monthly profit"
                  horizontal={false}
                  height={250}
                />
              </Suspense>
              <BreakdownTable
                title="Monthly detail"
                description="Official record, ROI, and net settled profit."
                labelHeader="Month"
                rows={monthly.map((month) => ({
                  label: new Date(`${month.month}-01T12:00:00`).toLocaleDateString(undefined, { month: 'long', year: 'numeric' }),
                  summary: month,
                }))}
              />
            </section>
            <section className="panel chart-panel">
              <div className="panel-heading"><div><h2>Profit by market</h2><p>Horizontal comparison · statistical markets and parlays</p></div></div>
              <Suspense fallback={<div className="chart-placeholder" />}>
                <ProfitMetricChart data={marketRows.map((row) => ({ label: row.market ?? 'Unknown', value: row.netProfit }))} label="Market profit" height={310} showValues />
              </Suspense>
            </section>
          </div>

          <div className="section-heading section-heading--spaced">
            <div><h2>Performance breakdown</h2><p>Additional views of the same wagers; categories are not additive.</p></div>
          </div>
          <div className="dashboard-grid dashboard-grid--three">
            <section className="panel compact-panel">
              <div className="panel-heading"><div><h2>Overnight</h2><p>Explicitly tagged night-before wagers</p></div><span className="tag tag--blue">Timing</span></div>
              <QuickStat label="Official record" value={`${timing.overnight.officialRecord.wins}–${timing.overnight.officialRecord.losses}`} detail={`${formatPercentage(timing.overnight.officialRecord.winPercentage)} win rate`} />
              <QuickStat label="Profit · ROI" value={`${formatUnits(timing.overnight.netProfit)}u · ${formatPercentage(timing.overnight.roi)}`} detail={`${timing.overnight.totalWagers} wagers · ${formatUnits(timing.overnight.unitsWagered)}u staked`} tone={timing.overnight.netProfit >= 0 ? 'positive' : 'negative'} />
            </section>
            <section className="panel compact-panel">
              <div className="panel-heading"><div><h2>Day-of</h2><p>All wagers not tagged overnight</p></div><span className="tag tag--violet">Timing</span></div>
              <QuickStat label="Official record" value={`${timing.dayOf.officialRecord.wins}–${timing.dayOf.officialRecord.losses}`} detail={`${formatPercentage(timing.dayOf.officialRecord.winPercentage)} win rate`} />
              <QuickStat label="Profit · ROI" value={`${formatUnits(timing.dayOf.netProfit)}u · ${formatPercentage(timing.dayOf.roi)}`} detail={`${timing.dayOf.totalWagers} wagers · ${formatUnits(timing.dayOf.unitsWagered)}u staked`} tone={timing.dayOf.netProfit >= 0 ? 'positive' : 'negative'} />
            </section>
            <section className="panel compact-panel">
              <div className="panel-heading"><div><h2>Collaboration</h2><p>Individual views can overlap</p></div><span className="tag tag--cyan">Shared</span></div>
              <QuickStat label="Solo wagers" value={String(collaboration.solo.totalWagers)} detail={`${formatUnits(collaboration.solo.netProfit)}u net`} tone={collaboration.solo.netProfit >= 0 ? 'positive' : 'negative'} />
              <QuickStat label="Collaborative wagers" value={String(collaboration.collaborative.totalWagers)} detail={`${formatUnits(collaboration.collaborative.netProfit)}u net`} tone={collaboration.collaborative.netProfit >= 0 ? 'positive' : 'negative'} />
            </section>
          </div>

          <div className="dashboard-grid dashboard-grid--three dashboard-grid--spaced">
            {categories.map(({ label, summary: category, record }) => (
              <section className="panel compact-panel" key={label}>
                <div className="panel-heading"><div><h2>{label}</h2><p>Separate classification performance</p></div></div>
                <QuickStat label="Record" value={`${record.wins}–${record.losses}`} detail={`${category.totalWagers} wagers · ${formatPercentage(record.winPercentage)} win rate`} />
                <QuickStat label="Net · ROI" value={`${formatUnits(category.netProfit)}u · ${formatPercentage(category.roi)}`} detail={`${formatUnits(category.unitsWagered)}u wagered`} tone={category.netProfit >= 0 ? 'positive' : 'negative'} />
              </section>
            ))}
            <section className="panel compact-panel">
              <div className="panel-heading"><div><h2>Hook losses</h2><p>Counted as normal full-stake losses</p></div><span className="tag tag--red">Tracking</span></div>
              <QuickStat label="Hook losses" value={String(hooks.totalHookLosses)} detail={`${formatUnits(hooks.unitsLost)}u lost on hooks`} tone="negative" />
              <QuickStat label="Settled wager frequency" value={formatPercentage(hooks.hookLossFrequency)} detail={`${hooks.settledWagers} settled wagers`} />
            </section>
          </div>

          <section className="panel recent-panel recent-panel--wide">
            <div className="panel-heading">
              <div><h2>Recent wagers</h2><p>Latest activity by wager date</p></div>
              <Link to="/history" className="text-link">View ledger <ArrowUpRight size={14} /></Link>
            </div>
            <div className="recent-wager-list">
              {recent.map((bet) => {
                const profit = resultProfit(bet)
                return (
                  <article className="recent-wager" key={bet.id}>
                    <div className="recent-wager__date">{formatDate(bet.date)}</div>
                    <div className="recent-wager__pick">
                      <strong>{bet.originalPlayerName ?? bet.market ?? 'Multi-selection'}</strong>
                      <span>{bet.originalPick}</span>
                    </div>
                    <div className="recent-wager__odds"><span>Odds</span><strong>{bet.oddsAmerican > 0 ? `+${bet.oddsAmerican}` : bet.oddsAmerican}</strong></div>
                    <div className="recent-wager__stake"><span>Stake</span><strong>{formatUnits(bet.stakeUnits)}u</strong></div>
                    <span className={`result-pill result-pill--${bet.result}`}>{bet.result}</span>
                    <strong className={`recent-wager__profit ${profit === null ? '' : profit >= 0 ? 'positive-value' : 'negative-value'}`}>
                      {profit === null ? '—' : `${profit > 0 ? '+' : ''}${formatUnits(profit)}u`}
                    </strong>
                  </article>
                )
              })}
            </div>
          </section>
        </>
      )}
    </>
  )
}
