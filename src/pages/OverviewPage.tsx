import { lazy, Suspense } from 'react'
import { useOutletContext } from 'react-router-dom'
import { ArrowDownLeft, ArrowUpRight, CircleDollarSign, Percent, Plus, Ticket } from 'lucide-react'
import { Link } from 'react-router-dom'
import { EmptyState } from '../components/EmptyState'
import { MetricCard } from '../components/MetricCard'
import { PageHeading } from '../components/PageHeading'
import type { DashboardContext } from '../components/DashboardLayout'
import { calculateSeasonSummary, formatPercentage, formatUnits, getCumulativeProfitSeries } from '../utils/analytics'

const PerformanceChart = lazy(() => import('../components/PerformanceChart'))

export function OverviewPage() {
  const { bets } = useOutletContext<DashboardContext>()
  const summary = calculateSeasonSummary(bets)
  const hasBets = bets.length > 0
  const hasSettledBets = summary.settledBets > 0
  const profitSeries = getCumulativeProfitSeries(bets)
  const profitTone = summary.netProfit > 0 ? 'positive' : summary.netProfit < 0 ? 'negative' : 'neutral'

  return (
    <>
      <PageHeading
        title="Your season, at a glance."
        description="A clear view of your NBA betting performance, all in one place."
        action={
          <Link className="button button--primary" to="/add">
            <Plus size={17} /> Add a bet
          </Link>
        }
      />
      <div className="metric-grid">
        <MetricCard
          label="Net profit"
          value={hasSettledBets ? `${formatUnits(summary.netProfit)}u` : '—'}
          detail={hasSettledBets ? `${summary.totalBets} bets tracked · includes lotto` : hasBets ? 'No settled bets yet' : 'Waiting for your first bet'}
          tone={profitTone}
          icon={summary.netProfit >= 0 ? <ArrowUpRight size={17} /> : <ArrowDownLeft size={17} />}
        />
        <MetricCard
          label="Return on investment"
          value={summary.settledBets > 0 ? formatPercentage(summary.roi) : '—'}
          detail={summary.settledBets > 0 ? 'Pushes excluded from ROI stake' : 'Calculated from settled bets'}
          tone={summary.roi >= 0 ? 'positive' : 'negative'}
          icon={<Percent size={17} />}
        />
        <MetricCard
          label="Units wagered"
          value={hasSettledBets ? `${formatUnits(summary.unitsWagered)}u` : '—'}
          detail={hasSettledBets ? `${summary.settledBets} settled · includes pushes` : 'No settled stake yet'}
          icon={<Ticket size={17} />}
        />
        <MetricCard
          label="Official win rate"
          value={summary.official.wins + summary.official.losses > 0 ? formatPercentage(summary.official.winRate) : '—'}
          detail={summary.official.wins + summary.official.losses > 0
            ? `${summary.official.wins}–${summary.official.losses} · lotto excluded`
            : 'Excludes pushes and lotto'}
          icon={<CircleDollarSign size={17} />}
        />
      </div>

      <div className="dashboard-grid">
        <section className="panel performance-panel">
          <div className="panel-heading">
            <div>
              <h2>Performance</h2>
              <p>Your results over time</p>
            </div>
            <span className="period-pill">Max drawdown {formatUnits(summary.maxDrawdown)}u</span>
          </div>
          {hasSettledBets ? (
            <Suspense fallback={<div className="performance-chart" aria-label="Loading performance chart" />}>
              <PerformanceChart data={profitSeries} />
            </Suspense>
          ) : (
            <EmptyState
              title={hasBets ? 'No settled results yet' : 'No performance data yet'}
              description={hasBets
                ? 'Your results will appear here as bets are settled.'
                : 'Once you add or import bets, your season performance will take shape here.'}
            />
          )}
        </section>
        <section className="panel recent-panel">
          <div className="panel-heading">
            <div>
              <h2>Recent bets</h2>
              <p>Your latest activity</p>
            </div>
            <Link to="/history" className="text-link">View all</Link>
          </div>
          {hasBets ? (
            <>
              <div className="recent-list">
              {bets.slice(0, 4).map((bet) => (
                <div className="recent-bet" key={bet.id}>
                  <div className="recent-bet__icon"><Ticket size={16} /></div>
                  <div className="recent-bet__details"><strong>{bet.originalPick}</strong><span>{bet.playerName} · {bet.market}</span></div>
                  <div className="recent-bet__stake">{formatUnits(bet.stakeUnits)}u</div>
                </div>
              ))}
              </div>
              {summary.lotto.totalBets > 0 && (
                <div className="lotto-summary">
                  <span>Lotto performance</span>
                  <strong>{formatUnits(summary.lotto.netProfit)}u</strong>
                  <span>{summary.lotto.wins}–{summary.lotto.losses} · separate from official record</span>
                </div>
              )}
            </>
          ) : (
            <EmptyState
              title="Your bet log is clear"
              description="Your recent bets will show up here once you get started."
            />
          )}
        </section>
      </div>
    </>
  )
}
