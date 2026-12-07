BEGIN;

CREATE TEMP TABLE courtside_wagers_rollback_snapshot
ON COMMIT DROP
AS
SELECT pg_catalog.to_jsonb(wager) AS wager_record
FROM public.wagers AS wager;

DO $restore_private_configuration$
DECLARE
  target_table text;
  target_column record;
  previous_policy record;
  previous_grant record;
  grantee_sql text;
  role_list text;
BEGIN
  IF to_regclass('courtside_private.original_table_security') IS NULL THEN
    RAISE EXCEPTION 'Courtside IQ security snapshot is missing; refusing to guess the previous policy configuration.';
  END IF;

  FOREACH target_table IN ARRAY ARRAY['wagers', 'player_aliases', 'user_preferences'] LOOP
    IF to_regclass(format('public.%I', target_table)) IS NULL THEN
      RAISE EXCEPTION 'Required table public.% is missing; rollback aborted.', target_table;
    END IF;

    FOR previous_policy IN
      SELECT policyname
      FROM pg_catalog.pg_policies
      WHERE schemaname = 'public' AND tablename = target_table
    LOOP
      EXECUTE format('DROP POLICY %I ON public.%I', previous_policy.policyname, target_table);
    END LOOP;

    EXECUTE format(
      'REVOKE ALL PRIVILEGES ON TABLE public.%I FROM PUBLIC, anon, authenticated',
      target_table
    );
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

  FOR previous_policy IN
    SELECT table_name, policy_name, permissive, roles, command, using_expression, check_expression
    FROM courtside_private.original_policies
  LOOP
    SELECT string_agg(
      CASE WHEN role_name.value::text = 'public'
        THEN 'PUBLIC'
        ELSE pg_catalog.quote_ident(role_name.value::text)
      END,
      ', '
    )
    INTO role_list
    FROM unnest(previous_policy.roles) AS role_name(value);

    EXECUTE format(
      'CREATE POLICY %I ON public.%I AS %s FOR %s TO %s%s%s',
      previous_policy.policy_name,
      previous_policy.table_name,
      CASE WHEN previous_policy.permissive THEN 'PERMISSIVE' ELSE 'RESTRICTIVE' END,
      previous_policy.command,
      role_list,
      CASE WHEN previous_policy.using_expression IS NULL
        THEN ''
        ELSE format(' USING (%s)', previous_policy.using_expression)
      END,
      CASE WHEN previous_policy.check_expression IS NULL
        THEN ''
        ELSE format(' WITH CHECK (%s)', previous_policy.check_expression)
      END
    );
  END LOOP;

  FOR previous_grant IN
    SELECT table_name, grantee, privilege_type, is_grantable
    FROM courtside_private.original_table_grants
  LOOP
    grantee_sql := CASE WHEN previous_grant.grantee = 'PUBLIC'
      THEN 'PUBLIC'
      ELSE pg_catalog.quote_ident(previous_grant.grantee)
    END;
    EXECUTE format(
      'GRANT %s ON TABLE public.%I TO %s%s',
      previous_grant.privilege_type,
      previous_grant.table_name,
      grantee_sql,
      CASE WHEN previous_grant.is_grantable THEN ' WITH GRANT OPTION' ELSE '' END
    );
  END LOOP;

  FOR previous_grant IN
    SELECT table_name, column_name, grantee, privilege_type, is_grantable
    FROM courtside_private.original_column_grants
  LOOP
    grantee_sql := CASE WHEN previous_grant.grantee = 'PUBLIC'
      THEN 'PUBLIC'
      ELSE pg_catalog.quote_ident(previous_grant.grantee)
    END;
    EXECUTE format(
      'GRANT %s (%I) ON TABLE public.%I TO %s%s',
      previous_grant.privilege_type,
      previous_grant.column_name,
      previous_grant.table_name,
      grantee_sql,
      CASE WHEN previous_grant.is_grantable THEN ' WITH GRANT OPTION' ELSE '' END
    );
  END LOOP;

  FOR previous_grant IN
    SELECT schema_name, grantee, is_grantable
    FROM courtside_private.original_schema_grants
  LOOP
    grantee_sql := CASE WHEN previous_grant.grantee = 'PUBLIC'
      THEN 'PUBLIC'
      ELSE pg_catalog.quote_ident(previous_grant.grantee)
    END;
    EXECUTE format(
      'GRANT CREATE ON SCHEMA %I TO %s%s',
      previous_grant.schema_name,
      grantee_sql,
      CASE WHEN previous_grant.is_grantable THEN ' WITH GRANT OPTION' ELSE '' END
    );
  END LOOP;

  FOR previous_policy IN
    SELECT table_name, row_security_enabled, force_row_security
    FROM courtside_private.original_table_security
  LOOP
    IF previous_policy.row_security_enabled THEN
      EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', previous_policy.table_name);
    ELSE
      EXECUTE format('ALTER TABLE public.%I DISABLE ROW LEVEL SECURITY', previous_policy.table_name);
    END IF;
    IF previous_policy.force_row_security THEN
      EXECUTE format('ALTER TABLE public.%I FORCE ROW LEVEL SECURITY', previous_policy.table_name);
    ELSE
      EXECUTE format('ALTER TABLE public.%I NO FORCE ROW LEVEL SECURITY', previous_policy.table_name);
    END IF;
  END LOOP;
END;
$restore_private_configuration$;

DROP FUNCTION IF EXISTS public.public_wagers_page(integer, integer);
DROP FUNCTION IF EXISTS public.is_courtside_admin();
DROP TABLE IF EXISTS courtside_private.admin_users;
DROP TABLE IF EXISTS courtside_private.original_column_grants;
DROP TABLE IF EXISTS courtside_private.original_schema_grants;
DROP TABLE IF EXISTS courtside_private.original_table_grants;
DROP TABLE IF EXISTS courtside_private.original_policies;
DROP TABLE IF EXISTS courtside_private.original_table_security;
DROP SCHEMA IF EXISTS courtside_private;

DO $verify_wagers_preserved$
BEGIN
  IF EXISTS (
    SELECT pg_catalog.to_jsonb(wager) AS wager_record
    FROM public.wagers AS wager
    EXCEPT ALL
    SELECT wager_record FROM pg_temp.courtside_wagers_rollback_snapshot
  ) OR EXISTS (
    SELECT wager_record FROM pg_temp.courtside_wagers_rollback_snapshot
    EXCEPT ALL
    SELECT pg_catalog.to_jsonb(wager) FROM public.wagers AS wager
  ) THEN
    RAISE EXCEPTION 'Rollback changed one or more wager records; do not commit this transaction.';
  END IF;
END;
$verify_wagers_preserved$;

COMMIT;
