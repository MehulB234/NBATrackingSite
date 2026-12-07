import { useState, type ChangeEvent, type ReactNode } from 'react'
import { AlertTriangle, Check, FileText, Upload, X } from 'lucide-react'
import { BET_CLASSIFICATIONS, BET_DIRECTIONS, BET_MARKETS, BET_RESULTS } from '../types/bet'
import type { Bet, BetClassification, BetDirection, BetResult, NewBet } from '../types/bet'
import type { PlayerAliasMap } from '../data/playerAliases'
import { parseDailyRecap } from '../utils/bulkImport'
import type { BulkImportRow } from '../utils/bulkImport'
import { findDuplicateBetIds } from '../utils/dataManagement'
import { validateNewBet } from '../utils/betValidation'

function listCollaborators(value: string): string[] {
  const seen = new Set<string>()
  return value.split(',').map((name) => name.trim()).filter((name) => {
    const key = name.toLocaleLowerCase()
    if (!key || seen.has(key)) return false
    seen.add(key)
    return true
  })
}

function updateWager(rows: BulkImportRow[], rowId: string, change: Partial<NewBet>): BulkImportRow[] {
  return rows.map((row) => row.rowId === rowId
    ? { ...row, included: false, wager: { ...row.wager, ...change } }
    : row)
}

function PreviewField({ label, children }: { label: string; children: ReactNode }) {
  return <label className="form-field bulk-preview-field"><span>{label}</span>{children}</label>
}

export function BulkWagerImport({
  existingBets,
  aliases,
  onImport,
}: {
  existingBets: readonly Bet[]
  aliases: PlayerAliasMap
  onImport: (wagers: NewBet[]) => void | Promise<void>
}) {
  const [recap, setRecap] = useState('')
  const [year, setYear] = useState(() => new Date().getFullYear())
  const [rows, setRows] = useState<BulkImportRow[]>([])
  const [parsed, setParsed] = useState(false)
  const [message, setMessage] = useState('')

  function parse() {
    setRows(parseDailyRecap(recap, { year, aliases, existingBets }))
    setParsed(true)
    setMessage('')
  }

  async function importSelected() {
    const ready = rows.filter((row, index) => {
      const previousRows = rows.slice(0, index).map((previous) => ({ ...previous.wager, id: previous.rowId }))
      const duplicateIds = findDuplicateBetIds(row.wager, [...existingBets, ...previousRows])
      return row.included && validateNewBet(row.wager).length === 0 &&
        (duplicateIds.length === 0 || row.included)
    })
    if (!ready.length) {
      setMessage('Select at least one valid wager to import. Resolve validation errors first.')
      return
    }
    try {
      await onImport(ready.map((row) => row.wager))
      setMessage(`${ready.length} wager${ready.length === 1 ? '' : 's'} imported successfully.`)
      setRows([])
      setRecap('')
      setParsed(false)
    } catch (caught) {
      setMessage(caught instanceof Error ? `Import failed: ${caught.message}` : 'Import failed. No success was confirmed; retry when synchronization is available.')
    }
  }

  function clear() {
    setRows([])
    setRecap('')
    setParsed(false)
    setMessage('')
  }

  function setTextField(rowId: string, field: 'originalPick' | 'date' | 'originalPlayerName' | 'canonicalPlayerName' | 'sportsbook' | 'notes', value: string) {
    setRows((current) => updateWager(current, rowId, {
      [field]: field === 'originalPlayerName' || field === 'canonicalPlayerName' || field === 'sportsbook' || field === 'notes'
        ? value.trim() ? value : null
        : value,
    }))
  }

  function handleFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]
    if (!file) return
    void file.text().then(setRecap).catch((error: unknown) => {
      setMessage(error instanceof Error ? `Could not read the file: ${error.message}` : 'Could not read the selected file.')
    })
    event.target.value = ''
  }

  const rowDuplicates = rows.map((row, index) => findDuplicateBetIds(
    row.wager,
    [...existingBets, ...rows.slice(0, index).map((previous) => ({ ...previous.wager, id: previous.rowId }))],
  ))
  const readyCount = rows.filter((row, index) => row.included && validateNewBet(row.wager).length === 0 && (rowDuplicates[index].length === 0 || row.included)).length
  const invalidCount = rows.filter((row) => validateNewBet(row.wager).length > 0).length
  const reviewCount = rows.filter((row) => row.warnings.length > 0).length
  const duplicateCount = rowDuplicates.filter((duplicates) => duplicates.length > 0).length

  return (
    <div className="bulk-import-stack">
      <section className="panel bulk-source-panel">
        <div className="panel-heading">
          <div><h2>Paste daily recap</h2><p>Dates and wager details are parsed locally. Every line appears in the preview for review.</p></div>
          <label className="button button--secondary bulk-file-button"><Upload size={15} /> Load text file<input type="file" accept=".txt,text/plain" onChange={handleFile} /></label>
        </div>
        <div className="form-row bulk-source-options">
          <label className="form-field"><span>Starting year</span><input aria-label="Starting year" type="number" min="2000" max="2100" value={year} onChange={(event) => setYear(Number(event.target.value))} /></label>
          <p>Month rollover is handled in the order of date sections (December to January advances the year).</p>
        </div>
        <label className="form-field"><span>Daily recap text</span><textarea rows={12} value={recap} onChange={(event) => setRecap(event.target.value)} placeholder={'Paste a date heading followed by your wager lines here.'} /></label>
        <div className="form-actions"><p><FileText size={15} /> No wager is saved until you confirm the preview.</p><button type="button" className="button button--primary" disabled={!recap.trim()} onClick={parse}>Parse recap</button></div>
      </section>

      {message && <div className="form-success" role="status"><Check size={16} /> {message}</div>}
      {parsed && (
        <section className="bulk-preview-section">
          <div className="section-heading">
            <div><h2>Import preview</h2><p>{rows.length} lines · {readyCount} selected and valid · {invalidCount} need correction · {reviewCount} require review · {duplicateCount} potential duplicates</p></div>
            <div className="button-row"><button type="button" className="button button--secondary" onClick={clear}><X size={15} /> Cancel import</button><button type="button" className="button button--primary" disabled={!readyCount} onClick={importSelected}>Confirm import ({readyCount})</button></div>
          </div>
          {rows.length === 0 ? <div className="panel"><p>No wager lines were found. Add or paste wager lines and parse again.</p></div> : rows.map((row, index) => {
            const errors = validateNewBet(row.wager)
            const duplicateIds = rowDuplicates[index]
            const isReady = errors.length === 0
            return (
              <article className={`panel bulk-preview-card${errors.length ? ' bulk-preview-card--invalid' : ''}`} key={row.rowId}>
                <div className="bulk-preview-card__header">
                  <label className="filter-check">
                    <input type="checkbox" checked={row.included && isReady && (duplicateIds.length === 0 || row.included)} disabled={!isReady}
                      onChange={(event) => setRows((current) => current.map((item) => item.rowId === row.rowId ? { ...item, included: event.target.checked } : item))} />
                    {duplicateIds.length ? 'Include despite duplicate' : 'Import this wager'}
                  </label>
                  <span className={`tag ${errors.length ? 'tag--red' : row.warnings.length || duplicateIds.length ? 'tag--amber' : 'tag--green'}`}>
                    {errors.length ? 'Needs correction' : row.warnings.length || duplicateIds.length ? 'Review' : 'Ready'}
                  </span>
                </div>
                <details className="bulk-source-line"><summary>Original source line</summary><code>{row.sourceLine}</code></details>
                <div className="bulk-preview-grid">
                  <PreviewField label="Date"><input type="date" value={row.wager.date} onChange={(event) => setTextField(row.rowId, 'date', event.target.value)} /></PreviewField>
                  <PreviewField label="Original player"><input value={row.wager.originalPlayerName ?? ''} onChange={(event) => setTextField(row.rowId, 'originalPlayerName', event.target.value)} /></PreviewField>
                  <PreviewField label="Canonical player"><input value={row.wager.canonicalPlayerName ?? ''} onChange={(event) => setTextField(row.rowId, 'canonicalPlayerName', event.target.value)} placeholder="Leave blank if unresolved" /></PreviewField>
                  <PreviewField label="Original pick"><input value={row.wager.originalPick} onChange={(event) => setTextField(row.rowId, 'originalPick', event.target.value)} /></PreviewField>
                  <PreviewField label="Market"><select value={row.wager.market ?? ''} onChange={(event) => setRows((current) => updateWager(current, row.rowId, { market: BET_MARKETS.find((market) => market === event.target.value) ?? null }))}><option value="">Unknown</option>{BET_MARKETS.map((market) => <option key={market}>{market}</option>)}</select></PreviewField>
                  <PreviewField label="Direction"><select value={row.wager.direction} onChange={(event) => setRows((current) => updateWager(current, row.rowId, { direction: event.target.value as BetDirection }))}>{BET_DIRECTIONS.map((direction) => <option key={direction} value={direction}>{direction === 'not_applicable' ? 'Not applicable' : direction}</option>)}</select></PreviewField>
                  <PreviewField label="Line"><input type="number" step="any" value={row.wager.line ?? ''} onChange={(event) => setRows((current) => updateWager(current, row.rowId, { line: event.target.value ? Number(event.target.value) : null }))} /></PreviewField>
                  <PreviewField label="American odds"><input type="number" step="1" value={row.wager.oddsAmerican} onChange={(event) => setRows((current) => updateWager(current, row.rowId, { oddsAmerican: Number(event.target.value) }))} /></PreviewField>
                  <PreviewField label="Stake (units)"><input type="number" min="0" step="any" value={row.wager.stakeUnits} onChange={(event) => setRows((current) => updateWager(current, row.rowId, { stakeUnits: Number(event.target.value) }))} /></PreviewField>
                  <PreviewField label="Result"><select value={row.wager.result} onChange={(event) => setRows((current) => updateWager(current, row.rowId, { result: event.target.value as BetResult, isHookLoss: event.target.value === 'loss' && row.wager.isHookLoss }))}>{BET_RESULTS.map((result) => <option key={result}>{result}</option>)}</select></PreviewField>
                  <PreviewField label="Classification"><select value={row.wager.classification} onChange={(event) => setRows((current) => updateWager(current, row.rowId, { classification: event.target.value as BetClassification }))}>{BET_CLASSIFICATIONS.map((classification) => <option key={classification}>{classification}</option>)}</select></PreviewField>
                  <PreviewField label="Collaborators"><input value={row.wager.collaborators.join(', ')} onChange={(event) => setRows((current) => updateWager(current, row.rowId, { collaborators: listCollaborators(event.target.value) }))} placeholder="A1, Gally" /></PreviewField>
                  <PreviewField label="Sportsbook"><input value={row.wager.sportsbook ?? ''} onChange={(event) => setTextField(row.rowId, 'sportsbook', event.target.value)} /></PreviewField>
                  <PreviewField label="Notes"><input value={row.wager.notes ?? ''} onChange={(event) => setTextField(row.rowId, 'notes', event.target.value)} /></PreviewField>
                </div>
                <div className="bet-flags bulk-preview-flags">
                  <label className="filter-check"><input type="checkbox" checked={row.wager.overnight} onChange={(event) => setRows((current) => updateWager(current, row.rowId, { overnight: event.target.checked }))} /> Overnight</label>
                  <label className="filter-check"><input type="checkbox" checked={row.wager.isDejuicerParlay} onChange={(event) => setRows((current) => updateWager(current, row.rowId, { isDejuicerParlay: event.target.checked }))} /> Dejuicer parlay</label>
                  <label className="filter-check"><input type="checkbox" checked={row.wager.isHookLoss} onChange={(event) => setRows((current) => updateWager(current, row.rowId, { isHookLoss: event.target.checked, result: event.target.checked ? 'loss' : row.wager.result }))} /> Hook loss</label>
                </div>
                {(errors.length > 0 || row.warnings.length > 0 || duplicateIds.length > 0) && (
                  <div className="bulk-row-messages">
                    {errors.map((error) => <p className="bulk-error" key={error}><AlertTriangle size={14} /> {error}</p>)}
                    {row.warnings.map((warning) => <p className="bulk-warning" key={warning}><AlertTriangle size={14} /> {warning}</p>)}
                    {duplicateIds.length > 0 && <p className="bulk-warning"><AlertTriangle size={14} /> Similar to existing or preview wager{duplicateIds.length === 1 ? '' : 's'} {duplicateIds.join(', ')}. Confirm explicitly to import a legitimate repeat.</p>}
                  </div>
                )}
              </article>
            )
          })}
        </section>
      )}
    </div>
  )
}
