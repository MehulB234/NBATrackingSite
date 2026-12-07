import { lazy, Suspense } from 'react'
import { useOutletContext } from 'react-router-dom'
import { ArrowDownLeft, ArrowUpRight, CircleDollarSign, Percent, Plus, Ticket } from 'lucide-react'
import { Link } from 'react-router-dom'
import { EmptyState } from '../components/EmptyState'
import { MetricCard } from '../components/MetricCard'
import { PageHeading } from '../components/PageHeading'
import type { DashboardContext } from '../components/DashboardLayout'
import { calculateBetSummary, getCumulativeProfitSeries } from '../utils/analytics'

const PerformanceChart = lazy(() => import('../components/PerformanceChart'))
const currency = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' })

export function OverviewPage() {
  const { bets } = useOutletContext<DashboardContext>()
  const summary = calculateBetSummary(bets)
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
          value={hasSettledBets ? currency.format(summary.netProfit) : '—'}
          detail={hasSettledBets ? 'From settled bets' : hasBets ? 'No settled bets yet' : 'Waiting for your first bet'}
          tone={profitTone}
          icon={summary.netProfit >= 0 ? <ArrowUpRight size={17} /> : <ArrowDownLeft size={17} />}
        />
        <MetricCard
          label="Return on investment"
          value={summary.settledBets > 0 ? `${summary.roi.toFixed(1)}%` : '—'}
          detail={summary.settledBets > 0 ? 'Based on settled stake' : 'Calculated from settled bets'}
          tone={summary.roi >= 0 ? 'positive' : 'negative'}
          icon={<Percent size={17} />}
        />
        <MetricCard
          label="Bets tracked"
          value={hasBets ? summary.totalBets.toLocaleString() : '—'}
          detail={hasBets ? `${summary.settledBets} settled` : 'No bets tracked yet'}
          icon={<Ticket size={17} />}
        />
        <MetricCard
          label="Win rate"
          value={summary.settledBets > 0 ? `${summary.winRate.toFixed(1)}%` : '—'}
          detail={summary.settledBets > 0 ? `${summary.wins} wins · ${summary.losses} losses` : 'Excludes pushes'}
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
            <span className="period-pill">This season</span>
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
            <div className="recent-list">
              {bets.slice(0, 4).map((bet) => (
                <div className="recent-bet" key={bet.id}>
                  <div className="recent-bet__icon"><Ticket size={16} /></div>
                  <div className="recent-bet__details"><strong>{bet.selection}</strong><span>{bet.game} · {bet.market}</span></div>
                  <div className="recent-bet__stake">${bet.stake.toFixed(2)}</div>
                </div>
              ))}
            </div>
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
