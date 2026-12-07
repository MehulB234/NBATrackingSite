import type { SupabaseClient } from '@supabase/supabase-js'
import type { Bet, NewBet } from '../types/bet'
import { BET_CLASSIFICATIONS, BET_DIRECTIONS, BET_MARKETS, BET_RESULTS } from '../types/bet'
import type { PlayerAliasMap } from './playerAliases'
import type { ThemePreference } from './appData'
import { calculateSeasonSummary } from '../utils/analytics'
import { validateNewBet } from '../utils/betValidation'
import { betFingerprint, planBackupRestore } from '../utils/dataManagement'
import type { BackupData } from '../utils/dataManagement'
import { normalizeAliasKey } from './playerAliases'

const wagerColumns = [
  'id', 'date', 'original_player_name', 'canonical_player_name', 'original_pick', 'market',
  'direction', 'line', 'odds_american', 'stake_units', 'result', 'classification',
  'is_dejuicer_parlay', 'is_hook_loss', 'overnight', 'collaborators', 'sportsbook',
  'notes', 'created_at', 'updated_at',
].join(',')

const pageSize = 500
const writeBatchSize = 100

export interface CloudWorkspace {
  bets: Bet[]
  playerAliases: PlayerAliasMap
  theme: ThemePreference
  preferenceUpdatedAt: string | null
  migrationCompleted: boolean
}

export type BackupRestoreSnapshot = Pick<
  CloudWorkspace,
  'bets' | 'playerAliases' | 'theme' | 'preferenceUpdatedAt'
>

export interface VersionedBetId {
  id: string
  updatedAt: string
}

export class CloudRepositoryError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'CloudRepositoryError'
  }
}

export class ConcurrentCloudEditError extends CloudRepositoryError {
  constructor(message: string) {
    super(message)
    this.name = 'ConcurrentCloudEditError'
  }
}

export class AdministratorAuthorizationError extends CloudRepositoryError {
  constructor(message: string) {
    super(message)
    this.name = 'AdministratorAuthorizationError'
  }
}

type CloudRecord = Record<string, unknown>

function isRecord(value: unknown): value is CloudRecord {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function requiredString(row: CloudRecord, field: string): string {
  const value = row[field]
  if (typeof value !== 'string') throw new CloudRepositoryError(`Cloud record has an invalid ${field} field.`)
  return value
}

function nullableString(row: CloudRecord, field: string): string | null {
  const value = row[field]
  if (value === null || value === undefined) return null
  if (typeof value !== 'string') throw new CloudRepositoryError(`Cloud record has an invalid ${field} field.`)
  return value
}

function nullableNumber(row: CloudRecord, field: string): number | null {
  const value = row[field]
  if (value === null || value === undefined) return null
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    throw new CloudRepositoryError(`Cloud record has an invalid ${field} field.`)
  }
  return value
}

function requiredNumber(row: CloudRecord, field: string): number {
  const value = row[field]
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    throw new CloudRepositoryError(`Cloud record has an invalid ${field} field.`)
  }
  return value
}

function rowToBet(value: unknown): Bet {
  if (!isRecord(value)) throw new CloudRepositoryError('Supabase returned a malformed wager row.')
  const market = nullableString(value, 'market')
  const direction = requiredString(value, 'direction')
  const result = requiredString(value, 'result')
  const classification = requiredString(value, 'classification')
  const collaborators = value.collaborators
  const isDejuicerParlay = value.is_dejuicer_parlay
  const isHookLoss = value.is_hook_loss
  const overnight = value.overnight
  const sportsbook = nullableString(value, 'sportsbook')
  const notes = nullableString(value, 'notes')
  if ((market !== null && !BET_MARKETS.includes(market as (typeof BET_MARKETS)[number])) ||
      !BET_DIRECTIONS.includes(direction as (typeof BET_DIRECTIONS)[number]) ||
      !BET_RESULTS.includes(result as (typeof BET_RESULTS)[number]) ||
      !BET_CLASSIFICATIONS.includes(classification as (typeof BET_CLASSIFICATIONS)[number]) ||
      !Array.isArray(collaborators) || !collaborators.every((name) => typeof name === 'string') ||
      typeof isDejuicerParlay !== 'boolean' || typeof isHookLoss !== 'boolean' || typeof overnight !== 'boolean') {
    throw new CloudRepositoryError('Supabase returned a wager with unsupported field values.')
  }

  const bet: Bet = {
    id: requiredString(value, 'id'),
    updatedAt: requiredString(value, 'updated_at'),
    date: requiredString(value, 'date'),
    originalPlayerName: nullableString(value, 'original_player_name'),
    canonicalPlayerName: nullableString(value, 'canonical_player_name'),
    originalPick: requiredString(value, 'original_pick'),
    market: market as Bet['market'],
    direction: direction as Bet['direction'],
    line: nullableNumber(value, 'line'),
    oddsAmerican: requiredNumber(value, 'odds_american'),
    stakeUnits: requiredNumber(value, 'stake_units'),
    result: result as Bet['result'],
    classification: classification as Bet['classification'],
    isDejuicerParlay,
    isHookLoss,
    overnight,
    collaborators,
    ...(sportsbook !== null ? { sportsbook } : {}),
    ...(notes !== null ? { notes } : {}),
  }
  if (Number.isNaN(Date.parse(bet.updatedAt ?? ''))) {
    throw new CloudRepositoryError(`Wager ${bet.id} has no valid cloud version for safe editing.`)
  }
  const errors = validateNewBet(bet)
  if (errors.length) throw new CloudRepositoryError(`Invalid cloud wager ${bet.id}: ${errors.join(' ')}`)
  return bet
}

function betToRow(userId: string, bet: Bet): CloudRecord {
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
  }
}

function validateBets(bets: readonly Bet[]): void {
  calculateSeasonSummary(bets)
  for (const bet of bets) {
    const errors = validateNewBet(bet)
    if (errors.length) throw new CloudRepositoryError(`Invalid wager ${bet.id}: ${errors.join(' ')}`)
  }
}

function validateAliases(aliases: PlayerAliasMap): void {
  const normalizedKeys = new Set<string>()
  for (const [alias, canonicalName] of Object.entries(aliases)) {
    if (!alias.trim() || !canonicalName.trim()) {
      throw new CloudRepositoryError('Player aliases must contain non-empty alias and canonical names.')
    }
    const key = normalizeAliasKey(alias)
    if (normalizedKeys.has(key)) {
      throw new CloudRepositoryError(`Player alias "${alias}" duplicates another alias with different capitalization.`)
    }
    normalizedKeys.add(key)
  }
}

function aliasesMatch(left: PlayerAliasMap, right: PlayerAliasMap): boolean {
  const normalize = (aliases: PlayerAliasMap) => Object.entries(aliases)
    .map(([alias, canonicalName]) => [normalizeAliasKey(alias), canonicalName] as const)
    .sort(([leftKey], [rightKey]) => leftKey.localeCompare(rightKey))
  const leftEntries = normalize(left)
  const rightEntries = normalize(right)
  return leftEntries.length === rightEntries.length &&
    leftEntries.every(([key, value], index) => key === rightEntries[index][0] && value === rightEntries[index][1])
}

function requireUserId(userId: string): void {
  if (!userId.trim()) throw new CloudRepositoryError('An authenticated user is required for cloud data operations.')
}

function requireSuccess(error: { message: string } | null): void {
  if (error) throw new CloudRepositoryError(`Supabase request failed: ${error.message}`)
}

function recordArray(value: unknown): CloudRecord[] {
  if (!Array.isArray(value) || !value.every(isRecord)) {
    throw new CloudRepositoryError('Supabase returned an invalid response format.')
  }
  return value
}

export function createSupabaseRepository(client: SupabaseClient) {
  async function assertAdministrator(): Promise<void> {
    const { data, error } = await client.rpc('is_courtside_admin')
    if (error) {
      throw new AdministratorAuthorizationError(`Administrator access could not be verified: ${error.message}`)
    }
    if (data !== true) throw new AdministratorAuthorizationError('This account is not authorized to manage Mehul 26/27 NBA Tracker data.')
  }

  async function loadBets(userId: string): Promise<Bet[]> {
    const bets: Bet[] = []
    for (let from = 0; ; from += pageSize) {
      const { data, error } = await client
        .from('wagers')
        .select(wagerColumns)
        .eq('user_id', userId)
        .order('date', { ascending: true })
        .order('id', { ascending: true })
        .range(from, from + pageSize - 1)
      requireSuccess(error)
      const rows = recordArray(data)
      for (const row of rows) {
        const bet = rowToBet(row)
        bets.push(bet)
      }
      if (rows.length < pageSize) break
    }
    validateBets(bets)
    return bets
  }

  async function loadAliases(userId: string): Promise<PlayerAliasMap> {
    const { data, error } = await client
      .from('player_aliases')
      .select('alias,canonical_name')
      .eq('user_id', userId)
      .order('alias', { ascending: true })
    requireSuccess(error)
    const aliases: Record<string, string> = {}
    for (const row of recordArray(data)) {
      const alias = requiredString(row, 'alias')
      const canonicalName = requiredString(row, 'canonical_name')
      if (!alias.trim() || !canonicalName.trim()) {
        throw new CloudRepositoryError('Supabase returned an empty player alias.')
      }
      aliases[alias] = canonicalName
    }
    validateAliases(aliases)
    return aliases
  }

  async function loadWorkspace(userId: string): Promise<CloudWorkspace> {
    requireUserId(userId)
    const [bets, playerAliases, preferenceResult] = await Promise.all([
      loadBets(userId),
      loadAliases(userId),
      client.from('user_preferences')
        .select('theme,migration_completed,updated_at')
        .eq('user_id', userId)
        .maybeSingle(),
    ])
    requireSuccess(preferenceResult.error)
    const preference = preferenceResult.data === null
      ? null
      : isRecord(preferenceResult.data)
        ? preferenceResult.data
        : (() => { throw new CloudRepositoryError('Supabase returned an invalid user preference row.') })()
    const themeValue = preference?.theme
    if (themeValue !== undefined && themeValue !== 'light' && themeValue !== 'dark') {
      throw new CloudRepositoryError('Supabase returned an unsupported theme preference.')
    }
    const migrationCompleted = preference?.migration_completed ?? false
    if (typeof migrationCompleted !== 'boolean') {
      throw new CloudRepositoryError('Supabase returned an invalid migration state.')
    }
    const preferenceUpdatedAt = preference === null ? null : requiredString(preference, 'updated_at')
    if (preferenceUpdatedAt !== null && Number.isNaN(Date.parse(preferenceUpdatedAt))) {
      throw new CloudRepositoryError('Supabase returned an invalid preference version.')
    }
    return {
      bets,
      playerAliases,
      theme: themeValue === 'dark' ? 'dark' : 'light',
      preferenceUpdatedAt,
      migrationCompleted,
    }
  }

  async function insertBets(userId: string, bets: readonly Bet[]): Promise<void> {
    requireUserId(userId)
    if (!bets.length) return
    validateBets(bets)
    for (let offset = 0; offset < bets.length; offset += writeBatchSize) {
      const batch = bets.slice(offset, offset + writeBatchSize)
      const { data, error } = await client.from('wagers')
        .insert(batch.map((bet) => betToRow(userId, bet)))
        .select(wagerColumns)
      requireSuccess(error)
      const returned = recordArray(data)
      if (returned.length !== batch.length) {
        throw new CloudRepositoryError('Supabase did not confirm every wager insert.')
      }
      for (const row of returned) {
        rowToBet(row)
      }
    }
  }

  async function insertMigrationBets(userId: string, bets: readonly Bet[]): Promise<void> {
    requireUserId(userId)
    validateBets(bets)
    for (let offset = 0; offset < bets.length; offset += writeBatchSize) {
      const batch = bets.slice(offset, offset + writeBatchSize)
      const { error } = await client.from('wagers').upsert(
        batch.map((bet) => betToRow(userId, bet)),
        { onConflict: 'user_id,id', ignoreDuplicates: true },
      )
      requireSuccess(error)
    }
  }

  async function updateBet(userId: string, id: string, wager: NewBet, expectedUpdatedAt: string): Promise<void> {
    requireUserId(userId)
    if (!Number.isFinite(Date.parse(expectedUpdatedAt))) {
      throw new ConcurrentCloudEditError(`Wager ${id} has no valid version. Refresh before editing.`)
    }
    const bet: Bet = { ...wager, id }
    validateBets([bet])
    const updatedAt = new Date(Math.max(Date.now(), Date.parse(expectedUpdatedAt) + 1)).toISOString()
    const { data, error } = await client.from('wagers')
      .update({ ...betToRow(userId, bet), updated_at: updatedAt })
      .eq('user_id', userId)
      .eq('id', id)
      .eq('updated_at', expectedUpdatedAt)
      .select(wagerColumns)
      .maybeSingle()
    requireSuccess(error)
    if (!data) throw new ConcurrentCloudEditError(`Wager ${id} changed in another session. Refresh and retry your edit.`)
    if (!isRecord(data)) throw new CloudRepositoryError(`Wager ${id} update returned an invalid response.`)
    const row = data
    rowToBet(row)
  }

  async function deleteBets(userId: string, wagers: readonly VersionedBetId[]): Promise<void> {
    requireUserId(userId)
    if (new Set(wagers.map(({ id }) => id)).size !== wagers.length) {
      throw new CloudRepositoryError('A wager can only be selected for deletion once.')
    }
    let deleted = 0
    for (const { id, updatedAt } of wagers) {
      if (!Number.isFinite(Date.parse(updatedAt))) {
        throw new ConcurrentCloudEditError(`Wager ${id} has no valid version. Refresh before deleting.`)
      }
      const { data, error } = await client.from('wagers')
        .delete()
        .eq('user_id', userId)
        .eq('id', id)
        .eq('updated_at', updatedAt)
        .select('id')
        .maybeSingle()
      requireSuccess(error)
      if (!data) {
        throw new ConcurrentCloudEditError(
          `${deleted ? `${deleted} earlier wager${deleted === 1 ? '' : 's'} were deleted. ` : ''}Wager ${id} changed in another session and was not deleted.`,
        )
      }
      deleted += 1
    }
  }

  async function insertMigrationAliases(userId: string, aliases: PlayerAliasMap): Promise<void> {
    requireUserId(userId)
    validateAliases(aliases)
    const rows = Object.entries(aliases).map(([alias, canonicalName]) => ({
      user_id: userId,
      alias,
      canonical_name: canonicalName,
    }))
    for (let offset = 0; offset < rows.length; offset += writeBatchSize) {
      const { error } = await client.from('player_aliases').upsert(
        rows.slice(offset, offset + writeBatchSize),
        { onConflict: 'user_id,alias', ignoreDuplicates: true },
      )
      requireSuccess(error)
    }
  }

  async function savePlayerAliases(
    userId: string,
    aliases: PlayerAliasMap,
    replace = false,
    expectedAliases?: PlayerAliasMap,
  ): Promise<void> {
    requireUserId(userId)
    validateAliases(aliases)
    const current = await loadAliases(userId)
    validateAliases(current)
    if (expectedAliases && !aliasesMatch(current, expectedAliases)) {
      throw new ConcurrentCloudEditError('Player aliases changed in another session. Refresh and retry.')
    }

    const currentByNormalizedAlias = new Map(
      Object.entries(current).map(([alias, canonicalName]) => [normalizeAliasKey(alias), { alias, canonicalName }]),
    )
    const desiredNormalizedAliases = new Set(Object.keys(aliases).map(normalizeAliasKey))
    for (const [alias, canonicalName] of Object.entries(aliases)) {
      const existing = currentByNormalizedAlias.get(normalizeAliasKey(alias))
      if (!existing) {
        const { data, error } = await client.from('player_aliases')
          .insert({ user_id: userId, alias, canonical_name: canonicalName })
          .select('alias')
          .maybeSingle()
        requireSuccess(error)
        if (!data) throw new ConcurrentCloudEditError(`Player alias "${alias}" was added in another session.`)
        continue
      }

      if (existing.canonicalName === canonicalName) continue

      const { data, error } = await client.from('player_aliases')
        .update({ canonical_name: canonicalName })
        .eq('user_id', userId)
        .eq('alias', existing.alias)
        .eq('canonical_name', existing.canonicalName)
        .select('alias')
        .maybeSingle()
      requireSuccess(error)
      if (!data) throw new ConcurrentCloudEditError(`Player alias "${alias}" changed in another session.`)
    }

    const obsolete = Object.entries(current).filter(([alias]) => {
      return replace && !desiredNormalizedAliases.has(normalizeAliasKey(alias))
    })
    for (const [alias, canonicalName] of obsolete) {
      const { data, error } = await client.from('player_aliases')
        .delete()
        .eq('user_id', userId)
        .eq('alias', alias)
        .eq('canonical_name', canonicalName)
        .select('alias')
        .maybeSingle()
      requireSuccess(error)
      if (!data) throw new ConcurrentCloudEditError(`Player alias "${alias}" changed before it could be removed.`)
    }
  }

  async function saveTheme(userId: string, theme: ThemePreference, expectedUpdatedAt: string | null): Promise<void> {
    requireUserId(userId)
    if (theme !== 'light' && theme !== 'dark') throw new CloudRepositoryError('Unsupported theme preference.')
    const { data: current, error: loadError } = await client.from('user_preferences')
      .select('updated_at')
      .eq('user_id', userId)
      .maybeSingle()
    requireSuccess(loadError)
    if (current !== null && !isRecord(current)) {
      throw new CloudRepositoryError('Supabase returned an invalid preference version.')
    }
    const actualUpdatedAt = current ? requiredString(current, 'updated_at') : null
    if (actualUpdatedAt !== null && Number.isNaN(Date.parse(actualUpdatedAt))) {
      throw new CloudRepositoryError('Supabase returned an invalid preference version.')
    }
    if (actualUpdatedAt !== expectedUpdatedAt) {
      throw new ConcurrentCloudEditError('Theme settings changed in another session. Refresh and retry.')
    }

    const updatedAt = new Date(Math.max(Date.now(), actualUpdatedAt ? Date.parse(actualUpdatedAt) + 1 : 0)).toISOString()
    if (actualUpdatedAt === null) {
      const { data, error } = await client.from('user_preferences')
        .insert({ user_id: userId, theme, migration_completed: true, updated_at: updatedAt })
        .select('user_id')
        .maybeSingle()
      requireSuccess(error)
      if (!data) throw new CloudRepositoryError('Supabase did not confirm the theme preference insert.')
      return
    }

    const { data, error } = await client.from('user_preferences')
      .update({ theme, migration_completed: true, updated_at: updatedAt })
      .eq('user_id', userId)
      .eq('updated_at', actualUpdatedAt)
      .select('user_id')
      .maybeSingle()
    requireSuccess(error)
    if (!data) throw new ConcurrentCloudEditError('Theme settings changed in another session. Refresh and retry.')
  }

  async function completeMigration(userId: string, theme: ThemePreference, expectedUpdatedAt: string | null): Promise<void> {
    await saveTheme(userId, theme, expectedUpdatedAt)
  }

  async function restoreBackup(
    userId: string,
    data: BackupData,
    mode: 'merge' | 'replace',
    skipDuplicates: boolean,
    expectedSnapshot: BackupRestoreSnapshot,
  ): Promise<void> {
    requireUserId(userId)
    validateBets(data.bets)
    validateAliases(data.playerAliases)
    const current = await loadWorkspace(userId)
    const expectedBets = new Map(expectedSnapshot.bets.map((bet) => [bet.id, bet]))
    const hasStaleWagers = current.bets.length !== expectedSnapshot.bets.length ||
      current.bets.some((bet) => {
        const expected = expectedBets.get(bet.id)
        return !expected ||
          expected.updatedAt !== bet.updatedAt ||
          betFingerprint(expected) !== betFingerprint(bet)
      })
    if (hasStaleWagers ||
        !aliasesMatch(current.playerAliases, expectedSnapshot.playerAliases) ||
        current.theme !== expectedSnapshot.theme ||
        current.preferenceUpdatedAt !== expectedSnapshot.preferenceUpdatedAt) {
      throw new ConcurrentCloudEditError('Cloud data changed after the backup preview. Refresh and review the restore plan again.')
    }

    const plan = planBackupRestore(current.bets, data.bets, mode, skipDuplicates)
    if (mode === 'merge' && plan.idConflicts.length) {
      throw new CloudRepositoryError(`Backup contains conflicting wager IDs: ${plan.idConflicts.join(', ')}.`)
    }

    const currentById = new Map(current.bets.map((bet) => [bet.id, bet]))
    if (mode === 'merge') {
      const newBets = plan.bets.filter((bet) => !currentById.has(bet.id))
      await insertBets(userId, newBets)
    } else {
      const incomingById = new Map(data.bets.map((bet) => [bet.id, bet]))
      for (const bet of data.bets) {
        const existing = currentById.get(bet.id)
        if (existing && betFingerprint(existing) !== betFingerprint(bet)) {
          if (!existing.updatedAt) throw new ConcurrentCloudEditError(`Wager ${bet.id} has no valid version. Refresh before replacing backup data.`)
          await updateBet(userId, bet.id, bet, existing.updatedAt)
        } else if (!existing) {
          await insertBets(userId, [bet])
        }
      }
      const removedBets = current.bets
        .filter((bet) => !incomingById.has(bet.id))
        .map((bet) => {
          if (!bet.updatedAt) throw new ConcurrentCloudEditError(`Wager ${bet.id} has no valid version. Refresh before replacing backup data.`)
          return { id: bet.id, updatedAt: bet.updatedAt }
        })
      if (removedBets.length) await deleteBets(userId, removedBets)
    }

    const desiredAliases: Record<string, string> = mode === 'replace'
      ? { ...data.playerAliases }
      : { ...current.playerAliases }
    if (mode === 'merge') {
      for (const [incomingAlias, canonicalName] of Object.entries(data.playerAliases)) {
        for (const existingAlias of Object.keys(desiredAliases)) {
          if (normalizeAliasKey(existingAlias) === normalizeAliasKey(incomingAlias)) delete desiredAliases[existingAlias]
        }
        desiredAliases[incomingAlias] = canonicalName
      }
    }
    await savePlayerAliases(userId, desiredAliases, mode === 'replace', current.playerAliases)
    await saveTheme(userId, data.theme, current.preferenceUpdatedAt)
    const restored = await loadWorkspace(userId)
    const expected = mode === 'merge' ? plan.bets : data.bets
    const restoredById = new Map(restored.bets.map((bet) => [bet.id, bet]))
    if (mode === 'replace' && restored.bets.length !== expected.length) {
      throw new CloudRepositoryError('Cloud data changed during replacement. Review the current data and retry.')
    }
    if (expected.some((bet) => {
      const saved = restoredById.get(bet.id)
      return !saved || betFingerprint(saved) !== betFingerprint(bet)
    })) {
      throw new CloudRepositoryError('Supabase did not confirm the complete backup restore. Review cloud data and retry.')
    }
    if (!aliasesMatch(restored.playerAliases, desiredAliases) ||
        restored.theme !== data.theme ||
        !restored.migrationCompleted) {
      throw new CloudRepositoryError('Supabase did not confirm backup settings. Review cloud data and retry.')
    }
  }

  function authorized<Args extends unknown[], Result>(operation: (...args: Args) => Promise<Result>) {
    return async (...args: Args): Promise<Result> => {
      await assertAdministrator()
      return operation(...args)
    }
  }

  return {
    loadWorkspace: authorized(loadWorkspace),
    insertBets: authorized(insertBets),
    insertMigrationBets: authorized(insertMigrationBets),
    updateBet: authorized(updateBet),
    deleteBets: authorized(deleteBets),
    insertMigrationAliases: authorized(insertMigrationAliases),
    savePlayerAliases: authorized(savePlayerAliases),
    saveTheme: authorized(saveTheme),
    completeMigration: authorized(completeMigration),
    restoreBackup: authorized(restoreBackup),
  }
}

export type SupabaseRepository = ReturnType<typeof createSupabaseRepository>
