import { describe, expect, it, vi } from 'vitest'
import type { SupabaseClient } from '@supabase/supabase-js'
import { createPublicBetRepository, PublicRepositoryError } from './publicBetRepository'

function row(id: string, result = 'pending') {
  return {
    id,
    date: '2026-12-06',
    original_player_name: 'Jalen Brunson',
    canonical_player_name: 'Jalen Brunson',
    original_pick: 'Jalen Brunson over 25.5 points',
    market: 'PTS',
    direction: 'over',
    line: 25.5,
    odds_american: -115,
    stake_units: 1,
    result,
    classification: 'official',
    is_dejuicer_parlay: false,
    is_hook_loss: false,
    overnight: true,
    collaborators: ['A1'],
    sportsbook: 'Test Sportsbook',
  }
}

function makeClient(rpc: ReturnType<typeof vi.fn>) {
  return {
    rpc,
    from: vi.fn(() => { throw new Error('Public repository must not query private tables.') }),
  } as unknown as SupabaseClient
}

describe('public wager repository', () => {
  it('uses the public RPC only and maps pending wagers without private fields', async () => {
    const rpc = vi.fn().mockResolvedValue({ data: [{ wager: row('public-pending') }], error: null })
    const repository = createPublicBetRepository(makeClient(rpc))

    const wagers = await repository.loadPublicBets()

    expect(rpc).toHaveBeenCalledWith('public_wagers_page', { p_limit: 500, p_offset: 0 })
    expect(wagers[0]).toMatchObject({ id: 'public-pending', result: 'pending', collaborators: ['A1'] })
    expect(Object.keys(wagers[0]).sort()).toEqual([
      'canonicalPlayerName', 'classification', 'collaborators', 'date', 'direction',
      'id', 'isDejuicerParlay', 'isHookLoss', 'line', 'market', 'oddsAmerican',
      'originalPick', 'originalPlayerName', 'overnight', 'result', 'sportsbook', 'stakeUnits',
    ].sort())
    expect('notes' in wagers[0]).toBe(false)
    expect('userId' in wagers[0]).toBe(false)
  })

  it('paginates until the public interface returns a short page', async () => {
    const firstPage = Array.from({ length: 500 }, (_, index) => ({ wager: row(`public-${index}`) }))
    const rpc = vi.fn()
      .mockResolvedValueOnce({ data: firstPage, error: null })
      .mockResolvedValueOnce({ data: [{ wager: row('public-500', 'win') }], error: null })
    const repository = createPublicBetRepository(makeClient(rpc))

    const wagers = await repository.loadPublicBets()

    expect(wagers).toHaveLength(501)
    expect(rpc).toHaveBeenNthCalledWith(2, 'public_wagers_page', { p_limit: 500, p_offset: 500 })
  })

  it('rejects private or unapproved fields instead of mapping them to public data', async () => {
    const withNotes = { ...row('private-field'), notes: 'private admin note' }
    const rpc = vi.fn().mockResolvedValue({ data: [{ wager: withNotes }], error: null })
    const repository = createPublicBetRepository(makeClient(rpc))

    await expect(repository.loadPublicBets()).rejects.toThrow(/non-public field: notes/)
  })

  it('rejects malformed or duplicate wager rows and surfaces RPC errors', async () => {
    const malformedRpc = vi.fn().mockResolvedValue({ data: [{ wager: { ...row('bad'), odds_american: 'bad' } }], error: null })
    await expect(createPublicBetRepository(makeClient(malformedRpc)).loadPublicBets())
      .rejects.toThrow(PublicRepositoryError)

    const duplicateRpc = vi.fn()
      .mockResolvedValueOnce({ data: Array.from({ length: 500 }, () => ({ wager: row('same-id') })), error: null })
      .mockResolvedValueOnce({ data: [{ wager: row('same-id') }], error: null })
    await expect(createPublicBetRepository(makeClient(duplicateRpc)).loadPublicBets())
      .rejects.toThrow(/duplicate wager IDs/)

    const failedRpc = vi.fn().mockResolvedValue({ data: null, error: { message: 'RPC denied' } })
    await expect(createPublicBetRepository(makeClient(failedRpc)).loadPublicBets())
      .rejects.toThrow(/RPC denied/)
  })
})
