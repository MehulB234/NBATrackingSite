DO $guard_private_schema$
BEGIN
  IF pg_catalog.to_regnamespace('courtside_private') IS NOT NULL THEN
    RAISE EXCEPTION 'Schema courtside_private already exists; refusing to alter or remove pre-existing objects.';
  END IF;
END;
$guard_private_schema$;

CREATE SCHEMA courtside_private;
REVOKE ALL ON SCHEMA courtside_private FROM PUBLIC, anon, authenticated;

CREATE TABLE IF NOT EXISTS courtside_private.admin_users (
  user_id uuid PRIMARY KEY
);
CREATE TABLE IF NOT EXISTS courtside_private.original_table_security (
  table_name text PRIMARY KEY,
  row_security_enabled boolean NOT NULL,
  force_row_security boolean NOT NULL
);
CREATE TABLE IF NOT EXISTS courtside_private.original_policies (
  table_name text NOT NULL,
  policy_name text NOT NULL,
  permissive boolean NOT NULL,
  roles name[] NOT NULL,
  command text NOT NULL,
  using_expression text,
  check_expression text,
  PRIMARY KEY (table_name, policy_name)
);
CREATE TABLE IF NOT EXISTS courtside_private.original_table_grants (
  table_name text NOT NULL,
  grantee text NOT NULL,
  privilege_type text NOT NULL,
  is_grantable boolean NOT NULL,
  PRIMARY KEY (table_name, grantee, privilege_type)
);
CREATE TABLE IF NOT EXISTS courtside_private.original_column_grants (
  table_name text NOT NULL,
  column_name text NOT NULL,
  grantee text NOT NULL,
  privilege_type text NOT NULL,
  is_grantable boolean NOT NULL,
  PRIMARY KEY (table_name, column_name, grantee, privilege_type)
);
CREATE TABLE IF NOT EXISTS courtside_private.original_schema_grants (
  schema_name text NOT NULL,
  grantee text NOT NULL,
  privilege_type text NOT NULL,
  is_grantable boolean NOT NULL,
  PRIMARY KEY (schema_name, grantee, privilege_type)
);
REVOKE ALL ON ALL TABLES IN SCHEMA courtside_private FROM PUBLIC, anon, authenticated;

INSERT INTO courtside_private.original_table_security (table_name, row_security_enabled, force_row_security)
SELECT c.relname, c.relrowsecurity, c.relforcerowsecurity
FROM pg_catalog.pg_class AS c
JOIN pg_catalog.pg_namespace AS n ON n.oid = c.relnamespace
WHERE n.nspname = 'public'
  AND c.relname IN ('wagers', 'player_aliases', 'user_preferences')
  AND c.relkind = 'r'
ON CONFLICT (table_name) DO NOTHING;

INSERT INTO courtside_private.original_policies (
  table_name, policy_name, permissive, roles, command, using_expression, check_expression
)
SELECT tablename, policyname, permissive = 'PERMISSIVE', roles, cmd, qual, with_check
FROM pg_catalog.pg_policies
WHERE schemaname = 'public'
  AND tablename IN ('wagers', 'player_aliases', 'user_preferences')
ON CONFLICT (table_name, policy_name) DO NOTHING;

INSERT INTO courtside_private.original_table_grants (table_name, grantee, privilege_type, is_grantable)
SELECT c.relname,
       CASE WHEN expanded.grantee = 0 THEN 'PUBLIC' ELSE pg_catalog.pg_get_userbyid(expanded.grantee) END,
       expanded.privilege_type,
       expanded.is_grantable
FROM pg_catalog.pg_class AS c
JOIN pg_catalog.pg_namespace AS n ON n.oid = c.relnamespace
CROSS JOIN LATERAL pg_catalog.aclexplode(
  COALESCE(c.relacl, pg_catalog.acldefault('r', c.relowner))
) AS expanded
WHERE n.nspname = 'public'
  AND c.relname IN ('wagers', 'player_aliases', 'user_preferences')
  AND c.relkind = 'r'
  AND (
    expanded.grantee = 0
    OR expanded.grantee IN (SELECT oid FROM pg_catalog.pg_roles WHERE rolname IN ('anon', 'authenticated'))
  )
ON CONFLICT (table_name, grantee, privilege_type) DO NOTHING;

INSERT INTO courtside_private.original_column_grants (
  table_name, column_name, grantee, privilege_type, is_grantable
)
SELECT c.relname,
       a.attname,
       CASE WHEN expanded.grantee = 0 THEN 'PUBLIC' ELSE pg_catalog.pg_get_userbyid(expanded.grantee) END,
       expanded.privilege_type,
       expanded.is_grantable
FROM pg_catalog.pg_class AS c
JOIN pg_catalog.pg_namespace AS n ON n.oid = c.relnamespace
JOIN pg_catalog.pg_attribute AS a ON a.attrelid = c.oid AND a.attnum > 0 AND NOT a.attisdropped
CROSS JOIN LATERAL pg_catalog.aclexplode(a.attacl) AS expanded
WHERE n.nspname = 'public'
  AND c.relname IN ('wagers', 'player_aliases', 'user_preferences')
  AND c.relkind = 'r'
  AND (
    expanded.grantee = 0
    OR expanded.grantee IN (SELECT oid FROM pg_catalog.pg_roles WHERE rolname IN ('anon', 'authenticated'))
  )
ON CONFLICT (table_name, column_name, grantee, privilege_type) DO NOTHING;

INSERT INTO courtside_private.original_schema_grants (schema_name, grantee, privilege_type, is_grantable)
SELECT n.nspname,
       CASE WHEN expanded.grantee = 0 THEN 'PUBLIC' ELSE pg_catalog.pg_get_userbyid(expanded.grantee) END,
       expanded.privilege_type,
       expanded.is_grantable
FROM pg_catalog.pg_namespace AS n
CROSS JOIN LATERAL pg_catalog.aclexplode(
  COALESCE(n.nspacl, pg_catalog.acldefault('n', n.nspowner))
) AS expanded
WHERE n.nspname = 'public'
  AND expanded.privilege_type = 'CREATE'
  AND (
    expanded.grantee = 0
    OR expanded.grantee IN (SELECT oid FROM pg_catalog.pg_roles WHERE rolname IN ('anon', 'authenticated'))
  )
ON CONFLICT (schema_name, grantee, privilege_type) DO NOTHING;

REVOKE CREATE ON SCHEMA public FROM PUBLIC, anon, authenticated;

DO $snapshot_and_revoke$
DECLARE
  target_table text;
  target_column record;
  existing_policy record;
BEGIN
  FOREACH target_table IN ARRAY ARRAY['wagers', 'player_aliases', 'user_preferences'] LOOP
    IF to_regclass(format('public.%I', target_table)) IS NULL THEN
      RAISE EXCEPTION 'Required table public.% is missing; public dashboard migration aborted.', target_table;
    END IF;

    FOR existing_policy IN
      SELECT policyname
      FROM pg_catalog.pg_policies
      WHERE schemaname = 'public' AND tablename = target_table
    LOOP
      EXECUTE format('DROP POLICY %I ON public.%I', existing_policy.policyname, target_table);
    END LOOP;

    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', target_table);
    EXECUTE format('REVOKE ALL PRIVILEGES ON TABLE public.%I FROM PUBLIC, anon, authenticated', target_table);

    FOR target_column IN
      SELECT attname
      FROM pg_catalog.pg_attribute AS a
      JOIN pg_catalog.pg_class AS c ON c.oid = a.attrelid
      JOIN pg_catalog.pg_namespace AS n ON n.oid = c.relnamespace
      WHERE n.nspname = 'public'
        AND c.relname = target_table
        AND a.attnum > 0
        AND NOT a.attisdropped
    LOOP
      EXECUTE format(
        'REVOKE ALL PRIVILEGES (%I) ON TABLE public.%I FROM PUBLIC, anon, authenticated',
        target_column.attname,
        target_table
      );
    END LOOP;
  END LOOP;
END;
$snapshot_and_revoke$;

INSERT INTO courtside_private.admin_users (user_id)
VALUES ('c28a9eb6-2e0f-4424-85fd-c5a0f05e898f'::uuid)
ON CONFLICT (user_id) DO NOTHING;
DELETE FROM courtside_private.admin_users
WHERE user_id <> 'c28a9eb6-2e0f-4424-85fd-c5a0f05e898f'::uuid;

CREATE OR REPLACE FUNCTION public.is_courtside_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog
AS $function$
  SELECT EXISTS (
    SELECT 1
    FROM courtside_private.admin_users AS admin
    WHERE admin.user_id = (SELECT auth.uid())
  );
$function$;
ALTER FUNCTION public.is_courtside_admin() OWNER TO postgres;
REVOKE ALL ON FUNCTION public.is_courtside_admin() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.is_courtside_admin() TO authenticated;

CREATE POLICY courtside_admin_select ON public.wagers
  FOR SELECT TO authenticated
  USING ((SELECT public.is_courtside_admin()) AND user_id = (SELECT auth.uid()));
CREATE POLICY courtside_admin_insert ON public.wagers
  FOR INSERT TO authenticated
  WITH CHECK ((SELECT public.is_courtside_admin()) AND user_id = (SELECT auth.uid()));
CREATE POLICY courtside_admin_update ON public.wagers
  FOR UPDATE TO authenticated
  USING ((SELECT public.is_courtside_admin()) AND user_id = (SELECT auth.uid()))
  WITH CHECK ((SELECT public.is_courtside_admin()) AND user_id = (SELECT auth.uid()));
CREATE POLICY courtside_admin_delete ON public.wagers
  FOR DELETE TO authenticated
  USING ((SELECT public.is_courtside_admin()) AND user_id = (SELECT auth.uid()));

CREATE POLICY courtside_admin_select ON public.player_aliases
  FOR SELECT TO authenticated
  USING ((SELECT public.is_courtside_admin()) AND user_id = (SELECT auth.uid()));
CREATE POLICY courtside_admin_insert ON public.player_aliases
  FOR INSERT TO authenticated
  WITH CHECK ((SELECT public.is_courtside_admin()) AND user_id = (SELECT auth.uid()));
CREATE POLICY courtside_admin_update ON public.player_aliases
  FOR UPDATE TO authenticated
  USING ((SELECT public.is_courtside_admin()) AND user_id = (SELECT auth.uid()))
  WITH CHECK ((SELECT public.is_courtside_admin()) AND user_id = (SELECT auth.uid()));
CREATE POLICY courtside_admin_delete ON public.player_aliases
  FOR DELETE TO authenticated
  USING ((SELECT public.is_courtside_admin()) AND user_id = (SELECT auth.uid()));

CREATE POLICY courtside_admin_select ON public.user_preferences
  FOR SELECT TO authenticated
  USING ((SELECT public.is_courtside_admin()) AND user_id = (SELECT auth.uid()));
CREATE POLICY courtside_admin_insert ON public.user_preferences
  FOR INSERT TO authenticated
  WITH CHECK ((SELECT public.is_courtside_admin()) AND user_id = (SELECT auth.uid()));
CREATE POLICY courtside_admin_update ON public.user_preferences
  FOR UPDATE TO authenticated
  USING ((SELECT public.is_courtside_admin()) AND user_id = (SELECT auth.uid()))
  WITH CHECK ((SELECT public.is_courtside_admin()) AND user_id = (SELECT auth.uid()));
CREATE POLICY courtside_admin_delete ON public.user_preferences
  FOR DELETE TO authenticated
  USING ((SELECT public.is_courtside_admin()) AND user_id = (SELECT auth.uid()));

GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE
  public.wagers, public.player_aliases, public.user_preferences
TO authenticated;

CREATE OR REPLACE FUNCTION public.public_wagers_page(p_limit integer DEFAULT 500, p_offset integer DEFAULT 0)
RETURNS TABLE (wager jsonb)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog
AS $function$
  SELECT pg_catalog.jsonb_build_object(
    'id', wager.id,
    'date', wager.date,
    'original_player_name', wager.original_player_name,
    'canonical_player_name', wager.canonical_player_name,
    'original_pick', wager.original_pick,
    'market', wager.market,
    'direction', wager.direction,
    'line', wager.line,
    'odds_american', wager.odds_american,
    'stake_units', wager.stake_units,
    'result', wager.result,
    'classification', wager.classification,
    'is_dejuicer_parlay', wager.is_dejuicer_parlay,
    'is_hook_loss', wager.is_hook_loss,
    'overnight', wager.overnight,
    'collaborators', COALESCE(pg_catalog.to_jsonb(wager.collaborators), '[]'::jsonb),
    'sportsbook', wager.sportsbook
  )
  FROM public.wagers AS wager
  JOIN courtside_private.admin_users AS owner ON owner.user_id = wager.user_id
  ORDER BY wager.date ASC, wager.created_at ASC, wager.id ASC
  LIMIT LEAST(GREATEST(COALESCE(p_limit, 500), 1), 500)
  OFFSET GREATEST(COALESCE(p_offset, 0), 0);
$function$;
ALTER FUNCTION public.public_wagers_page(integer, integer) OWNER TO postgres;
REVOKE ALL ON FUNCTION public.public_wagers_page(integer, integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.public_wagers_page(integer, integer) TO anon, authenticated;

REVOKE ALL ON ALL TABLES IN SCHEMA courtside_private FROM PUBLIC, anon, authenticated;
