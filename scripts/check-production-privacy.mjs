import { readdir, readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const distDirectory = fileURLToPath(new URL('../dist/', import.meta.url))
const historicalFixture = await readFile(new URL('../src/data/historicalBets.ts', import.meta.url), 'utf8')
const historicalIds = [...historicalFixture.matchAll(/"id":\s*"([^"]+)"/g)].map((match) => match[1])
const historicalPicks = [...historicalFixture.matchAll(/"originalPick":\s*("(?:\\.|[^"\\])*")/g)]
  .map((match) => JSON.parse(match[1]))
  .filter((pick) => pick.length >= 12)
const privateMarkers = [...new Set([...historicalIds, ...historicalPicks])]
const administratorId = 'c28a9eb6-2e0f-4424-85fd-c5a0f05e898f'

if (historicalIds.length !== 146 || privateMarkers.length < historicalIds.length) {
  throw new Error('Production privacy check could not extract the historical dataset markers.')
}

async function listFiles(directory) {
  const entries = await readdir(directory, { withFileTypes: true })
  const nested = await Promise.all(entries.map((entry) => {
    const path = join(directory, entry.name)
    return entry.isDirectory() ? listFiles(path) : [path]
  }))
  return nested.flat()
}

const assets = await listFiles(distDirectory)
if (!assets.length) throw new Error('Production privacy check found no files in dist/.')

for (const asset of assets) {
  const content = await readFile(asset)
  const marker = privateMarkers.find((value) => content.includes(Buffer.from(value)))
  if (marker) {
    throw new Error(`Historical wager fixture content was found in a production asset: ${asset}`)
  }
  if (content.includes(Buffer.from(administratorId))) {
    throw new Error(`The administrator identity was found in a production asset: ${asset}`)
  }
}

const sourceMaps = assets.filter((asset) => asset.endsWith('.map'))
if (sourceMaps.length) {
  throw new Error('Production source maps are enabled; disable them before publishing assets.')
}

console.log(`Production privacy check passed across ${assets.length} public files: historical wager IDs/picks and the administrator ID are absent; no source maps were emitted.`)
