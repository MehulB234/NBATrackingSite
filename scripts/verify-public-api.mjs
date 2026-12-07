import { readFile } from 'node:fs/promises'
import { resolve } from 'node:path'

async function readEnvFile(path) {
  const contents = await readFile(resolve(path), 'utf8')
  const parsed = {}
  for (const line of contents.split(/\r?\n/)) {
    const match = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/)
    if (match) parsed[match[1]] = match[2].replace(/^(['"])(.*)\1$/, '$2')
  }
  return parsed
}

const fileValues = process.env.PUBLIC_VERIFY_ENV_FILE
  ? await readEnvFile(process.env.PUBLIC_VERIFY_ENV_FILE)
  : {}
const value = (key) => process.env[key] ?? fileValues[key]
const required = [
  'SUPABASE_URL',
  'SUPABASE_PUBLISHABLE_KEY',
  'PUBLIC_ADMIN_ACCESS_TOKEN',
  'PUBLIC_ADMIN_USER_ID',
  'PUBLIC_ADMIN_WAGER_ID',
  'PUBLIC_OTHER_USER_ACCESS_TOKEN',
  'PUBLIC_OTHER_USER_ID',
]
const missing = required.filter((key) => !value(key))
if (missing.length) {
  throw new Error(`Missing public API verification settings: ${missing.join(', ')}. Use a protected, ignored local env file.`)
}
if (value('PUBLIC_ADMIN_USER_ID') === value('PUBLIC_OTHER_USER_ID')) {
  throw new Error('The admin and unauthorized verification accounts must be different users.')
}

const baseUrl = new URL(value('SUPABASE_URL'))
const apiKey = value('SUPABASE_PUBLISHABLE_KEY')
const publicFields = new Set([
  'id', 'date', 'original_player_name', 'canonical_player_name', 'original_pick',
  'market', 'direction', 'line', 'odds_american', 'stake_units', 'result',
  'classification', 'is_dejuicer_parlay', 'is_hook_loss', 'overnight',
  'collaborators', 'sportsbook',
])

async function request(path, { token, method = 'GET', body } = {}) {
  const response = await fetch(new URL(path, baseUrl), {
    method,
    headers: {
      apikey: apiKey,
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(body ? { 'Content-Type': 'application/json' } : {}),
      Accept: 'application/json',
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
  })
  return { response, body: await response.json().catch(() => null) }
}

async function assertIdentity(token, expectedId) {
  const { response, body } = await request('/auth/v1/user', { token })
  if (!response.ok || body?.id !== expectedId) {
    throw new Error('A supplied verification token could not be matched to its configured test account.')
  }
}

async function assertPrivateTableDenied(table, token, expectForbidden) {
  const { response, body } = await request(`/rest/v1/${table}?select=*&limit=1`, { token })
  if (expectForbidden) {
    if (response.ok) throw new Error(`Anonymous access to public.${table} was not rejected.`)
    if (response.status !== 401 && response.status !== 403) {
      throw new Error(`Anonymous access to public.${table} returned unexpected HTTP ${response.status}.`)
    }
    return
  }
  if (!response.ok && response.status !== 401 && response.status !== 403) {
    throw new Error(`Unauthorized access to public.${table} returned unexpected HTTP ${response.status}.`)
  }
  if (response.ok && (!Array.isArray(body) || body.length !== 0)) {
    throw new Error(`Unauthorized user received rows from public.${table}.`)
  }
}

await assertIdentity(value('PUBLIC_ADMIN_ACCESS_TOKEN'), value('PUBLIC_ADMIN_USER_ID'))
await assertIdentity(value('PUBLIC_OTHER_USER_ACCESS_TOKEN'), value('PUBLIC_OTHER_USER_ID'))

const publicWagers = []
for (let offset = 0; ; offset += 500) {
  const { response, body } = await request('/rest/v1/rpc/public_wagers_page', {
    method: 'POST',
    body: { p_limit: 500, p_offset: offset },
  })
  if (!response.ok || !Array.isArray(body)) {
    throw new Error(`Approved public wager interface failed with HTTP ${response.status}.`)
  }
  publicWagers.push(...body.map((row) => row?.wager))
  if (body.length < 500) break
}
if (!publicWagers.length) throw new Error('The approved public interface returned no wagers.')
const publicWagerIds = new Set()
for (const wager of publicWagers) {
  if (!wager || typeof wager !== 'object' || Array.isArray(wager)) {
    throw new Error('The public wager interface returned a malformed record.')
  }
  const fields = Object.keys(wager)
  if (fields.some((field) => !publicFields.has(field)) ||
      fields.length !== publicFields.size ||
      ![...publicFields].every((field) => fields.includes(field))) {
    throw new Error('A public response does not exactly match the approved wager field allowlist.')
  }
  if (!['win', 'loss', 'push', 'pending'].includes(wager.result)) {
    throw new Error('A public wager has an unsupported result; pending rows must remain present when stored.')
  }
  if (publicWagerIds.has(wager.id)) throw new Error('The public interface returned duplicate wager IDs.')
  publicWagerIds.add(wager.id)
}

for (const table of ['wagers', 'player_aliases', 'user_preferences']) {
  await assertPrivateTableDenied(table, undefined, true)
  await assertPrivateTableDenied(table, value('PUBLIC_OTHER_USER_ACCESS_TOKEN'), false)
}

const wagerId = encodeURIComponent(value('PUBLIC_ADMIN_WAGER_ID'))
const { response: ownerResponse, body: ownerRows } = await request(
  `/rest/v1/wagers?select=id,user_id&id=eq.${wagerId}&user_id=eq.${encodeURIComponent(value('PUBLIC_ADMIN_USER_ID'))}`,
  { token: value('PUBLIC_ADMIN_ACCESS_TOKEN') },
)
if (!ownerResponse.ok || !Array.isArray(ownerRows) || ownerRows.length !== 1 ||
    ownerRows[0].user_id !== value('PUBLIC_ADMIN_USER_ID')) {
  throw new Error('The administrator could not read the configured existing owned test wager.')
}

console.log(`Read-only public API checks passed. ${publicWagers.length} wager(s) returned across all pages; public fields match the allowlist. No write request was sent.`)
