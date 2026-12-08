import { lazy, Suspense } from 'react'
import { BreakdownTable } from '../components/BreakdownTable'
import { EmptyState } from '../components/EmptyState'
import { PageHeading } from '../components/PageHeading'
import type { DashboardPageContext } from '../components/DashboardLayout'
import { useOutletContext } from 'react-router-dom'
import {
  calculateComboPropBreakdown,
  calculateDejuicerParlayBreakdown,
  calculateDirectionBreakdown,
  calculateLadderBreakdown,
  calculateLottoBreakdown,
  calculateMarketBreakdown,
  calculateMarketDirectionBreakdown,
  calculateSeasonSummary,
  calculateSingleStatBreakdown,
  formatPercentage,
  formatUnits,
} from '../utils/analytics'
import type { PerformanceSummary } from '../utils/analytics'

const ProfitMetricChart = lazy(() => import('../components/ProfitMetricChart').then((module) => ({ default: module.ProfitMetricChart })))
const WagerDistributionChart = lazy(() => import('../components/WagerDistributionChart').then((module) => ({ default: module.WagerDistributionChart })))

function CategoryCard({ title, summary }: {
  title: string
  summary: PerformanceSummary
}) {
  const tone = summary.netProfit > 0 ? 'positive-value' : summary.netProfit < 0 ? 'negative-value' : ''
  const record = title === 'Ladders'
    ? summary.ladderRecord
    : title === 'Lottos' ? summary.lottoRecord : summary.officialRecord
  const recordLabel = title === 'Ladders' || title === 'Lottos'
    ? `${title.toLowerCase()} record`
    : 'official record'
  return (
    <article className="category-card">
      <div className="category-card__header"><span>{title}</span><strong className={tone}>{summary.totalWagers} wagers</strong></div>
      <div className="category-card__record">{record.wins}–{record.losses}<small>{recordLabel}</small></div>
      <div className="category-card__footer">
        <span>{formatPercentage(record.winPercentage)} win rate</span>
        <strong className={tone}>{formatUnits(summary.netProfit)}u <small>· {formatPercentage(summary.roi)} ROI</small></strong>
      </div>
    </article>
  )
}

export function MarketAnalyticsPage() {
  const { bets } = useOutletContext<DashboardPageContext>()
  const allMarketRows = calculateMarketBreakdown(bets).filter((row) => row.totalWagers > 0)
  const marketRows = allMarketRows.filter((row) => row.market)
  const marketDirections = calculateMarketDirectionBreakdown(bets)
  const directions = calculateDirectionBreakdown(bets)
  const singleStat = calculateSingleStatBreakdown(bets)
  const combo = calculateComboPropBreakdown(bets)
  const parlay = calculateDejuicerParlayBreakdown(bets)
  const ladder = calculateLadderBreakdown(bets)
  const lotto = calculateLottoBreakdown(bets)
  const directionSummaries = [
    { label: 'Overs', summary: directions.find(({ direction }) => direction === 'over') },
    { label: 'Unders', summary: directions.find(({ direction }) => direction === 'under') },
  ].filter((entry): entry is { label: string; summary: (typeof directions)[number] } => entry.summary !== undefined)
  const familyStats = [
    { label: 'Single-stat', summary: singleStat },
    { label: 'Combo props', summary: combo },
  ]

  return (
    <>
      <PageHeading
        eyebrow="Markets · Performance"
        title="Market analytics"
        description="Find where returns are coming from across statistical markets and wager types."
      />
      {bets.length === 0 ? (
        <section className="panel"><EmptyState title="No market data yet" description="Add actual wagers to populate these market comparisons." /></section>
      ) : (
        <Suspense fallback={<div className="chart-placeholder" />}>
        <div className="analytics-stack">
          <div className="dashboard-grid dashboard-grid--balanced">
            <section className="panel chart-panel">
              <div className="panel-heading"><div><h2>Profit by market</h2><p>Diverging net profit · settled bets</p></div></div>
              <ProfitMetricChart data={marketRows.map((row) => ({ label: row.market ?? 'Unknown', value: row.netProfit }))} label="Net profit" height={330} showValues />
            </section>
            <section className="panel chart-panel">
              <div className="panel-heading"><div><h2>Wager distribution</h2><p>Share of wagers by market</p></div></div>
              <WagerDistributionChart data={allMarketRows.map((row) => ({ label: row.market ?? 'Unknown', wagers: row.totalWagers }))} totalWagers={bets.length} />
            </section>
          </div>

          <div className="dashboard-grid dashboard-grid--balanced">
            <section className="panel chart-panel">
              <div className="panel-heading"><div><h2>ROI by market</h2><p>Push stakes excluded from the ROI denominator</p></div></div>
              <ProfitMetricChart
                data={marketRows.filter((row) => row.roiUnitsWagered > 0).map((row) => ({ label: row.market ?? 'Unknown', value: row.roi }))}
                label="ROI"
                format="percentage"
                height={320}
              />
            </section>
            <section className="panel chart-panel">
              <div className="panel-heading"><div><h2>Single-stat vs. combo props</h2><p>PR, PA, RA, and PRA remain combo props, not parlays</p></div></div>
              <div className="category-card-grid category-card-grid--two">
                {familyStats.map(({ label, summary }) => <CategoryCard key={label} title={label} summary={summary} />)}
              </div>
              <div className="subsection-title"><h3>Profit comparison</h3></div>
              <ProfitMetricChart data={familyStats.map(({ label, summary }) => ({ label, value: summary.netProfit }))} label="Net profit" horizontal={false} height={210} />
            </section>
          </div>

          <section className="panel chart-panel">
            <div className="panel-heading"><div><h2>Over vs. under</h2><p>Official records; financial totals include all classifications.</p></div></div>
            {directionSummaries.length === 0 ? (
              <EmptyState title="No over/under data" description="Only applicable over and under selections are included in this comparison." />
            ) : (
              <>
                <div className="category-card-grid category-card-grid--two">
                  {directionSummaries.map(({ label, summary }) => <CategoryCard key={label} title={label} summary={summary} />)}
                </div>
                <div className="subsection-title"><h3>Profit comparison</h3></div>
                <ProfitMetricChart
                  data={directionSummaries.map(({ label, summary }) => ({ label, value: summary.netProfit }))}
                  label="Net profit"
                  horizontal={false}
                  height={210}
                />
              </>
            )}
          </section>

          <BreakdownTable
            title="Market-by-direction detail"
            description="Full financial detail for every statistical market and direction."
            labelHeader="Market / direction"
            rows={marketDirections.map((row) => ({
              label: `${row.market} · ${row.direction}`,
              summary: row.summary,
            }))}
            emptyTitle="No over/under market data"
          />

          <section className="panel category-section">
            <div className="panel-heading"><div><h2>Special wager types</h2><p>Tracked separately; classifications remain outside the official record where applicable.</p></div></div>
            <div className="category-card-grid">
              <CategoryCard title="Dejuicer parlays" summary={parlay} />
              <CategoryCard title="Ladders" summary={ladder} />
              <CategoryCard title="Lottos" summary={lotto} />
            </div>
          </section>

          <BreakdownTable
            title="Statistical market ledger"
            description="Sortable summary. Expand a market row for returned units and separate ladder/lotto records."
            labelHeader="Market"
            rows={marketRows.map((row) => ({ label: row.market ?? 'Unknown', summary: row }))}
          />
          <div className="market-footnote">
            <span>Win % and record reflect official wagers.</span>
            <span>Net profit and ROI include settled official, ladder, and lotto wagers.</span>
            <span>Market, direction, and wager-type views overlap and are not additive.</span>
            <span>{formatUnits(calculateSeasonSummary(bets).netProfit)}u overall net · {formatPercentage(calculateSeasonSummary(bets).roi)} ROI</span>
          </div>
        </div>
        </Suspense>
      )}
    </>
  )
}
