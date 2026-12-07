import { useMemo, useState } from 'react'
import { Link, useOutletContext } from 'react-router-dom'
import { ChevronLeft, ChevronRight, Download, Pencil, Plus, Trash2 } from 'lucide-react'
import { EmptyState } from '../components/EmptyState'
import { PageHeading } from '../components/PageHeading'
import type { DashboardPageContext } from '../components/DashboardLayout'
import type { VersionedBetId } from '../data/supabaseRepository'
import { WagerForm } from '../components/WagerForm'
import { wagerToFormValue } from '../utils/wagerForm'
import { betsToCsv, downloadTextFile } from '../utils/dataManagement'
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

function WagerMobileCard({
  bet,
  selected,
  onSelect,
  onEdit,
  onDelete,
  isAdmin,
}: {
  bet: Bet
  selected: boolean
  isAdmin: boolean
  onSelect: (id: string, selected: boolean) => void
  onEdit: (bet: Bet) => void
  onDelete: (bet: Bet) => void
}) {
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
        {isAdmin && <div><span>Notes</span><strong>{bet.notes ?? '—'}</strong></div>}
      </details>
      {isAdmin && <div className="ledger-card__actions">
        <label className="filter-check"><input type="checkbox" checked={selected} onChange={(event) => onSelect(bet.id, event.target.checked)} /> Select</label>
        <button type="button" className="button button--secondary" onClick={() => onEdit(bet)}><Pencil size={14} /> Edit</button>
        <button type="button" className="button button--danger" onClick={() => onDelete(bet)}><Trash2 size={14} /> Delete</button>
      </div>}
    </article>
  )
}

export function BetHistoryPage() {
  const { bets, playerAliases, isAdmin, onUpdateBet, onDeleteBets } = useOutletContext<DashboardPageContext>()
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
  const [selectedIds, setSelectedIds] = useState<string[]>([])
  const [editingBet, setEditingBet] = useState<Bet | null>(null)
  const [actionMessage, setActionMessage] = useState('')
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
  const allPageSelected = pageBets.length > 0 && pageBets.every((bet) => selectedIds.includes(bet.id))

  function selectBet(id: string, selected: boolean) {
    setSelectedIds((current) => selected
      ? current.includes(id) ? current : [...current, id]
      : current.filter((selectedId) => selectedId !== id))
  }

  async function deleteOne(bet: Bet) {
    if (!isAdmin || !onDeleteBets) return
    if (!window.confirm(`Delete this wager from ${new Date(`${bet.date}T12:00:00`).toLocaleDateString()}? This cannot be undone.`)) return
    if (!bet.updatedAt) {
      setActionMessage('Delete unavailable: refresh the wager list to load its cloud version.')
      return
    }
    try {
      await onDeleteBets([{ id: bet.id, updatedAt: bet.updatedAt }])
      setSelectedIds((current) => current.filter((id) => id !== bet.id))
      setActionMessage('Wager deleted and confirmed by Supabase.')
    } catch (caught) {
      setActionMessage(caught instanceof Error ? `Delete failed: ${caught.message}` : 'Delete was not confirmed. Retry when synchronization is available.')
    }
  }

  async function deleteSelected() {
    if (!isAdmin || !onDeleteBets || !selectedIds.length) return
    if (!window.confirm(`Delete ${selectedIds.length} selected wager${selectedIds.length === 1 ? '' : 's'}? This cannot be undone.`)) return
    const selected: VersionedBetId[] = []
    for (const id of selectedIds) {
      const bet = bets.find((item) => item.id === id)
      if (!bet?.updatedAt) {
        setActionMessage(`Delete unavailable for wager ${id}: refresh the wager list to load its cloud version.`)
        return
      }
      selected.push({ id, updatedAt: bet.updatedAt })
    }
    try {
      await onDeleteBets(selected)
      setSelectedIds([])
      setActionMessage('Selected wagers deleted and confirmed by Supabase.')
    } catch (caught) {
      setActionMessage(caught instanceof Error ? `Bulk delete failed: ${caught.message}` : 'Bulk delete was not confirmed. Retry when synchronization is available.')
      setSelectedIds([])
    }
  }

  async function saveEdit(wager: import('../types/bet').NewBet) {
    if (!isAdmin || !onUpdateBet || !editingBet) return
    if (!editingBet.updatedAt) {
      setActionMessage('Update unavailable: refresh the wager list to load its cloud version.')
      return
    }
    try {
      await onUpdateBet(editingBet.id, wager, editingBet.updatedAt)
      setEditingBet(null)
      setActionMessage('Wager updated and confirmed by Supabase.')
    } catch (caught) {
      setActionMessage(caught instanceof Error ? `Update failed: ${caught.message}` : 'Update was not confirmed. Retry when synchronization is available.')
      throw caught
    }
  }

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
        action={isAdmin ? <Link className="button button--primary" to="/add"><Plus size={17} /> Add wager</Link> : undefined}
      />
      <section className="panel ledger-panel">
        <div className="panel-heading">
          <div><h2>All wagers</h2><p>{filteredBets.length === 0 ? 'No wagers found' : `Showing ${currentPage * pageSize + 1}–${Math.min((currentPage + 1) * pageSize, filteredBets.length)} of ${filteredBets.length}`}</p></div>
          <div className="ledger-toolbar-actions">
            <label className="page-size"><span>Rows</span><select value={pageSize} onChange={(event) => { setPageSize(Number(event.target.value)); setPage(0) }}><option value={10}>10</option><option value={15}>15</option><option value={25}>25</option></select></label>
            {isAdmin && <button type="button" className="button button--secondary" disabled={!filteredBets.length} onClick={() => downloadTextFile('courtside-iq-filtered-wagers.csv', betsToCsv(filteredBets), 'text/csv;charset=utf-8')}><Download size={15} /> Export filtered CSV</button>}
            {isAdmin && <button type="button" className="button button--danger" disabled={!selectedIds.length} onClick={deleteSelected}><Trash2 size={15} /> Delete selected ({selectedIds.length})</button>}
          </div>
        </div>
        {actionMessage && <div className="form-success" role="status">{actionMessage}</div>}
        <details className="history-filter-details" open>
          <summary>Filters{hasFilters ? ' · active' : ''}</summary>
          <div className="history-filters">
          <label className="form-field history-search"><span>Search wagers</span><input type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder={isAdmin ? 'Player, pick, sportsbook, notes…' : 'Player, pick, sportsbook…'} /></label>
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
        </details>

        {pageBets.length === 0 ? <EmptyState title={bets.length === 0 ? 'No wagers in your history' : 'No wagers match these filters'} description="Adjust or clear the filters to see more results." /> : (
          <>
            <div className="ledger-desktop table-scroll">
              <table className="bet-table ledger-table">
                <thead><tr>
                  {isAdmin && <th><input type="checkbox" aria-label="Select all wagers on this page" checked={allPageSelected} onChange={(event) => {
                    if (event.target.checked) setSelectedIds((current) => [...new Set([...current, ...pageBets.map((bet) => bet.id)])])
                    else setSelectedIds((current) => current.filter((id) => !pageBets.some((bet) => bet.id === id)))
                  }} /></th>}
                  {sortHeading('Date', 'date')}{sortHeading('Player / pick', 'player')}{sortHeading('Market', 'market')}
                  {sortHeading('Type', 'classification')}{sortHeading('Odds / stake', 'odds')}{sortHeading('Result', 'result')}
                  {sortHeading('Net profit', 'profit')}{isAdmin && <th>Actions</th>}
                </tr></thead>
                <tbody>
                  {pageBets.map((bet) => {
                    const profit = wagerProfit(bet)
                    return (
                      <tr key={bet.id}>
                        {isAdmin && <td><input type="checkbox" aria-label={`Select wager ${bet.id}`} checked={selectedIds.includes(bet.id)} onChange={(event) => selectBet(bet.id, event.target.checked)} /></td>}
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
                        {isAdmin && <td><div className="table-actions"><button type="button" className="icon-button" aria-label={`Edit wager ${bet.id}`} onClick={() => setEditingBet(bet)}><Pencil size={15} /></button><button type="button" className="icon-button icon-button--danger" aria-label={`Delete wager ${bet.id}`} onClick={() => deleteOne(bet)}><Trash2 size={15} /></button></div></td>}
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
            <div className="ledger-mobile">
              {pageBets.map((bet) => <WagerMobileCard bet={bet} key={bet.id} isAdmin={isAdmin} selected={selectedIds.includes(bet.id)} onSelect={selectBet} onEdit={setEditingBet} onDelete={deleteOne} />)}
            </div>
            <div className="pagination">
              <span>Page {currentPage + 1} of {pageCount}</span>
              <div><button type="button" className="icon-button" aria-label="Previous page" disabled={currentPage === 0} onClick={() => setPage(currentPage - 1)}><ChevronLeft size={17} /></button>
                <button type="button" className="icon-button" aria-label="Next page" disabled={currentPage >= pageCount - 1} onClick={() => setPage(currentPage + 1)}><ChevronRight size={17} /></button></div>
            </div>
          </>
        )}
      </section>
      {isAdmin && editingBet && (
        <div className="dialog-scrim">
          <section className="panel wager-edit-dialog" role="dialog" aria-modal="true" aria-labelledby="edit-wager-heading">
            <div className="panel-heading"><div><h2 id="edit-wager-heading">Edit wager</h2><p>ID {editingBet.id} is preserved when you save.</p></div><button type="button" className="icon-button" aria-label="Close edit wager" onClick={() => setEditingBet(null)}>×</button></div>
            <WagerForm
              initialValue={wagerToFormValue(editingBet)}
              aliases={playerAliases}
              existingBets={bets.filter((bet) => bet.id !== editingBet.id)}
              submitLabel="Save changes"
              onSubmit={saveEdit}
              onCancel={() => setEditingBet(null)}
            />
          </section>
        </div>
      )}
    </>
  )
}
