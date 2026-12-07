import { lazy, Suspense, useMemo, useState, type FormEvent } from 'react'
import { useOutletContext } from 'react-router-dom'
import { BreakdownTable } from '../components/BreakdownTable'
import { EmptyState } from '../components/EmptyState'
import { PageHeading } from '../components/PageHeading'
import type { DashboardPageContext } from '../components/DashboardLayout'
import {
  calculateBetSettlement,
  calculateMarketBreakdown,
  calculatePlayerBreakdown,
  formatPercentage,
  formatUnits,
  getUnresolvedPlayerAliases,
} from '../utils/analytics'
import { normalizeAliasKey, resolvePlayerAlias } from '../data/playerAliases'

const ProfitMetricChart = lazy(() => import('../components/ProfitMetricChart').then((module) => ({ default: module.ProfitMetricChart })))

type PlayerSort = 'name' | 'wagers' | 'record' | 'winRate' | 'profit' | 'roi'

export function PlayerAnalyticsPage() {
  const { bets, playerAliases, isAdmin, onAddPlayerAliases } = useOutletContext<DashboardPageContext>()
  const [canonicalNames, setCanonicalNames] = useState<Record<string, string>>({})
  const [selectedAliases, setSelectedAliases] = useState<string[]>([])
  const [search, setSearch] = useState('')
  const [minimumWagers, setMinimumWagers] = useState(1)
  const [sortKey, setSortKey] = useState<PlayerSort>('profit')
  const [descending, setDescending] = useState(true)
  const [selectedName, setSelectedName] = useState('')
  const [aliasError, setAliasError] = useState('')
  const players = calculatePlayerBreakdown(bets, playerAliases)
  const unresolved = getUnresolvedPlayerAliases(bets, playerAliases)
  const visiblePlayers = useMemo(() => {
    const query = search.trim().toLocaleLowerCase()
    return players
      .filter((player) => player.totalWagers >= minimumWagers &&
        (!query || player.canonicalPlayerName.toLocaleLowerCase().includes(query)))
      .toSorted((left, right) => {
        let order = 0
        switch (sortKey) {
          case 'name': order = left.canonicalPlayerName.localeCompare(right.canonicalPlayerName); break
          case 'wagers': order = left.totalWagers - right.totalWagers; break
          case 'record':
            order = (left.officialRecord.wins - left.officialRecord.losses) -
              (right.officialRecord.wins - right.officialRecord.losses)
            break
          case 'winRate': order = left.officialRecord.winPercentage - right.officialRecord.winPercentage; break
          case 'profit': order = left.netProfit - right.netProfit; break
          case 'roi': order = left.roi - right.roi; break
        }
        return (descending ? -order : order) || left.canonicalPlayerName.localeCompare(right.canonicalPlayerName)
      })
  }, [descending, minimumWagers, players, search, sortKey])
  const selectedPlayer = visiblePlayers.find(({ canonicalPlayerName }) => canonicalPlayerName === selectedName) ?? visiblePlayers[0]
  const selectedBets = selectedPlayer
    ? bets.filter((bet) => {
      if (bet.market === 'PARLAY') return false
      const canonical = bet.canonicalPlayerName?.trim() || resolvePlayerAlias(bet.originalPlayerName, playerAliases)
      return canonical === selectedPlayer.canonicalPlayerName
    })
    : []
  const selectedMarkets = calculateMarketBreakdown(selectedBets)
    .filter((row) => row.market && row.totalWagers > 0)
  const playerHistory = selectedBets.toSorted((left, right) => right.date.localeCompare(left.date))

  async function resolveSelectedAliases(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!isAdmin || !onAddPlayerAliases) return
    const mappings = unresolved
      .filter(({ originalName }) => selectedAliases.includes(originalName))
      .map(({ originalName }) => ({ alias: originalName, canonicalName: canonicalNames[originalName]?.trim() ?? '' }))
    if (!mappings.length || mappings.some(({ canonicalName }) => !canonicalName)) return
    setAliasError('')
    try {
      await onAddPlayerAliases(mappings)
    } catch (caught) {
      setAliasError(caught instanceof Error ? `Alias update failed: ${caught.message}` : 'Alias update was not confirmed.')
      return
    }
    setCanonicalNames((current) => Object.fromEntries(Object.entries(current).filter(([alias]) => !selectedAliases.includes(alias))))
    setSelectedAliases([])
  }

  function sortBy(key: PlayerSort) {
    if (sortKey === key) setDescending((value) => !value)
    else {
      setSortKey(key)
      setDescending(key !== 'name')
    }
  }

  function sortHeading(label: string, key: PlayerSort) {
    return (
      <th aria-sort={sortKey === key ? descending ? 'descending' : 'ascending' : 'none'}>
        <button type="button" className="table-sort" onClick={() => sortBy(key)}>
          {label}<span aria-hidden="true">{sortKey === key ? descending ? ' ↓' : ' ↑' : ' ↕'}</span>
        </button>
      </th>
    )
  }

  return (
    <>
      <PageHeading eyebrow="Player trends" title="Player analytics" description="Review verified player performance without attributing multi-leg parlay results." />
      {bets.length === 0 ? (
        <section className="panel"><EmptyState title="No player data yet" description="Add actual player wagers to build individual performance profiles." /></section>
      ) : (
        <div className="analytics-stack">
          <section className="panel player-browser">
            <div className="panel-heading"><div><h2>Player performance</h2><p>{visiblePlayers.length} players match your criteria</p></div></div>
            <div className="player-controls">
              <label className="form-field"><span>Search player</span><input type="search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search canonical name" /></label>
              <label className="form-field"><span>Minimum wagers</span><select value={minimumWagers} onChange={(event) => setMinimumWagers(Number(event.target.value))}>
                <option value={1}>1 or more</option><option value={3}>3 or more</option><option value={5}>5 or more</option><option value={10}>10 or more</option>
              </select></label>
            </div>
            {visiblePlayers.length === 0 ? <EmptyState title="No players match" description="Adjust the search or minimum-wager filter." /> : (
              <div className="table-scroll">
                <table className="bet-table sortable-table player-table">
                  <thead><tr>
                    {sortHeading('Player', 'name')}{sortHeading('Wagers', 'wagers')}{sortHeading('Official record', 'record')}
                    {sortHeading('Win %', 'winRate')}{sortHeading('Net profit', 'profit')}{sortHeading('ROI', 'roi')}
                  </tr></thead>
                  <tbody>
                    {visiblePlayers.map((player) => (
                      <tr
                        key={player.canonicalPlayerName}
                        className={selectedPlayer?.canonicalPlayerName === player.canonicalPlayerName ? 'selected-row' : undefined}
                        onClick={() => setSelectedName(player.canonicalPlayerName)}
                      >
                        <td><button className="player-select" type="button" onClick={() => setSelectedName(player.canonicalPlayerName)}>{player.canonicalPlayerName}</button></td>
                        <td className="numeric-cell">{player.totalWagers}</td>
                        <td className="numeric-cell">{player.officialRecord.wins}–{player.officialRecord.losses}</td>
                        <td className="numeric-cell">{formatPercentage(player.officialRecord.winPercentage)}</td>
                        <td className={`numeric-cell ${player.netProfit > 0 ? 'positive-value' : player.netProfit < 0 ? 'negative-value' : ''}`}>{formatUnits(player.netProfit)}u</td>
                        <td className={`numeric-cell ${player.roi > 0 ? 'positive-value' : player.roi < 0 ? 'negative-value' : ''}`}>{player.roiUnitsWagered ? formatPercentage(player.roi) : '—'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          {selectedPlayer && (
            <section className="player-detail-grid">
              <div className="panel chart-panel">
                <div className="panel-heading"><div><span className="eyebrow">Player detail</span><h2>{selectedPlayer.canonicalPlayerName}</h2><p>{selectedPlayer.totalWagers} player wagers · parlays excluded</p></div></div>
                <div className="player-detail-kpis">
                  <div><span>Official record</span><strong>{selectedPlayer.officialRecord.wins}–{selectedPlayer.officialRecord.losses}</strong></div>
                  <div><span>Win rate</span><strong>{formatPercentage(selectedPlayer.officialRecord.winPercentage)}</strong></div>
                  <div><span>Net profit</span><strong className={selectedPlayer.netProfit >= 0 ? 'positive-value' : 'negative-value'}>{formatUnits(selectedPlayer.netProfit)}u</strong></div>
                  <div><span>ROI</span><strong className={selectedPlayer.roi >= 0 ? 'positive-value' : 'negative-value'}>{formatPercentage(selectedPlayer.roi)}</strong></div>
                </div>
                <div className="subsection-title"><h3>Market profit</h3></div>
                <Suspense fallback={<div className="chart-placeholder" />}>
                  <ProfitMetricChart data={selectedMarkets.map((row) => ({ label: row.market ?? 'Unknown', value: row.netProfit }))} label="Player market profit" height={260} />
                </Suspense>
              </div>
              <section className="panel player-history-panel">
                <div className="panel-heading"><div><h2>Wager history</h2><p>Newest wagers first</p></div></div>
                <div className="player-history-list">
                  {playerHistory.map((bet) => {
                    const profit = calculateBetSettlement(bet)?.netProfitUnits
                    return (
                      <article className="player-history-item" key={bet.id}>
                        <div><strong>{bet.originalPick}</strong><span>{new Date(`${bet.date}T12:00:00`).toLocaleDateString()} · {bet.market ?? 'Market unknown'}</span></div>
                        <span className={`result-pill result-pill--${bet.result}`}>{bet.result}</span>
                        <strong className={profit === undefined ? '' : profit >= 0 ? 'positive-value' : 'negative-value'}>{profit === undefined ? '—' : `${formatUnits(profit)}u`}</strong>
                      </article>
                    )
                  })}
                </div>
              </section>
            </section>
          )}

          {selectedPlayer && (
            <BreakdownTable
              title={`${selectedPlayer.canonicalPlayerName} · market breakdown`}
              description="Wager counts, official record, profit, and ROI by underlying market."
              labelHeader="Market"
              rows={selectedMarkets.map((row) => ({ label: row.market ?? 'Unknown', summary: row }))}
            />
          )}

          {isAdmin && unresolved.length > 0 && (
            <details className="panel unresolved-panel">
              <summary><span><strong>Unresolved player aliases</strong><small>{unresolved.length} names need verified identities. No identity is guessed.</small></span><span className="tag tag--amber">Manage</span></summary>
              <form className="alias-review-form" onSubmit={resolveSelectedAliases}>
                {aliasError && <p role="alert" className="validation-summary">{aliasError}</p>}
                <div className="alias-review-toolbar">
                  <label className="filter-check"><input type="checkbox" checked={selectedAliases.length === unresolved.length} onChange={(event) => setSelectedAliases(event.target.checked ? unresolved.map(({ originalName }) => originalName) : [])} /> Select all names</label>
                  <span>{selectedAliases.length} selected</span>
                </div>
                <div className="alias-review-list">
                  {unresolved.map(({ originalName, wagerCount }) => {
                    const affected = bets.filter((bet) => bet.originalPlayerName && normalizeAliasKey(bet.originalPlayerName) === normalizeAliasKey(originalName) && bet.market !== 'PARLAY')
                    return (
                      <div className="alias-review-row" key={originalName}>
                        <label className="filter-check"><input type="checkbox" checked={selectedAliases.includes(originalName)} onChange={(event) => setSelectedAliases((current) => event.target.checked ? [...current, originalName] : current.filter((alias) => alias !== originalName))} /><span><strong>{originalName}</strong><small>{wagerCount} wager{wagerCount === 1 ? '' : 's'} awaiting review</small></span></label>
                        <input
                          aria-label={`Canonical name for ${originalName}`}
                          value={canonicalNames[originalName] ?? ''}
                          onChange={(event) => setCanonicalNames((current) => ({ ...current, [originalName]: event.target.value }))}
                          placeholder="Verified canonical name"
                        />
                        <details className="alias-affected-details"><summary>Review affected wagers</summary><ul>{affected.map((bet) => <li key={bet.id}>{bet.date} · {bet.originalPick}</li>)}</ul></details>
                      </div>
                    )
                  })}
                </div>
                {selectedAliases.length > 0 && <div className="alias-resolution-preview"><strong>Before applying</strong>{selectedAliases.map((alias) => <span key={alias}>{alias} → {canonicalNames[alias]?.trim() || 'Enter verified name'} · {unresolved.find((item) => item.originalName === alias)?.wagerCount ?? 0} wagers</span>)}</div>}
                <button className="button button--primary" type="submit" disabled={!selectedAliases.length || selectedAliases.some((alias) => !canonicalNames[alias]?.trim())}>Apply selected mappings</button>
              </form>
            </details>
          )}
        </div>
      )}
    </>
  )
}
