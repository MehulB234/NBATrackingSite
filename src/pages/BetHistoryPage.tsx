import { useMemo, useState } from 'react'
import { Link, useOutletContext } from 'react-router-dom'
import { Plus } from 'lucide-react'
import { EmptyState } from '../components/EmptyState'
import { PageHeading } from '../components/PageHeading'
import type { DashboardContext } from '../components/DashboardLayout'
import { getCollaboratorNames, formatUnits } from '../utils/analytics'
import { BET_CLASSIFICATIONS, BET_DIRECTIONS, BET_MARKETS, BET_RESULTS } from '../types/bet'
import type { Bet } from '../types/bet'

const resultLabels = { pending: 'Pending', win: 'Win', loss: 'Loss', push: 'Push' }

function includesText(value: string | null | undefined, query: string): boolean {
  return Boolean(value?.toLocaleLowerCase().includes(query))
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
  const [newestFirst, setNewestFirst] = useState(true)
  const collaboratorNames = getCollaboratorNames(bets)
  const normalizedQuery = query.trim().toLocaleLowerCase()

  const filteredBets = useMemo(() => bets
    .filter((bet) => {
      const searchFields = [
        bet.originalPlayerName,
        bet.canonicalPlayerName,
        bet.originalPick,
        bet.market,
        bet.sportsbook,
        bet.notes,
        ...bet.collaborators,
      ]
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
      const dateOrder = left.date.localeCompare(right.date)
      return (newestFirst ? -dateOrder : dateOrder) || left.id.localeCompare(right.id)
    }), [
    bets, normalizedQuery, dateFrom, dateTo, player, market, direction, classification,
    result, timing, collaborator, sportsbook, hooksOnly, dejuicerOnly, newestFirst,
  ])

  function clearFilters() {
    setQuery('')
    setDateFrom('')
    setDateTo('')
    setPlayer('')
    setMarket('')
    setDirection('')
    setClassification('')
    setResult('')
    setTiming('')
    setCollaborator('')
    setSportsbook('')
    setHooksOnly(false)
    setDejuicerOnly(false)
  }

  const hasFilters = Boolean(
    query || dateFrom || dateTo || player || market || direction || classification || result ||
    timing || collaborator || sportsbook || hooksOnly || dejuicerOnly,
  )

  return (
    <>
      <PageHeading
        title="Bet History"
        description="Search, filter, and review every wager exactly as recorded."
        action={<Link className="button button--primary" to="/add"><Plus size={17} /> Add a bet</Link>}
      />
      <section className="panel data-panel">
        <div className="panel-heading">
          <div><h2>All wagers</h2><p>{filteredBets.length} of {bets.length} wager{bets.length === 1 ? '' : 's'}</p></div>
          <button type="button" className="button button--secondary" onClick={() => setNewestFirst((current) => !current)}>
            Date: {newestFirst ? 'newest first' : 'oldest first'}
          </button>
        </div>
        <div className="history-filters">
          <label className="form-field history-search">
            <span>Search wagers</span>
            <input type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Player, pick, sportsbook, notes…" />
          </label>
          <label className="form-field"><span>From</span><input aria-label="Date from" type="date" value={dateFrom} onChange={(event) => setDateFrom(event.target.value)} /></label>
          <label className="form-field"><span>To</span><input aria-label="Date to" type="date" value={dateTo} onChange={(event) => setDateTo(event.target.value)} /></label>
          <label className="form-field"><span>Player</span><input value={player} onChange={(event) => setPlayer(event.target.value)} placeholder="Any player" /></label>
          <label className="form-field">
            <span>Market</span>
            <select value={market} onChange={(event) => setMarket(event.target.value)}>
              <option value="">All markets</option><option value="unknown">Unknown</option>
              {BET_MARKETS.map((option) => <option key={option} value={option}>{option}</option>)}
            </select>
          </label>
          <label className="form-field">
            <span>Direction</span>
            <select value={direction} onChange={(event) => setDirection(event.target.value)}>
              <option value="">All directions</option>
              {BET_DIRECTIONS.map((option) => <option key={option} value={option}>{option === 'not_applicable' ? 'Not applicable' : option}</option>)}
            </select>
          </label>
          <label className="form-field">
            <span>Classification</span>
            <select value={classification} onChange={(event) => setClassification(event.target.value)}>
              <option value="">All classifications</option>
              {BET_CLASSIFICATIONS.map((option) => <option key={option} value={option}>{option}</option>)}
            </select>
          </label>
          <label className="form-field">
            <span>Result</span>
            <select value={result} onChange={(event) => setResult(event.target.value)}>
              <option value="">All results</option>
              {BET_RESULTS.map((option) => <option key={option} value={option}>{option}</option>)}
            </select>
          </label>
          <label className="form-field">
            <span>Timing</span>
            <select value={timing} onChange={(event) => setTiming(event.target.value)}>
              <option value="">All timing</option><option value="overnight">Overnight</option><option value="day-of">Day-of</option>
            </select>
          </label>
          <label className="form-field">
            <span>Collaborator</span>
            <select value={collaborator} onChange={(event) => setCollaborator(event.target.value)}>
              <option value="">All collaborators</option>
              {collaboratorNames.map((name) => <option key={name} value={name}>{name}</option>)}
            </select>
          </label>
          <label className="form-field"><span>Sportsbook</span><input value={sportsbook} onChange={(event) => setSportsbook(event.target.value)} placeholder="Any sportsbook" /></label>
          <label className="filter-check"><input type="checkbox" checked={hooksOnly} onChange={(event) => setHooksOnly(event.target.checked)} /> Hook losses only</label>
          <label className="filter-check"><input type="checkbox" checked={dejuicerOnly} onChange={(event) => setDejuicerOnly(event.target.checked)} /> Dejuicer parlays only</label>
          {hasFilters && <button className="text-link filter-clear" type="button" onClick={clearFilters}>Clear filters</button>}
        </div>
        {filteredBets.length === 0 ? (
          <EmptyState
            title={bets.length === 0 ? 'No wagers in your history' : 'No wagers match these filters'}
            description={bets.length === 0 ? 'Your complete betting log will appear here.' : 'Adjust or clear the filters to see more results.'}
          />
        ) : (
          <div className="table-scroll">
            <table className="bet-table">
              <thead>
                <tr>
                  <th>Date</th><th>Player (original → canonical)</th><th>Original pick</th><th>Market</th>
                  <th>Direction</th><th>Line</th><th>Odds</th><th>Stake (u)</th><th>Classification</th>
                  <th>Result</th><th>Overnight</th><th>Collaborators</th><th>Sportsbook</th><th>Dejuicer</th>
                </tr>
              </thead>
              <tbody>
                {filteredBets.map((bet: Bet) => (
                  <tr key={bet.id}>
                    <td>{new Date(`${bet.date}T12:00:00`).toLocaleDateString()}</td>
                    <td>{bet.originalPlayerName ?? '—'}{bet.canonicalPlayerName ? ` → ${bet.canonicalPlayerName}` : ''}</td>
                    <td>{bet.originalPick}</td><td>{bet.market ?? 'Unknown'}</td>
                    <td>{bet.direction === 'not_applicable' ? '—' : bet.direction}</td>
                    <td>{bet.line ?? '—'}</td>
                    <td>{bet.oddsAmerican > 0 ? `+${bet.oddsAmerican}` : bet.oddsAmerican}</td>
                    <td>{formatUnits(bet.stakeUnits)}u</td><td>{bet.classification}</td>
                    <td>
                      <span className={`result-pill result-pill--${bet.result}`}>{resultLabels[bet.result]}</span>
                      {bet.isHookLoss && <span className="hook-loss-badge">Hook</span>}
                    </td>
                    <td>{bet.overnight ? 'Yes' : 'No'}</td>
                    <td>{bet.collaborators.join(', ') || '—'}</td>
                    <td>{bet.sportsbook ?? '—'}</td>
                    <td>{bet.isDejuicerParlay ? 'Yes' : '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </>
  )
}
