import { useMemo, useState } from 'react'
import { Link, useOutletContext } from 'react-router-dom'
import { ChevronLeft, ChevronRight, Plus } from 'lucide-react'
import { EmptyState } from '../components/EmptyState'
import { PageHeading } from '../components/PageHeading'
import type { DashboardContext } from '../components/DashboardLayout'
import {
  calculateBetSettlement,
  formatUnits,
  getCollaboratorNames,
} from '../utils/analytics'
import { BET_CLASSIFICATIONS, BET_DIRECTIONS, BET_MARKETS, BET_RESULTS } from '../types/bet'
import type { Bet } from '../types/bet'

const resultLabels = { pending: 'Pending', win: 'Win', loss: 'Loss', push: 'Push' }
type SortKey = 'date' | 'player' | 'market' | 'classification' | 'odds' | 'stake' | 'result' | 'profit'

function includesText(value: string | null | undefined, query: string): boolean {
  return Boolean(value?.toLocaleLowerCase().includes(query))
}

function WagerTags({ bet }: { bet: Bet }) {
  return (
    <div className="wager-tags">
      <span className={`tag ${bet.overnight ? 'tag--blue' : 'tag--neutral'}`}>{bet.overnight ? 'Overnight' : 'Day-of'}</span>
      {bet.classification !== 'official' && <span className={`tag ${bet.classification === 'ladder' ? 'tag--amber' : 'tag--violet'}`}>{bet.classification}</span>}
      {bet.isHookLoss && <span className="tag tag--red">Hook loss</span>}
      {bet.isDejuicerParlay && <span className="tag tag--cyan">Dejuicer</span>}
      {bet.collaborators.map((name) => <span className="tag tag--neutral" key={name}>{name}</span>)}
    </div>
  )
}

function wagerProfit(bet: Bet): number | null {
  return calculateBetSettlement(bet)?.netProfitUnits ?? null
}

function WagerMobileCard({ bet }: { bet: Bet }) {
  const profit = wagerProfit(bet)
  return (
    <article className="ledger-card">
      <div className="ledger-card__top">
        <div><strong>{bet.originalPlayerName ?? bet.market ?? 'Multi-selection'}</strong><span>{new Date(`${bet.date}T12:00:00`).toLocaleDateString()}</span></div>
        <span className={`result-pill result-pill--${bet.result}`}>{resultLabels[bet.result]}</span>
      </div>
      <p>{bet.originalPick}</p>
      <div className="ledger-card__metrics">
        <span>{bet.market ?? 'Unknown'} · {bet.direction === 'not_applicable' ? '—' : bet.direction}</span>
        <span>{bet.oddsAmerican > 0 ? `+${bet.oddsAmerican}` : bet.oddsAmerican} · {formatUnits(bet.stakeUnits)}u</span>
        <strong className={profit === null ? '' : profit >= 0 ? 'positive-value' : 'negative-value'}>{profit === null ? '—' : `${profit > 0 ? '+' : ''}${formatUnits(profit)}u`}</strong>
      </div>
      <WagerTags bet={bet} />
      <details className="ledger-card__details"><summary>More wager details</summary>
        <div><span>Classification</span><strong>{bet.classification}</strong></div>
        <div><span>Line</span><strong>{bet.line ?? 'Not applicable'}</strong></div>
        <div><span>Player</span><strong>{bet.originalPlayerName ?? 'Not attributed'}{bet.canonicalPlayerName ? ` · ${bet.canonicalPlayerName}` : ''}</strong></div>
        <div><span>Sportsbook</span><strong>{bet.sportsbook ?? '—'}</strong></div>
        <div><span>Notes</span><strong>{bet.notes ?? '—'}</strong></div>
      </details>
    </article>
  )
}

export function BetHistoryPage() {
  const { bets } = useOutletContext<DashboardContext>()
  const [query, setQuery] = useState('')
  const [dateFrom, setDateFrom] = useState('')
  const [dateTo, setDateTo] = useState('')
  const [player, setPlayer] = useState('')
  const [market, setMarket] = useState('')
  const [direction, setDirection] = useState('')
  const [classification, setClassification] = useState('')
  const [result, setResult] = useState('')
  const [timing, setTiming] = useState('')
  const [collaborator, setCollaborator] = useState('')
  const [sportsbook, setSportsbook] = useState('')
  const [hooksOnly, setHooksOnly] = useState(false)
  const [dejuicerOnly, setDejuicerOnly] = useState(false)
  const [sortKey, setSortKey] = useState<SortKey>('date')
  const [descending, setDescending] = useState(true)
  const [page, setPage] = useState(0)
  const [pageSize, setPageSize] = useState(15)
  const collaboratorNames = getCollaboratorNames(bets)
  const normalizedQuery = query.trim().toLocaleLowerCase()

  const filteredBets = useMemo(() => bets
    .filter((bet) => {
      const searchFields = [bet.originalPlayerName, bet.canonicalPlayerName, bet.originalPick, bet.market, bet.sportsbook, bet.notes, ...bet.collaborators]
      return (
        (!normalizedQuery || searchFields.some((value) => includesText(value, normalizedQuery))) &&
        (!dateFrom || bet.date >= dateFrom) &&
        (!dateTo || bet.date <= dateTo) &&
        (!player || includesText(bet.originalPlayerName, player.toLocaleLowerCase()) || includesText(bet.canonicalPlayerName, player.toLocaleLowerCase())) &&
        (!market || (market === 'unknown' ? bet.market === null : bet.market === market)) &&
        (!direction || bet.direction === direction) &&
        (!classification || bet.classification === classification) &&
        (!result || bet.result === result) &&
        (!timing || bet.overnight === (timing === 'overnight')) &&
        (!collaborator || bet.collaborators.some((name) => name.toLocaleLowerCase() === collaborator.toLocaleLowerCase())) &&
        (!sportsbook || includesText(bet.sportsbook, sportsbook.toLocaleLowerCase())) &&
        (!hooksOnly || bet.isHookLoss) &&
        (!dejuicerOnly || bet.isDejuicerParlay)
      )
    })
    .toSorted((left, right) => {
      let order = 0
      switch (sortKey) {
        case 'date': order = left.date.localeCompare(right.date); break
        case 'player': order = (left.canonicalPlayerName ?? left.originalPlayerName ?? '').localeCompare(right.canonicalPlayerName ?? right.originalPlayerName ?? ''); break
        case 'market': order = (left.market ?? '').localeCompare(right.market ?? ''); break
        case 'classification': order = left.classification.localeCompare(right.classification); break
        case 'odds': order = left.oddsAmerican - right.oddsAmerican; break
        case 'stake': order = left.stakeUnits - right.stakeUnits; break
        case 'result': order = left.result.localeCompare(right.result); break
        case 'profit': order = (wagerProfit(left) ?? Number.NEGATIVE_INFINITY) - (wagerProfit(right) ?? Number.NEGATIVE_INFINITY); break
      }
      return (descending ? -order : order)
    }), [
    bets, normalizedQuery, dateFrom, dateTo, player, market, direction, classification,
    result, timing, collaborator, sportsbook, hooksOnly, dejuicerOnly, sortKey, descending,
  ])
  const pageCount = Math.max(1, Math.ceil(filteredBets.length / pageSize))
  const currentPage = Math.min(page, pageCount - 1)
  const pageBets = filteredBets.slice(currentPage * pageSize, (currentPage + 1) * pageSize)

  function sortBy(key: SortKey) {
    if (sortKey === key) setDescending((value) => !value)
    else {
      setSortKey(key)
      setDescending(key !== 'player' && key !== 'market' && key !== 'classification' && key !== 'result')
    }
  }

  function sortHeading(label: string, key: SortKey) {
    return (
      <th aria-sort={sortKey === key ? descending ? 'descending' : 'ascending' : 'none'}>
        <button type="button" className="table-sort" onClick={() => sortBy(key)}>
          {label}<span aria-hidden="true">{sortKey === key ? descending ? ' ↓' : ' ↑' : ' ↕'}</span>
        </button>
      </th>
    )
  }

  function clearFilters() {
    setQuery(''); setDateFrom(''); setDateTo(''); setPlayer(''); setMarket(''); setDirection('')
    setClassification(''); setResult(''); setTiming(''); setCollaborator(''); setSportsbook('')
    setHooksOnly(false); setDejuicerOnly(false); setPage(0)
  }

  const hasFilters = Boolean(query || dateFrom || dateTo || player || market || direction || classification || result ||
    timing || collaborator || sportsbook || hooksOnly || dejuicerOnly)

  return (
    <>
      <PageHeading
        eyebrow="Wager ledger"
        title="Bet history"
        description="Search, filter, sort, and review each wager exactly as recorded."
        action={<Link className="button button--primary" to="/add"><Plus size={17} /> Add wager</Link>}
      />
      <section className="panel ledger-panel">
        <div className="panel-heading">
          <div><h2>All wagers</h2><p>{filteredBets.length === 0 ? 'No wagers found' : `Showing ${currentPage * pageSize + 1}–${Math.min((currentPage + 1) * pageSize, filteredBets.length)} of ${filteredBets.length}`}</p></div>
          <label className="page-size"><span>Rows</span><select value={pageSize} onChange={(event) => { setPageSize(Number(event.target.value)); setPage(0) }}><option value={10}>10</option><option value={15}>15</option><option value={25}>25</option></select></label>
        </div>
        <div className="history-filters">
          <label className="form-field history-search"><span>Search wagers</span><input type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Player, pick, sportsbook, notes…" /></label>
          <label className="form-field"><span>From</span><input aria-label="Date from" type="date" value={dateFrom} onChange={(event) => setDateFrom(event.target.value)} /></label>
          <label className="form-field"><span>To</span><input aria-label="Date to" type="date" value={dateTo} onChange={(event) => setDateTo(event.target.value)} /></label>
          <label className="form-field"><span>Player</span><input value={player} onChange={(event) => setPlayer(event.target.value)} placeholder="Any player" /></label>
          <label className="form-field"><span>Market</span><select value={market} onChange={(event) => setMarket(event.target.value)}>
            <option value="">All markets</option><option value="unknown">Unknown</option>{BET_MARKETS.map((option) => <option key={option} value={option}>{option}</option>)}
          </select></label>
          <label className="form-field"><span>Direction</span><select value={direction} onChange={(event) => setDirection(event.target.value)}>
            <option value="">All directions</option>{BET_DIRECTIONS.map((option) => <option key={option} value={option}>{option === 'not_applicable' ? 'Not applicable' : option}</option>)}
          </select></label>
          <label className="form-field"><span>Classification</span><select value={classification} onChange={(event) => setClassification(event.target.value)}>
            <option value="">All classifications</option>{BET_CLASSIFICATIONS.map((option) => <option key={option} value={option}>{option}</option>)}
          </select></label>
          <label className="form-field"><span>Result</span><select value={result} onChange={(event) => setResult(event.target.value)}>
            <option value="">All results</option>{BET_RESULTS.map((option) => <option key={option} value={option}>{option}</option>)}
          </select></label>
          <label className="form-field"><span>Timing</span><select value={timing} onChange={(event) => setTiming(event.target.value)}>
            <option value="">All timing</option><option value="overnight">Overnight</option><option value="day-of">Day-of</option>
          </select></label>
          <label className="form-field"><span>Collaborator</span><select value={collaborator} onChange={(event) => setCollaborator(event.target.value)}>
            <option value="">All collaborators</option>{collaboratorNames.map((name) => <option key={name} value={name}>{name}</option>)}
          </select></label>
          <label className="form-field"><span>Sportsbook</span><input value={sportsbook} onChange={(event) => setSportsbook(event.target.value)} placeholder="Any sportsbook" /></label>
          <label className="filter-check"><input type="checkbox" checked={hooksOnly} onChange={(event) => setHooksOnly(event.target.checked)} /> Hook losses</label>
          <label className="filter-check"><input type="checkbox" checked={dejuicerOnly} onChange={(event) => setDejuicerOnly(event.target.checked)} /> Dejuicer parlays</label>
          {hasFilters && <button className="text-link filter-clear" type="button" onClick={clearFilters}>Clear filters</button>}
        </div>

        {pageBets.length === 0 ? <EmptyState title={bets.length === 0 ? 'No wagers in your history' : 'No wagers match these filters'} description="Adjust or clear the filters to see more results." /> : (
          <>
            <div className="ledger-desktop table-scroll">
              <table className="bet-table ledger-table">
                <thead><tr>
                  {sortHeading('Date', 'date')}{sortHeading('Player / pick', 'player')}{sortHeading('Market', 'market')}
                  {sortHeading('Type', 'classification')}{sortHeading('Odds / stake', 'odds')}{sortHeading('Result', 'result')}
                  {sortHeading('Net profit', 'profit')}
                </tr></thead>
                <tbody>
                  {pageBets.map((bet) => {
                    const profit = wagerProfit(bet)
                    return (
                      <tr key={bet.id}>
                        <td>{new Date(`${bet.date}T12:00:00`).toLocaleDateString()}</td>
                        <td className="ledger-pick-cell">
                          <strong>{bet.originalPlayerName ?? 'Multi-selection'}{bet.canonicalPlayerName ? ` · ${bet.canonicalPlayerName}` : ''}</strong>
                          <span>{bet.originalPick}</span><WagerTags bet={bet} />
                        </td>
                        <td>{bet.market ?? 'Unknown'}<small className="table-subtext">{bet.direction === 'not_applicable' ? '—' : bet.direction}{bet.line === null ? '' : ` · ${bet.line}`}</small></td>
                        <td><span className={`classification-pill classification-pill--${bet.classification}`}>{bet.classification}</span></td>
                        <td className="tabular-number">{bet.oddsAmerican > 0 ? `+${bet.oddsAmerican}` : bet.oddsAmerican}<small className="table-subtext">{formatUnits(bet.stakeUnits)}u stake</small></td>
                        <td><span className={`result-pill result-pill--${bet.result}`}>{resultLabels[bet.result]}</span></td>
                        <td className={`tabular-number ${profit === null ? '' : profit >= 0 ? 'positive-value' : 'negative-value'}`}>{profit === null ? '—' : `${profit > 0 ? '+' : ''}${formatUnits(profit)}u`}</td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
            <div className="ledger-mobile">
              {pageBets.map((bet) => <WagerMobileCard bet={bet} key={bet.id} />)}
            </div>
            <div className="pagination">
              <span>Page {currentPage + 1} of {pageCount}</span>
              <div><button type="button" className="icon-button" aria-label="Previous page" disabled={currentPage === 0} onClick={() => setPage(currentPage - 1)}><ChevronLeft size={17} /></button>
                <button type="button" className="icon-button" aria-label="Next page" disabled={currentPage >= pageCount - 1} onClick={() => setPage(currentPage + 1)}><ChevronRight size={17} /></button></div>
            </div>
          </>
        )}
      </section>
    </>
  )
}
