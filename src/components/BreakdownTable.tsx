import { EmptyState } from './EmptyState'
import type { PerformanceSummary } from '../utils/analytics'
import { formatPercentage, formatUnits } from '../utils/analytics'

export interface BreakdownTableRow {
  label: string
  summary: PerformanceSummary
}

interface BreakdownTableProps {
  title: string
  description: string
  labelHeader: string
  rows: BreakdownTableRow[]
  emptyTitle?: string
}

export function BreakdownTable({ title, description, labelHeader, rows, emptyTitle }: BreakdownTableProps) {
  return (
    <section className="panel data-panel">
      <div className="panel-heading">
        <div><h2>{title}</h2><p>{description}</p></div>
      </div>
      {rows.length === 0 ? <EmptyState title={emptyTitle ?? `No ${labelHeader.toLowerCase()} data yet`} /> : (
        <div className="table-scroll">
          <table className="bet-table analytics-table">
            <thead>
              <tr>
                <th>{labelHeader}</th><th>Wagers</th><th>Official W–L</th><th>Official Win %</th>
                <th>Ladder W–L</th><th>Ladder Win %</th><th>Lotto W–L</th><th>Lotto Win %</th>
                <th>Wagered (u)</th><th>Returned (u)</th><th>Net (u)</th><th>ROI</th>
              </tr>
            </thead>
            <tbody>
              {rows.map(({ label, summary }) => (
                <tr key={label}>
                  <td>{label}</td>
                  <td>{summary.totalWagers}</td>
                  <td>{summary.officialRecord.wins}–{summary.officialRecord.losses}</td>
                  <td>{formatPercentage(summary.officialRecord.winPercentage)}</td>
                  <td>{summary.ladderRecord.wins}–{summary.ladderRecord.losses}</td>
                  <td>{formatPercentage(summary.ladderRecord.winPercentage)}</td>
                  <td>{summary.lottoRecord.wins}–{summary.lottoRecord.losses}</td>
                  <td>{formatPercentage(summary.lottoRecord.winPercentage)}</td>
                  <td>{formatUnits(summary.unitsWagered)}u</td>
                  <td>{formatUnits(summary.unitsReturned)}u</td>
                  <td>{formatUnits(summary.netProfit)}u</td>
                  <td>{summary.roiUnitsWagered > 0 ? formatPercentage(summary.roi) : '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  )
}
