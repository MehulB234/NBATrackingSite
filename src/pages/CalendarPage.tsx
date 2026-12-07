import { useMemo, useState } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { useOutletContext } from 'react-router-dom'
import { BreakdownTable } from '../components/BreakdownTable'
import { EmptyState } from '../components/EmptyState'
import { PageHeading } from '../components/PageHeading'
import type { DashboardPageContext } from '../components/DashboardLayout'
import { calculateBetSettlement, calculateDailySummaries, calculateMonthlySummaries, calculateSeasonSummary, formatPercentage, formatUnits } from '../utils/analytics'

function currentMonth(): string {
  const date = new Date()
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`
}

function monthLabel(value: string): string {
  return new Date(`${value}-01T12:00:00`).toLocaleDateString(undefined, { month: 'long', year: 'numeric' })
}

function shiftMonth(value: string, delta: number): string {
  const date = new Date(`${value}-01T12:00:00`)
  date.setMonth(date.getMonth() + delta)
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`
}

export function CalendarPage() {
  const { bets } = useOutletContext<DashboardPageContext>()
  const [viewMonth, setViewMonth] = useState(() => {
    const latest = bets.toSorted((left, right) => right.date.localeCompare(left.date))[0]
    return latest?.date.slice(0, 7) ?? currentMonth()
  })
  const [selectedDate, setSelectedDate] = useState('')
  const [showDailyTable, setShowDailyTable] = useState(false)
  const dailySummaries = calculateDailySummaries(bets)
  const monthlySummary = calculateMonthlySummaries(bets).find((row) => row.month === viewMonth) ?? calculateSeasonSummary([])
  const dailyByDate = useMemo(() => new Map(dailySummaries.map((summary) => [summary.date, summary])), [dailySummaries])
  const monthDate = new Date(`${viewMonth}-01T12:00:00`)
  const year = monthDate.getFullYear()
  const monthIndex = monthDate.getMonth()
  const firstWeekday = new Date(year, monthIndex, 1).getDay()
  const daysInMonth = new Date(year, monthIndex + 1, 0).getDate()
  const calendarCells = Array.from({ length: firstWeekday + daysInMonth }, (_, index) => (
    index < firstWeekday ? null : index - firstWeekday + 1
  ))
  const selectedBets = selectedDate ? bets.filter((bet) => bet.date === selectedDate) : []
  const [todayString] = useState(() => {
    const today = new Date()
    return `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`
  })

  function showToday() {
    setViewMonth(todayString.slice(0, 7))
    setSelectedDate(todayString)
  }

  function showPreviousMonth() {
    setViewMonth((current) => shiftMonth(current, -1))
    setSelectedDate('')
  }

  function showNextMonth() {
    setViewMonth((current) => shiftMonth(current, 1))
    setSelectedDate('')
  }

  return (
    <>
      <PageHeading eyebrow="Season calendar" title="Betting calendar" description="Explore daily results and open any date for its complete wager list." />
      <div className="calendar-summary-grid">
        <div className="calendar-summary-card"><span>Monthly net profit</span><strong className={monthlySummary.netProfit > 0 ? 'positive-value' : monthlySummary.netProfit < 0 ? 'negative-value' : ''}>{formatUnits(monthlySummary.netProfit)}u</strong><small>{monthLabel(viewMonth)}</small></div>
        <div className="calendar-summary-card"><span>Monthly ROI</span><strong>{monthlySummary.roiUnitsWagered ? formatPercentage(monthlySummary.roi) : '—'}</strong><small>Pushes excluded from stake</small></div>
        <div className="calendar-summary-card"><span>Official record</span><strong>{monthlySummary.officialRecord.wins}–{monthlySummary.officialRecord.losses}</strong><small>{formatPercentage(monthlySummary.officialRecord.winPercentage)} win rate</small></div>
        <div className="calendar-summary-card"><span>Wagers</span><strong>{monthlySummary.totalWagers}</strong><small>{formatUnits(monthlySummary.unitsWagered)}u wagered</small></div>
      </div>

      <section className="panel calendar-panel">
        <div className="calendar-toolbar">
          <div className="calendar-month-heading">
            <button type="button" className="icon-button calendar-nav" aria-label="Previous month" onClick={showPreviousMonth}><ChevronLeft size={18} /></button>
            <h2>{monthLabel(viewMonth)}</h2>
            <button type="button" className="icon-button calendar-nav" aria-label="Next month" onClick={showNextMonth}><ChevronRight size={18} /></button>
            <button type="button" className="button button--secondary calendar-today" onClick={showToday}>Today</button>
          </div>
          <label className="month-picker"><span className="visually-hidden">Select month and year</span><input type="month" value={viewMonth} onChange={(event) => { setViewMonth(event.target.value); setSelectedDate('') }} /></label>
        </div>
        <div className="calendar-grid" role="grid" aria-label={monthLabel(viewMonth)}>
          {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((day) => <div className="calendar-weekday" role="columnheader" key={day}>{day}</div>)}
          {calendarCells.map((day, index) => {
            if (day === null) return <div className="calendar-cell calendar-cell--blank" role="gridcell" key={`blank-${index}`} />
            const date = `${viewMonth}-${String(day).padStart(2, '0')}`
            const summary = dailyByDate.get(date)
            const settled = Boolean(summary && summary.settledWagers > 0)
            const profit = summary?.netProfit ?? 0
            const state = !settled ? 'neutral' : profit > 0 ? 'profit' : profit < 0 ? 'loss' : 'flat'
            return (
              <button
                type="button"
                role="gridcell"
                key={date}
                aria-pressed={selectedDate === date}
                className={`calendar-cell calendar-cell--${state}${selectedDate === date ? ' calendar-cell--selected' : ''}${date === todayString ? ' calendar-cell--today' : ''}`}
                onClick={() => setSelectedDate(date)}
              >
                <span className="calendar-cell__day">{day}</span>
                {summary && (
                  <>
                    <strong className={profit > 0 ? 'positive-value' : profit < 0 ? 'negative-value' : ''}>
                      {profit > 0 ? '+' : ''}{formatUnits(profit)}u
                    </strong>
                    <span className="calendar-cell__record">{summary.officialRecord.wins}–{summary.officialRecord.losses}</span>
                    <span className="calendar-cell__count">{summary.totalWagers} bets</span>
                  </>
                )}
                {!summary && <strong className="calendar-cell__record">—</strong>}
              </button>
            )
          })}
        </div>
        <div className="calendar-legend">
          <span><i className="legend-dot legend-dot--profit" /> Profitable</span>
          <span><i className="legend-dot legend-dot--loss" /> Losing</span>
          <span><i className="legend-dot legend-dot--neutral" /> No settled profit/loss</span>
        </div>
      </section>

      {selectedDate && (
        <section className="panel selected-day-panel">
          <div className="panel-heading">
            <div><h2>{new Date(`${selectedDate}T12:00:00`).toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' })}</h2><p>{selectedBets.length} wager{selectedBets.length === 1 ? '' : 's'} recorded</p></div>
            <button className="button button--secondary" type="button" onClick={() => setSelectedDate('')}>Close details</button>
          </div>
          {selectedBets.length === 0 ? <EmptyState title="No wagers on this date" description="Choose another date in the calendar." /> : (
            <div className="selected-day-list">
              {selectedBets.map((bet) => {
                const profit = calculateBetSettlement(bet)?.netProfitUnits
                return (
                  <article className="selected-day-wager" key={bet.id}>
                    <div><strong>{bet.originalPlayerName ?? bet.market ?? 'Multi-selection'} · {bet.originalPick}</strong><span>{bet.market ?? 'Unknown market'} · {bet.classification} · {bet.overnight ? 'Overnight' : 'Day-of'}</span></div>
                    <span className={`result-pill result-pill--${bet.result}`}>{bet.result}</span>
                    <strong className={profit === undefined ? '' : profit >= 0 ? 'positive-value' : 'negative-value'}>{profit === undefined ? '—' : `${formatUnits(profit)}u`}</strong>
                  </article>
                )
              })}
            </div>
          )}
        </section>
      )}

      <details className="calendar-table-details" open={showDailyTable} onToggle={(event) => setShowDailyTable(event.currentTarget.open)}>
        <summary>Show daily summary table</summary>
        <BreakdownTable
          title="Daily summary"
          description="Sortable records and financial results by wager date."
          labelHeader="Date"
          rows={dailySummaries.map((row) => ({
            label: new Date(`${row.date}T12:00:00`).toLocaleDateString(),
            summary: row,
          }))}
          emptyTitle="No daily activity"
        />
      </details>
    </>
  )
}
