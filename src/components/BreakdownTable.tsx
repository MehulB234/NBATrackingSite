import { useMemo, useState } from 'react'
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

type SortKey = 'label' | 'wagers' | 'record' | 'winRate' | 'stake' | 'profit' | 'roi'

export function BreakdownTable({ title, description, labelHeader, rows, emptyTitle }: BreakdownTableProps) {
  const [sortKey, setSortKey] = useState<SortKey>('profit')
  const [descending, setDescending] = useState(true)
  const sortedRows = useMemo(() => [...rows].sort((left, right) => {
    let order = 0
    switch (sortKey) {
      case 'label': order = left.label.localeCompare(right.label); break
      case 'wagers': order = left.summary.totalWagers - right.summary.totalWagers; break
      case 'record':
        order = left.summary.officialRecord.wins - left.summary.officialRecord.losses -
          (right.summary.officialRecord.wins - right.summary.officialRecord.losses)
        break
      case 'winRate': order = left.summary.officialRecord.winPercentage - right.summary.officialRecord.winPercentage; break
      case 'stake': order = left.summary.unitsWagered - right.summary.unitsWagered; break
      case 'profit': order = left.summary.netProfit - right.summary.netProfit; break
      case 'roi': order = left.summary.roi - right.summary.roi; break
    }
    return (descending ? -order : order) || left.label.localeCompare(right.label)
  }), [descending, rows, sortKey])

  function sortBy(key: SortKey) {
    if (sortKey === key) setDescending((value) => !value)
    else {
      setSortKey(key)
      setDescending(key !== 'label')
    }
  }

  function heading(label: string, key: SortKey, align?: 'right') {
    return (
      <th aria-sort={sortKey === key ? descending ? 'descending' : 'ascending' : 'none'} className={align ? 'numeric-cell' : undefined}>
        <button type="button" className="table-sort" onClick={() => sortBy(key)}>
          {label}<span aria-hidden="true">{sortKey === key ? descending ? ' ↓' : ' ↑' : ' ↕'}</span>
        </button>
      </th>
    )
  }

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
                {heading(labelHeader, 'label')}
                {heading('Wagers', 'wagers', 'right')}
                {heading('Record', 'record', 'right')}
                {heading('Win %', 'winRate', 'right')}
                {heading('Units wagered', 'stake', 'right')}
                {heading('Net profit', 'profit', 'right')}
                {heading('ROI', 'roi', 'right')}
              </tr>
            </thead>
            <tbody>
              {sortedRows.map(({ label, summary }) => (
                <tr key={label}>
                  <td>
                    <strong>{label}</strong>
                    <details className="row-details">
                      <summary>More</summary>
                      <div>
                        <span>Returned <b>{formatUnits(summary.unitsReturned)}u</b></span>
                        <span>Ladders <b>{summary.ladderRecord.wins}–{summary.ladderRecord.losses} · {formatPercentage(summary.ladderRecord.winPercentage)}</b></span>
                        <span>Lottos <b>{summary.lottoRecord.wins}–{summary.lottoRecord.losses} · {formatPercentage(summary.lottoRecord.winPercentage)}</b></span>
                      </div>
                    </details>
                  </td>
                  <td className="numeric-cell">{summary.totalWagers}</td>
                  <td className="numeric-cell">{summary.officialRecord.wins}–{summary.officialRecord.losses}</td>
                  <td className="numeric-cell">{formatPercentage(summary.officialRecord.winPercentage)}</td>
                  <td className="numeric-cell tabular-number">{formatUnits(summary.unitsWagered)}u</td>
                  <td className={`numeric-cell tabular-number ${summary.netProfit > 0 ? 'positive-value' : summary.netProfit < 0 ? 'negative-value' : ''}`}>{formatUnits(summary.netProfit)}u</td>
                  <td className={`numeric-cell tabular-number ${summary.roi > 0 ? 'positive-value' : summary.roi < 0 ? 'negative-value' : ''}`}>
                    {summary.roiUnitsWagered > 0 ? formatPercentage(summary.roi) : '—'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  )
}
