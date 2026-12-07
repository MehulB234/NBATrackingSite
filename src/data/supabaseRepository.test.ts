import { describe, expect, it, vi } from 'vitest'
import type { SupabaseClient } from '@supabase/supabase-js'
import { historicalBets } from './historicalBets'
import { AdministratorAuthorizationError, ConcurrentCloudEditError, createSupabaseRepository } from './supabaseRepository'
import type { Bet } from '../types/bet'

type Row = Record<string, unknown>

class MemoryQuery {
  private readonly rows: Record<string, Row[]>
  private readonly table: string
  private operation: 'select' | 'insert' | 'upsert' | 'update' | 'delete' = 'select'
  private filters: Array<{ key: string; value: unknown }> = []
  private inFilters: Array<{ key: string; values: unknown[] }> = []
  private orders: Array<{ key: string; ascending: boolean }> = []
  private from = 0
  private to = Number.MAX_SAFE_INTEGER
  private single = false
  private payload: Row[] = []
  private patch: Row = {}
  private ignoreDuplicates = false
  private returning = false

  constructor(rows: Record<string, Row[]>, table: string) {
    this.rows = rows
    this.table = table
  }

  select(_columns?: string) { this.returning = true; return this }
  eq(key: string, value: unknown) { this.filters.push({ key, value }); return this }
  in(key: string, values: unknown[]) { this.inFilters.push({ key, values }); return this }
  order(key: string, options: { ascending: boolean }) { this.orders.push({ key, ascending: options.ascending }); return this }
  range(from: number, to: number) { this.from = from; this.to = to; return this }
  maybeSingle() { this.single = true; return this }
  insert(payload: Row[]) { this.operation = 'insert'; this.payload = payload; return this }
  upsert(payload: Row[], options?: { ignoreDuplicates?: boolean }) {
    this.operation = 'upsert'
    this.payload = payload
    this.ignoreDuplicates = options?.ignoreDuplicates ?? false
    return this
  }
  update(patch: Row) { this.operation = 'update'; this.patch = patch; return this }
  delete() { this.operation = 'delete'; return this }

  then<TResult1 = { data: unknown; error: null }, TResult2 = never>(
    onfulfilled?: ((value: { data: unknown; error: null }) => TResult1 | PromiseLike<TResult1>) | null,
    _onrejected?: ((reason: unknown) => TResult2 | PromiseLike<TResult2>) | null,
  ): Promise<TResult1 | TResult2> {
    return Promise.resolve(this.execute()).then(onfulfilled ?? undefined)
  }

  private matching(row: Row): boolean {
    return this.filters.every(({ key, value }) => row[key] === value) &&
      this.inFilters.every(({ key, values }) => values.includes(row[key]))
  }

  private execute(): { data: unknown; error: null } {
    const tableRows = this.rows[this.table] ?? (this.rows[this.table] = [])
    if (this.operation === 'insert' || this.operation === 'upsert') {
      const returned: Row[] = []
      for (const payloadRow of this.payload) {
        const key = this.table === 'wagers' ? 'id' : this.table === 'player_aliases' ? 'alias' : 'user_id'
        const existing = tableRows.find((row) => row.user_id === payloadRow.user_id && row[key] === payloadRow[key])
        if (existing) {
          if (this.operation === 'upsert' && !this.ignoreDuplicates) Object.assign(existing, payloadRow)
          if (!this.ignoreDuplicates) returned.push(existing)
          continue
        }
        const inserted = {
          ...payloadRow,
          created_at: '2026-01-01T00:00:00.000Z',
          updated_at: '2026-01-01T00:00:00.000Z',
        }
        tableRows.push(inserted)
        returned.push(inserted)
      }
      return { data: this.returning ? returned : null, error: null }
    }

    let matching = tableRows.filter((row) => this.matching(row))
    if (this.operation === 'update') {
      for (const row of matching) Object.assign(row, this.patch)
      return { data: this.returning ? (this.single ? matching[0] ?? null : matching) : null, error: null }
    }
    if (this.operation === 'delete') {
      this.rows[this.table] = tableRows.filter((row) => !this.matching(row))
      return { data: this.returning ? (this.single ? matching[0] ?? null : matching) : null, error: null }
    }
    for (const { key, ascending } of this.orders.toReversed()) {
      matching = matching.toSorted((left, right) => String(left[key]).localeCompare(String(right[key])) * (ascending ? 1 : -1))
    }
    const paged = matching.slice(this.from, this.to + 1)
    return { data: this.single ? paged[0] ?? null : paged, error: null }
  }
}

function toRow(bet: Bet, userId = 'user-1'): Row {
  return {
    user_id: userId,
    id: bet.id,
    date: bet.date,
    original_player_name: bet.originalPlayerName,
    canonical_player_name: bet.canonicalPlayerName,
    original_pick: bet.originalPick,
    market: bet.market,
    direction: bet.direction,
    line: bet.line,
    odds_american: bet.oddsAmerican,
    stake_units: bet.stakeUnits,
    result: bet.result,
    classification: bet.classification,
    is_dejuicer_parlay: bet.isDejuicerParlay,
    is_hook_loss: bet.isHookLoss,
    overnight: bet.overnight,
    collaborators: [...bet.collaborators],
    sportsbook: bet.sportsbook ?? null,
    notes: bet.notes ?? null,
    created_at: '2026-01-01T00:00:00.000Z',
    updated_at: '2026-01-01T00:00:00.000Z',
  }
}

function makeClient(seed: Record<string, Row[]> = {}) {
  const rows = structuredClone(seed)
  const rpc = vi.fn(async () => ({ data: true, error: null }))
  const client = {
    from: (table: string) => new MemoryQuery(rows, table),
    rpc,
  } as unknown as SupabaseClient
  return { client, rows, rpc }
}

describe('Supabase wager repository', () => {
  it('refuses private repository operations unless the database confirms administrator access', async () => {
    const { client, rpc } = makeClient()
    rpc.mockResolvedValue({ data: false, error: null })
    const repository = createSupabaseRepository(client)

    await expect(repository.loadWorkspace('user-1')).rejects.toThrow(AdministratorAuthorizationError)
  })

  it('maps database records and scopes paginated workspace reads by user ID', async () => {
    const bet = historicalBets[0]
    const { client, rows } = makeClient({
      wagers: [toRow(bet), toRow({ ...bet, id: 'foreign-row' }, 'another-user')],
      player_aliases: [{ user_id: 'user-1', alias: 'A1', canonical_name: 'Custom Alias' }],
      user_preferences: [{ user_id: 'user-1', theme: 'dark', migration_completed: true, updated_at: '2026-01-01T00:00:00.000Z' }],
    })
    const repository = createSupabaseRepository(client)

    const workspace = await repository.loadWorkspace('user-1')

    expect(workspace.bets).toHaveLength(1)
    expect(workspace.bets[0]).toMatchObject({
      id: bet.id,
      originalPlayerName: bet.originalPlayerName,
      originalPick: bet.originalPick,
      oddsAmerican: bet.oddsAmerican,
    })
    expect(workspace.playerAliases).toEqual({ A1: 'Custom Alias' })
    expect(workspace.theme).toBe('dark')
    expect(workspace.migrationCompleted).toBe(true)
    expect(rows.wagers).toHaveLength(2)
  })

  it('inserts, edits with optimistic version checks, and deletes only confirmed rows', async () => {
    const original = { ...historicalBets[0], id: 'repository-edit' }
    const { client, rows } = makeClient({ wagers: [toRow(original)] })
    const repository = createSupabaseRepository(client)
    await repository.loadWorkspace('user-1')

    const addition = { ...original, id: 'repository-addition', originalPick: 'Another pick' }
    await repository.insertBets('user-1', [addition])
    const loadedOriginal = (await repository.loadWorkspace('user-1')).bets[0]
    await repository.updateBet(
      'user-1',
      original.id,
      { ...original, result: 'loss', isHookLoss: true },
      loadedOriginal.updatedAt ?? '',
    )

    expect(rows.wagers.find((row) => row.id === original.id)?.result).toBe('loss')
    expect(rows.wagers.find((row) => row.id === original.id)?.user_id).toBe('user-1')
    expect(rows.wagers).toHaveLength(2)

    const loadedAddition = (await repository.loadWorkspace('user-1')).bets.find((bet) => bet.id === addition.id)
    if (!loadedAddition?.updatedAt) throw new Error('Inserted wager did not receive a cloud version.')
    await repository.deleteBets('user-1', [{ id: addition.id, updatedAt: loadedAddition.updatedAt }])
    expect(rows.wagers.map((row) => row.id)).toEqual([original.id])
  })

  it('refuses stale edits and leaves an existing same-ID migration row unchanged', async () => {
    const original = { ...historicalBets[0], id: 'stale-edit' }
    const { client, rows } = makeClient({ wagers: [toRow(original)] })
    const repository = createSupabaseRepository(client)
    const loaded = await repository.loadWorkspace('user-1')
    rows.wagers[0].updated_at = '2026-02-01T00:00:00.000Z'

    await expect(repository.updateBet(
      'user-1',
      original.id,
      { ...original, result: 'loss' },
      loaded.bets[0].updatedAt ?? '',
    ))
      .rejects.toBeInstanceOf(ConcurrentCloudEditError)

    const conflicting = { ...original, originalPick: 'Do not overwrite this cloud row' }
    await repository.insertMigrationBets('user-1', [conflicting])
    expect(rows.wagers[0].original_pick).toBe(original.originalPick)
  })

  it('refuses stale deletes, alias snapshots, and theme versions without overwriting newer values', async () => {
    const original = { ...historicalBets[0], id: 'stale-delete' }
    const { client, rows } = makeClient({
      wagers: [toRow(original)],
      player_aliases: [{ user_id: 'user-1', alias: 'A1', canonical_name: 'Newer Name' }],
      user_preferences: [{
        user_id: 'user-1',
        theme: 'dark',
        migration_completed: true,
        updated_at: '2026-02-01T00:00:00.000Z',
      }],
    })
    const repository = createSupabaseRepository(client)
    const loaded = await repository.loadWorkspace('user-1')
    const betVersion = loaded.bets[0].updatedAt
    if (!betVersion) throw new Error('Wager fixture does not have a cloud version.')
    rows.wagers[0].updated_at = '2026-03-01T00:00:00.000Z'
    rows.user_preferences[0].updated_at = '2026-03-01T00:00:00.000Z'

    await expect(repository.deleteBets('user-1', [{ id: original.id, updatedAt: betVersion }]))
      .rejects.toBeInstanceOf(ConcurrentCloudEditError)
    await expect(repository.savePlayerAliases(
      'user-1',
      { A1: 'Stale Name' },
      false,
      { A1: 'Old Name' },
    )).rejects.toBeInstanceOf(ConcurrentCloudEditError)
    await expect(repository.saveTheme('user-1', 'light', loaded.preferenceUpdatedAt))
      .rejects.toBeInstanceOf(ConcurrentCloudEditError)

    expect(rows.wagers).toHaveLength(1)
    expect(rows.player_aliases[0].canonical_name).toBe('Newer Name')
    expect(rows.user_preferences[0].theme).toBe('dark')
  })

  it('refuses a backup replacement previewed against a stale cloud snapshot', async () => {
    const original = { ...historicalBets[0], id: 'preview-stale-replace' }
    const { client, rows } = makeClient({ wagers: [toRow(original)] })
    const repository = createSupabaseRepository(client)
    const snapshot = await repository.loadWorkspace('user-1')
    rows.wagers[0].updated_at = '2026-03-01T00:00:00.000Z'

    await expect(repository.restoreBackup(
      'user-1',
      { bets: [], playerAliases: {}, theme: 'light' },
      'replace',
      true,
      snapshot,
    )).rejects.toThrow(/changed after the backup preview/)

    expect(rows.wagers).toHaveLength(1)
  })
})
