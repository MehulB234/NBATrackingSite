import { readFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'

const migrationPath = resolve(process.cwd(), 'supabase/migrations/20261207000000_public_dashboard_admin_access.sql')
const rollbackPath = resolve(process.cwd(), 'supabase/rollback/20261207000000_restore_private_dashboard.sql')

describe('public dashboard database migration', () => {
  it('stores the only administrator identity in database configuration and replaces old policies', async () => {
    const migration = await readFile(migrationPath, 'utf8')
    expect(migration).toContain('refusing to alter or remove pre-existing objects')
    expect(migration).toContain('CREATE SCHEMA courtside_private')
    expect(migration).toContain('The configured Courtside IQ administrator does not exist in auth.users.')
    expect(migration).toContain('required public tables must exist as ordinary tables')
    expect(migration).toContain('WITH expected_columns(table_name, column_name) AS')
    expect(migration).toContain('public.is_courtside_admin() already exists; refusing to overwrite')
    expect(migration).toContain('public.public_wagers_page(integer,integer) already exists; refusing to overwrite')
    expect(migration).not.toContain('CREATE OR REPLACE FUNCTION public.is_courtside_admin')
    expect(migration).not.toContain('CREATE OR REPLACE FUNCTION public.public_wagers_page')
    expect(migration).toContain('c28a9eb6-2e0f-4424-85fd-c5a0f05e898f')
    expect(migration).toContain('CREATE TABLE IF NOT EXISTS courtside_private.admin_users')
    expect(migration).toContain('FROM pg_catalog.pg_policies')
    expect(migration).toContain('DROP POLICY %I ON public.%I')
    expect(migration).toContain('REVOKE ALL PRIVILEGES ON TABLE public.%I FROM PUBLIC, anon, authenticated')
    expect(migration.match(/CREATE POLICY courtside_admin_(?:select|insert|update|delete) ON public\.(?:wagers|player_aliases|user_preferences)/g))
      .toHaveLength(12)
    expect(migration).toMatch(/user_id = \(SELECT auth\.uid\(\)\)/)
    expect(migration).not.toMatch(/(?:DELETE|INSERT|UPDATE|TRUNCATE)\s+(?:FROM\s+)?public\.wagers/i)
  })

  it('exposes an allowlisted, paginated public projection without private fields', async () => {
    const migration = await readFile(migrationPath, 'utf8')
    const publicFunction = migration.match(
      /CREATE FUNCTION public\.public_wagers_page[\s\S]*?AS \$function\$([\s\S]*?)\$function\$;/,
    )?.[1]
    expect(publicFunction).toBeTruthy()
    expect(publicFunction).toContain("'original_pick'")
    expect(publicFunction).toContain("'sportsbook'")
    expect(publicFunction).toContain("'collaborators'")
    expect(publicFunction).not.toContain("'user_id'")
    expect(publicFunction).not.toContain("'notes'")
    expect(publicFunction).not.toContain("'created_at'")
    expect(publicFunction).toContain('JOIN courtside_private.admin_users')
    expect(publicFunction).toMatch(/ORDER BY wager\.date ASC, wager\.created_at ASC, wager\.id ASC/)
    expect(publicFunction).toContain('LIMIT LEAST')
    expect(publicFunction).toContain('OFFSET GREATEST')
    expect(publicFunction).not.toMatch(/\b(?:INSERT|UPDATE|DELETE|TRUNCATE)\b/i)
    expect(migration).toContain('GRANT EXECUTE ON FUNCTION public.public_wagers_page(integer, integer) TO anon, authenticated')
    expect(migration).toContain('REVOKE ALL ON FUNCTION public.public_wagers_page(integer, integer) FROM PUBLIC, anon, authenticated')
  })

  it('provides a rollback that restores snapshotted policies, grants, and row-security flags', async () => {
    const rollback = await readFile(rollbackPath, 'utf8')
    expect(rollback).toContain('original_policies')
    expect(rollback).toContain('original_table_grants')
    expect(rollback).toContain('original_column_grants')
    expect(rollback).toContain('original_schema_grants')
    expect(rollback).toContain('original_table_security')
    expect(rollback).toContain('CREATE POLICY %I ON public.%I')
    expect(rollback).toContain('GRANT %s ON TABLE public.%I')
    expect(rollback).toContain('refusing to guess the previous policy configuration')
    expect(rollback).toContain('DROP SCHEMA IF EXISTS courtside_private')
    expect(rollback).toContain('courtside_wagers_rollback_snapshot')
    expect(rollback).toContain('EXCEPT ALL')
    expect(rollback).toContain('Rollback changed one or more wager records')
    expect(rollback).not.toMatch(/\b(?:INSERT|UPDATE|DELETE|TRUNCATE|DROP)\s+(?:FROM\s+)?public\.wagers/i)
  })

  it('keeps the SQL Editor transactions in sync with migration-tool scripts', async () => {
    const [migration, rollback, editorMigration, editorRollback] = await Promise.all([
      readFile(migrationPath, 'utf8'),
      readFile(rollbackPath, 'utf8'),
      readFile(resolve(process.cwd(), 'supabase/sql-editor/apply_public_dashboard_admin_access.sql'), 'utf8'),
      readFile(resolve(process.cwd(), 'supabase/sql-editor/restore_private_dashboard.sql'), 'utf8'),
    ])
    expect(editorMigration).toBe(`BEGIN;\n\n${migration.trim()}\n\nCOMMIT;\n`)
    expect(editorRollback).toBe(`BEGIN;\n\n${rollback.trim()}\n\nCOMMIT;\n`)
  })

  it('uses explicit transaction boundaries in staging SQL Editor checks without psql directives', async () => {
    const checks = await readFile(resolve(process.cwd(), 'supabase/verification/public_dashboard_security_checks.sql'), 'utf8')
    expect(checks.trimStart().startsWith('BEGIN;')).toBe(true)
    expect(checks.trimEnd().endsWith('ROLLBACK;')).toBe(true)
    expect(checks).not.toMatch(/^\\(?:set|prompt|include|i)\b/m)
    expect(checks).toContain('REPLACE_WITH_DESIGNATED_STAGING_ADMIN_UUID')
    expect(checks).toContain('pg_catalog.pg_my_temp_schema()')
    expect(checks).toContain('pg_catalog.pg_namespace')
    expect(checks).toContain("GRANT USAGE ON SCHEMA %I TO anon, authenticated")
    expect(checks).not.toContain('GRANT USAGE ON SCHEMA pg_temp')
    expect(checks).toContain('courtside_test_admin_insert')
    expect(checks).toContain('GRANT SELECT ON TABLE %I.%I')
    expect([...checks.matchAll(/\bpg_temp\.([a-z_]+)/g)].map((match) => match[1]))
      .toEqual(expect.arrayContaining([
        'courtside_test_wager',
        'courtside_test_admin_insert',
        'courtside_test_alias',
        'courtside_test_preference',
      ]))
  })
})
