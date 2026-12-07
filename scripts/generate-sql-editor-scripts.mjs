import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { dirname, resolve } from 'node:path'

const scripts = [
  {
    source: 'supabase/migrations/20261207000000_public_dashboard_admin_access.sql',
    output: 'supabase/sql-editor/apply_public_dashboard_admin_access.sql',
  },
  {
    source: 'supabase/rollback/20261207000000_restore_private_dashboard.sql',
    output: 'supabase/sql-editor/restore_private_dashboard.sql',
  },
]

for (const { source, output } of scripts) {
  const sourcePath = resolve(source)
  const outputPath = resolve(output)
  const sql = await readFile(sourcePath, 'utf8')
  if (/^\s*BEGIN\s*;/i.test(sql) || /COMMIT\s*;\s*$/i.test(sql)) {
    throw new Error(`Expected an unwrapped migration-tool SQL file: ${source}`)
  }
  await mkdir(dirname(outputPath), { recursive: true })
  await writeFile(outputPath, `BEGIN;\n\n${sql.trim()}\n\nCOMMIT;\n`, 'utf8')
}

console.log('Generated transaction-wrapped Supabase SQL Editor scripts.')
