import { useOutletContext } from 'react-router-dom'
import { EmptyState } from '../components/EmptyState'
import { BreakdownTable } from '../components/BreakdownTable'
import { PageHeading } from '../components/PageHeading'
import type { DashboardContext } from '../components/DashboardLayout'
import {
  calculateComboPropBreakdown,
  calculateDejuicerParlayBreakdown,
  calculateDirectionBreakdown,
  calculateHookLossAnalytics,
  calculateLadderBreakdown,
  calculateLottoBreakdown,
  calculateMarketBreakdown,
  calculateMarketDirectionBreakdown,
  calculateSingleStatBreakdown,
  formatPercentage,
  formatUnits,
} from '../utils/analytics'

export function MarketAnalyticsPage() {
  const { bets } = useOutletContext<DashboardContext>()
  const markets = calculateMarketBreakdown(bets)
  const directions = calculateDirectionBreakdown(bets)
  const marketDirections = calculateMarketDirectionBreakdown(bets)
  const hookLosses = calculateHookLossAnalytics(bets)
  const categories = [
    { label: 'Single-stat props', summary: calculateSingleStatBreakdown(bets) },
    { label: 'Combo props', summary: calculateComboPropBreakdown(bets) },
    { label: 'Dejuicer parlays', summary: calculateDejuicerParlayBreakdown(bets) },
    { label: 'Ladders', summary: calculateLadderBreakdown(bets) },
    { label: 'Lottos', summary: calculateLottoBreakdown(bets) },
  ]

  return (
    <>
      <PageHeading title="Market Analytics" description="Compare statistical markets, wager classifications, and directions." />
      {bets.length === 0 ? (
        <section className="panel data-panel">
          <EmptyState title="No market data yet" description="Add or import actual wagers to populate these breakdowns." />
        </section>
      ) : (
        <div className="analytics-stack">
          <BreakdownTable
            title="Statistical market performance"
            description="Underlying markets remain visible for ladder and lotto wagers where recorded."
            labelHeader="Market"
            rows={markets.map((row) => ({ label: row.market ?? 'Unknown market', summary: row }))}
          />
          <BreakdownTable
            title="Single-stat, combo, and classification totals"
            description="These analytical categories can overlap; they are not added into the season total."
            labelHeader="Category"
            rows={categories.map(({ label, summary }) => ({ label, summary }))}
          />
          <BreakdownTable
            title="Over versus under"
            description="Not-applicable selections are excluded from direction totals."
            labelHeader="Direction"
            rows={directions.map((row) => ({ label: row.direction, summary: row }))}
          />
          <BreakdownTable
            title="Direction within each statistical market"
            description="Market-level directional splits use only wagers with an applicable over/under direction."
            labelHeader="Market / direction"
            rows={marketDirections.map((row) => ({
              label: `${row.market} · ${row.direction}`,
              summary: row.summary,
            }))}
            emptyTitle="No directional market data"
          />
          <section className="panel data-panel">
            <div className="panel-heading">
              <div><h2>Hook-loss tracking</h2><p>Hook losses count as ordinary full-stake losses.</p></div>
            </div>
            <div className="lotto-performance__metrics">
              <div><span>Hook losses</span><strong>{hookLosses.totalHookLosses}</strong></div>
              <div><span>Frequency</span><strong>{formatPercentage(hookLosses.hookLossFrequency)}</strong></div>
              <div><span>Units lost</span><strong>{formatUnits(hookLosses.unitsLost)}u</strong></div>
              <div><span>Net profit</span><strong>{formatUnits(hookLosses.netProfit)}u</strong></div>
            </div>
          </section>
        </div>
      )}
    </>
  )
}
