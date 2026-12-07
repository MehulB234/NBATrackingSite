import { verifyPublicApi } from './verify-public-api.mjs'

const stagingUrl = 'https://ldxivqmygdmwqdzubqxx.supabase.co/'
const stagingOrigin = 'https://ldxivqmygdmwqdzubqxx.supabase.co'
const publishableKey = 'sb_publishable_XZD-btBv3G5dS50ZrIVkzw_CjqRHzoN'
const admin = {
  email: 'admin@example.com',
  userId: 'bb89bdbc-94fb-4211-bc60-e674a49d3e50',
}
const visitor = {
  email: 'visitor@example.com',
  userId: '3e3b65bd-28e2-417a-9ef5-6d5d69e057ec',
}
const adminWagerId = '11111111-1111-4111-8111-111111111101'

let rawModeEnabled = false

function restoreTerminal() {
  if (rawModeEnabled && process.stdin.isTTY && process.stdin.setRawMode) {
    process.stdin.setRawMode(false)
    rawModeEnabled = false
  }
}

process.once('exit', restoreTerminal)

function promptSecret(prompt) {
  if (!process.stdin.isTTY || typeof process.stdin.setRawMode !== 'function') {
    throw new Error('Run this command directly in an interactive terminal so passwords can be hidden.')
  }

  process.stdout.write(prompt)
  process.stdin.setEncoding('utf8')
  process.stdin.setRawMode(true)
  rawModeEnabled = true
  process.stdin.resume()

  return new Promise((resolve, reject) => {
    let secret = ''
    const finish = (error) => {
      process.stdin.off('data', onData)
      restoreTerminal()
      process.stdin.pause()
      process.stdout.write('\n')
      if (error) {
        secret = ''
        reject(error)
      } else {
        resolve(secret)
      }
    }

    const onData = (chunk) => {
      for (const character of chunk) {
        if (character === '\r' || character === '\n') {
          finish()
          return
        }
        if (character === '\u0003' || character === '\u0004') {
          finish(new Error('Password entry canceled.'))
          return
        }
        if (character === '\u007f' || character === '\b') {
          secret = Array.from(secret).slice(0, -1).join('')
          continue
        }
        if (character === '\u0015') {
          secret = ''
          continue
        }
        if (character >= ' ') secret += character
      }
    }

    process.stdin.on('data', onData)
  })
}

async function authenticate(account, password) {
  const response = await fetch(new URL('/auth/v1/token?grant_type=password', stagingUrl), {
    method: 'POST',
    headers: {
      apikey: publishableKey,
      'Content-Type': 'application/json',
      Accept: 'application/json',
    },
    body: JSON.stringify({ email: account.email, password }),
  })
  if (!response.ok) {
    throw new Error(`Authentication failed for ${account.email} (HTTP ${response.status}).`)
  }

  const payload = await response.json().catch(() => null)
  if (payload?.user?.id !== account.userId || typeof payload.access_token !== 'string' || !payload.access_token) {
    throw new Error(`The staging authentication response did not match ${account.email}.`)
  }
  return payload.access_token
}

async function main() {
  if (new URL(stagingUrl).origin !== stagingOrigin) {
    throw new Error('The configured endpoint is not the approved staging origin.')
  }

  let adminPassword = ''
  let visitorPassword = ''
  let adminAccessToken = ''
  let visitorAccessToken = ''
  try {
    adminPassword = await promptSecret(`Staging administrator password for ${admin.email}: `)
    adminAccessToken = await authenticate(admin, adminPassword)
    adminPassword = ''

    visitorPassword = await promptSecret(`Staging non-administrator password for ${visitor.email}: `)
    visitorAccessToken = await authenticate(visitor, visitorPassword)
    visitorPassword = ''

    await verifyPublicApi({
      supabaseUrl: stagingUrl,
      publishableKey,
      adminAccessToken,
      adminUserId: admin.userId,
      adminWagerId,
      otherAccessToken: visitorAccessToken,
      otherUserId: visitor.userId,
    })
  } finally {
    adminPassword = ''
    visitorPassword = ''
    adminAccessToken = ''
    visitorAccessToken = ''
    restoreTerminal()
  }
}

main().catch((error) => {
  process.stderr.write(`${error instanceof Error ? error.message : 'Staging API verification failed.'}\n`)
  process.exitCode = 1
})
