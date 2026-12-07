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
      /CREATE OR REPLACE FUNCTION public\.public_wagers_page[\s\S]*?AS \$function\$([\s\S]*?)\$function\$;/,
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
  })
})
