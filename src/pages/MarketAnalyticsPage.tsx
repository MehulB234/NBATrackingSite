import { useOutletContext } from 'react-router-dom'
import { EmptyState } from '../components/EmptyState'
import { BreakdownTable } from '../components/BreakdownTable'
import { PageHeading } from '../components/PageHeading'
import type { DashboardContext } from '../components/DashboardLayout'
import {
  calculateCombinationBreakdown,
  calculateDirectionBreakdown,
  calculateLottoBreakdown,
  calculateMarketBreakdown,
  formatPercentage,
  formatUnits,
} from '../utils/analytics'

export function MarketAnalyticsPage() {
  const { bets } = useOutletContext<DashboardContext>()
  const markets = calculateMarketBreakdown(bets)
  const directions = calculateDirectionBreakdown(bets)
  const combinations = calculateCombinationBreakdown(bets)
  const lotto = calculateLottoBreakdown(bets)

  return (
    <>
      <PageHeading title="Market analytics" description="See where your picks perform best across the board." />
      {bets.length === 0 ? <section className="panel data-panel"><EmptyState title="No market data yet" description="Add or import bets to see your market and direction breakdowns." /></section> : (
        <div className="analytics-stack">
          <BreakdownTable
            title="Performance by market"
            description="Overall profit includes official and lotto bets; official and lotto records stay separate."
            labelHeader="Market"
            rows={markets.map((row) => ({ label: row.market, summary: row }))}
          />
          <BreakdownTable
            title="Over / under performance"
            description="Not-applicable selections are excluded from directional comparisons."
            labelHeader="Direction"
            rows={directions.map((row) => ({ label: row.direction, summary: row }))}
          />
          <BreakdownTable
            title="Combination bets"
            description="Combined-stat markets: PR, PA, RA, PRA, and COMBO."
            labelHeader="Market"
            rows={combinations.markets.map((row) => ({ label: row.market, summary: row }))}
          />
          <section className="panel lotto-performance">
            <div className="panel-heading"><div><h2>Lotto performance</h2><p>Tracked separately from the official record</p></div></div>
            <div className="lotto-performance__metrics">
              <div><span>Bets</span><strong>{lotto.totalBets}</strong></div>
              <div><span>Record</span><strong>{lotto.wins}–{lotto.losses}</strong></div>
              <div><span>Units wagered</span><strong>{formatUnits(lotto.unitsWagered)}u</strong></div>
              <div><span>Net profit</span><strong>{formatUnits(lotto.netProfit)}u</strong></div>
              <div><span>ROI</span><strong>{lotto.roiUnitsWagered > 0 ? formatPercentage(lotto.roi) : '—'}</strong></div>
            </div>
          </section>
        </div>
      )}
    </>
  )
}
