import { lazy, Suspense } from 'react'
import { Link, useOutletContext } from 'react-router-dom'
import { ArrowDownLeft, ArrowUpRight, CircleDollarSign, Percent, Plus, Ticket } from 'lucide-react'
import { BreakdownTable } from '../components/BreakdownTable'
import { EmptyState } from '../components/EmptyState'
import { MetricCard } from '../components/MetricCard'
import { PageHeading } from '../components/PageHeading'
import type { DashboardContext } from '../components/DashboardLayout'
import {
  calculateComboPropBreakdown,
  calculateDejuicerParlayBreakdown,
  calculateLadderBreakdown,
  calculateLottoBreakdown,
  calculateMonthlySummaries,
  calculateSeasonSummary,
  calculateSingleStatBreakdown,
  formatPercentage,
  formatUnits,
  getCumulativeProfitSeries,
} from '../utils/analytics'

const PerformanceChart = lazy(() => import('../components/PerformanceChart'))

export function OverviewPage() {
  const { bets } = useOutletContext<DashboardContext>()
  const summary = calculateSeasonSummary(bets)
  const monthly = calculateMonthlySummaries(bets)
  const hasBets = bets.length > 0
  const hasSettledBets = summary.settledWagers > 0
  const profitSeries = getCumulativeProfitSeries(bets)
  const profitTone = summary.netProfit > 0 ? 'positive' : summary.netProfit < 0 ? 'negative' : 'neutral'
  const categories = [
    { label: 'Single-stat props', summary: calculateSingleStatBreakdown(bets) },
    { label: 'Combo props', summary: calculateComboPropBreakdown(bets) },
    { label: 'Dejuicer parlays', summary: calculateDejuicerParlayBreakdown(bets) },
    { label: 'Ladders', summary: calculateLadderBreakdown(bets) },
    { label: 'Lottos', summary: calculateLottoBreakdown(bets) },
  ]

  return (
    <>
      <PageHeading
        title="Your season, at a glance."
        description="A clear view of your NBA betting performance, all in one place."
        action={<Link className="button button--primary" to="/add"><Plus size={17} /> Add a bet</Link>}
      />
      <div className="metric-grid">
        <MetricCard
          label="Net profit"
          value={hasSettledBets ? `${formatUnits(summary.netProfit)}u` : '—'}
          detail={hasSettledBets ? `${summary.totalWagers} wagers · all classifications` : hasBets ? 'No settled wagers yet' : 'Waiting for your first wager'}
          tone={profitTone}
          icon={summary.netProfit >= 0 ? <ArrowUpRight size={17} /> : <ArrowDownLeft size={17} />}
        />
        <MetricCard
          label="Return on investment"
          value={hasSettledBets ? formatPercentage(summary.roi) : '—'}
          detail={hasSettledBets ? 'Pushes excluded from ROI stake' : 'Calculated from settled wagers'}
          tone={summary.roi >= 0 ? 'positive' : 'negative'}
          icon={<Percent size={17} />}
        />
        <MetricCard
          label="Units wagered"
          value={hasSettledBets ? `${formatUnits(summary.unitsWagered)}u` : '—'}
          detail={hasSettledBets ? `${summary.settledWagers} settled · includes pushes` : 'No settled stake yet'}
          icon={<Ticket size={17} />}
        />
        <MetricCard
          label="Units returned"
          value={hasSettledBets ? `${formatUnits(summary.unitsReturned)}u` : '—'}
          detail={hasSettledBets ? 'Includes returned push stakes' : 'Calculated from settled wagers'}
          icon={<ArrowUpRight size={17} />}
        />
        <MetricCard
          label="Official win percentage"
          value={summary.officialRecord.wins + summary.officialRecord.losses > 0 ? formatPercentage(summary.winPercentage) : '—'}
          detail={summary.officialRecord.wins + summary.officialRecord.losses > 0
            ? `${summary.officialRecord.wins}–${summary.officialRecord.losses} · ladders and lottos excluded`
            : 'Excludes pushes, pending, ladders, and lottos'}
          icon={<CircleDollarSign size={17} />}
        />
      </div>

      <div className="dashboard-grid">
        <section className="panel performance-panel">
          <div className="panel-heading">
            <div><h2>Cumulative profit</h2><p>Daily settled net profit · all classifications</p></div>
            <span className="period-pill">Max drawdown {formatUnits(summary.maxDrawdown)}u</span>
          </div>
          {hasSettledBets ? (
            <Suspense fallback={<div className="performance-chart" aria-label="Loading performance chart" />}>
              <PerformanceChart data={profitSeries} />
            </Suspense>
          ) : (
            <EmptyState
              title={hasBets ? 'No settled results yet' : 'No performance data yet'}
              description={hasBets ? 'Your results will appear here as wagers settle.' : 'Add or import actual wagers to see season performance.'}
            />
          )}
          {hasBets && (
            <div className="streak-summary">
              <span>Official streaks</span>
              <strong>{summary.officialStreaks.currentWinning} current wins</strong>
              <strong>{summary.officialStreaks.currentLosing} current losses</strong>
              <span>Longest W {summary.officialStreaks.longestWinning} · L {summary.officialStreaks.longestLosing}</span>
            </div>
          )}
        </section>
        <section className="panel recent-panel">
          <div className="panel-heading">
            <div><h2>Recent wagers</h2><p>Your latest activity</p></div>
            <Link to="/history" className="text-link">View all</Link>
          </div>
          {hasBets ? (
            <div className="recent-list">
              {bets.slice(0, 5).map((bet) => (
                <div className="recent-bet" key={bet.id}>
                  <div className="recent-bet__icon"><Ticket size={16} /></div>
                  <div className="recent-bet__details">
                    <strong>{bet.originalPick}</strong>
                    <span>{bet.originalPlayerName ?? 'No single player'} · {bet.market ?? 'Market unknown'} · {bet.classification}</span>
                  </div>
                  <div className="recent-bet__stake">{formatUnits(bet.stakeUnits)}u</div>
                </div>
              ))}
            </div>
          ) : (
            <EmptyState title="Your bet log is clear" description="Your recent wagers will show up here once you get started." />
          )}
        </section>
      </div>

      {hasBets && (
        <div className="overview-lower">
          <BreakdownTable
            title="Monthly performance"
            description="Net performance by wager month. Pending wagers are excluded from financial totals."
            labelHeader="Month"
            rows={monthly.map((row) => ({
              label: new Date(`${row.month}-01T12:00:00`).toLocaleDateString(undefined, { month: 'long', year: 'numeric' }),
              summary: row,
            }))}
          />
          <BreakdownTable
            title="Category performance"
            description="Category rows overlap; each wager is counted only once in the season totals above."
            labelHeader="Category"
            rows={categories.map(({ label, summary }) => ({ label, summary }))}
          />
        </div>
      )}
    </>
  )
}
