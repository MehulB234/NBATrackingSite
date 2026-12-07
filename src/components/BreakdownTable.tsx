import { EmptyState } from './EmptyState'
import type { AggregateBetSummary } from '../utils/analytics'
import { formatPercentage, formatUnits } from '../utils/analytics'

export interface BreakdownTableRow {
  label: string
  summary: AggregateBetSummary
}

interface BreakdownTableProps {
  title: string
  description: string
  labelHeader: string
  rows: BreakdownTableRow[]
}

export function BreakdownTable({ title, description, labelHeader, rows }: BreakdownTableProps) {
  return (
    <section className="panel data-panel">
      <div className="panel-heading">
        <div><h2>{title}</h2><p>{description}</p></div>
      </div>
      {rows.length === 0 ? <EmptyState title={`No ${labelHeader.toLowerCase()} data yet`} /> : (
        <div className="table-scroll">
          <table className="bet-table">
            <thead>
              <tr><th>{labelHeader}</th><th>Bets</th><th>Official W–L</th><th>Lotto W–L</th><th>Net (u)</th><th>ROI</th></tr>
            </thead>
            <tbody>
              {rows.map(({ label, summary }) => (
                <tr key={label}>
                  <td>{label}</td>
                  <td>{summary.totalBets}</td>
                  <td>{summary.official.wins}–{summary.official.losses}</td>
                  <td>{summary.lotto.wins}–{summary.lotto.losses}</td>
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
