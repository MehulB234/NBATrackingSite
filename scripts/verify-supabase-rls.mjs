import { readFile } from 'node:fs/promises'
import { resolve } from 'node:path'

function readEnvFile(path) {
  return readFile(resolve(path), 'utf8').then((contents) => {
    const parsed = {}
    for (const line of contents.split(/\r?\n/)) {
      const match = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/)
      if (match) parsed[match[1]] = match[2].replace(/^(['"])(.*)\1$/, '$2')
    }
    return parsed
  })
}

const fileValues = process.env.RLS_VERIFY_ENV_FILE
  ? await readEnvFile(process.env.RLS_VERIFY_ENV_FILE)
  : {}
const value = (key) => process.env[key] ?? fileValues[key]
const required = [
  'SUPABASE_URL',
  'SUPABASE_PUBLISHABLE_KEY',
  'RLS_USER_A_TOKEN',
  'RLS_USER_A_ID',
  'RLS_USER_B_TOKEN',
  'RLS_USER_B_ID',
  'RLS_USER_A_WAGER_ID',
]
const missing = required.filter((key) => !value(key))
if (missing.length) {
  throw new Error(`Missing verification settings: ${missing.join(', ')}. Supply them through an ignored local env file.`)
}
if (value('RLS_USER_A_ID') === value('RLS_USER_B_ID')) {
  throw new Error('Use two distinct authenticated test users for the cross-user access check.')
}

const projectUrl = new URL(value('SUPABASE_URL'))
const apiKey = value('SUPABASE_PUBLISHABLE_KEY')

async function get(path, token) {
  return fetch(new URL(path, projectUrl), {
    method: 'GET',
    headers: {
      apikey: apiKey,
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      Accept: 'application/json',
    },
  })
}

async function assertIdentity(token, expectedId) {
  const response = await get('/auth/v1/user', token)
  if (!response.ok) throw new Error('A supplied verification token could not be authenticated.')
  const user = await response.json()
  if (user.id !== expectedId) throw new Error('A verification token does not match its configured test user ID.')
}

await assertIdentity(value('RLS_USER_A_TOKEN'), value('RLS_USER_A_ID'))
await assertIdentity(value('RLS_USER_B_TOKEN'), value('RLS_USER_B_ID'))

const unauthenticated = await get('/rest/v1/wagers?select=id&limit=1')
if (unauthenticated.ok) {
  const rows = await unauthenticated.json()
  if (!Array.isArray(rows) || rows.length !== 0) {
    throw new Error('Security check failed: unauthenticated request returned wager data.')
  }
} else if (unauthenticated.status !== 401 && unauthenticated.status !== 403) {
  throw new Error(`Unauthenticated request returned unexpected HTTP ${unauthenticated.status}.`)
}

const wagerId = encodeURIComponent(value('RLS_USER_A_WAGER_ID'))
const ownerRead = await get(`/rest/v1/wagers?select=id,user_id&id=eq.${wagerId}`, value('RLS_USER_A_TOKEN'))
if (!ownerRead.ok) throw new Error('Owner read failed; verify the test wager ID and owner test account.')
const ownerRows = await ownerRead.json()
if (!Array.isArray(ownerRows) || ownerRows.length !== 1 || ownerRows[0].user_id !== value('RLS_USER_A_ID')) {
  throw new Error('Owner read did not return exactly the selected test user’s wager.')
}

const otherUserRead = await get(`/rest/v1/wagers?select=id,user_id&id=eq.${wagerId}`, value('RLS_USER_B_TOKEN'))
if (!otherUserRead.ok) throw new Error(`Cross-user read returned unexpected HTTP ${otherUserRead.status}.`)
const otherUserRows = await otherUserRead.json()
if (!Array.isArray(otherUserRows) || otherUserRows.length !== 0) {
  throw new Error('Security check failed: another authenticated user retrieved the selected wager.')
}

console.log('Read-only RLS verification passed: anonymous reads exposed no wagers, the owner read its test row, and the second user could not read it.')
