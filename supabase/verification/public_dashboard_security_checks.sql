BEGIN;
SELECT set_config('courtside.test_admin_user_id', 'REPLACE_WITH_DESIGNATED_STAGING_ADMIN_UUID', true);
SELECT set_config('courtside.test_other_user_id', 'REPLACE_WITH_DEDICATED_NON_ADMIN_TEST_USER_UUID', true);
SELECT set_config('courtside.test_wager_id', '11111111-1111-4111-8111-111111111101', true);
SELECT set_config('courtside.test_pending_wager_id', '11111111-1111-4111-8111-111111111102', true);

CREATE TEMP TABLE courtside_test_wager ON COMMIT DROP AS
SELECT *
FROM public.wagers
WHERE user_id::text = current_setting('courtside.test_admin_user_id')
  AND id::text = current_setting('courtside.test_wager_id');
CREATE TEMP TABLE courtside_test_admin_insert ON COMMIT DROP AS
SELECT *
FROM public.wagers
WHERE user_id::text = current_setting('courtside.test_admin_user_id')
  AND id::text = current_setting('courtside.test_wager_id');
CREATE TEMP TABLE courtside_test_alias ON COMMIT DROP AS
SELECT *
FROM public.player_aliases
WHERE user_id::text = current_setting('courtside.test_admin_user_id')
LIMIT 1;
CREATE TEMP TABLE courtside_test_preference ON COMMIT DROP AS
SELECT *
FROM public.user_preferences
WHERE user_id::text = current_setting('courtside.test_admin_user_id')
LIMIT 1;

DO $test_fixtures$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_temp.courtside_test_wager) THEN
    RAISE EXCEPTION 'The configured administrator wager does not exist.';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_temp.courtside_test_admin_insert) THEN
    RAISE EXCEPTION 'The administrator insert fixture could not be created.';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_temp.courtside_test_alias) THEN
    RAISE EXCEPTION 'An existing administrator alias is required for the rollback-only alias checks.';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_temp.courtside_test_preference) THEN
    RAISE EXCEPTION 'An existing administrator preference is required for the rollback-only settings checks.';
  END IF;
  IF EXISTS (SELECT 1 FROM public.wagers WHERE user_id::text = current_setting('courtside.test_other_user_id'))
     OR EXISTS (SELECT 1 FROM public.player_aliases WHERE user_id::text = current_setting('courtside.test_other_user_id'))
     OR EXISTS (SELECT 1 FROM public.user_preferences WHERE user_id::text = current_setting('courtside.test_other_user_id')) THEN
    RAISE EXCEPTION 'Use a disposable non-admin test user with no rows in the three private tables.';
  END IF;
END;
$test_fixtures$;

UPDATE pg_temp.courtside_test_wager SET user_id = current_setting('courtside.test_other_user_id')::uuid;
UPDATE pg_temp.courtside_test_alias
SET user_id = current_setting('courtside.test_other_user_id')::uuid, alias = alias || '-rls-test';
UPDATE pg_temp.courtside_test_preference SET user_id = current_setting('courtside.test_other_user_id')::uuid;

DO $grant_temp_fixture_access$
DECLARE
  temp_schema_name name;
  id_type text;
BEGIN
  SELECT temp_namespace.nspname
  INTO temp_schema_name
  FROM pg_catalog.pg_namespace AS temp_namespace
  WHERE temp_namespace.oid = pg_catalog.pg_my_temp_schema();
  IF temp_schema_name IS NULL THEN
    RAISE EXCEPTION 'The SQL Editor session temporary schema was not initialized.';
  END IF;

  EXECUTE pg_catalog.format('GRANT USAGE ON SCHEMA %I TO anon, authenticated', temp_schema_name);
  EXECUTE pg_catalog.format(
    'GRANT SELECT ON TABLE %I.%I, %I.%I, %I.%I, %I.%I TO anon, authenticated',
    temp_schema_name, 'courtside_test_wager',
    temp_schema_name, 'courtside_test_admin_insert',
    temp_schema_name, 'courtside_test_alias',
    temp_schema_name, 'courtside_test_preference'
  );

  SELECT pg_catalog.format_type(attribute.atttypid, attribute.atttypmod)
  INTO id_type
  FROM pg_catalog.pg_attribute AS attribute
  JOIN pg_catalog.pg_class AS table_class ON table_class.oid = attribute.attrelid
  WHERE table_class.relnamespace = pg_catalog.pg_my_temp_schema()
    AND table_class.relname = 'courtside_test_admin_insert'
    AND attribute.attname = 'id'
    AND attribute.attnum > 0;
  IF id_type = 'uuid' THEN
    UPDATE pg_temp.courtside_test_admin_insert SET id = gen_random_uuid();
  ELSE
    UPDATE pg_temp.courtside_test_admin_insert SET id = 'courtside-rls-admin-insert-test';
  END IF;
END;
$grant_temp_fixture_access$;

SET LOCAL ROLE anon;
DO $anonymous_checks$
DECLARE
  public_rows integer;
  pending_rows integer;
BEGIN
  BEGIN
    PERFORM 1 FROM public.wagers LIMIT 1;
    RAISE EXCEPTION 'Anonymous SELECT unexpectedly succeeded on public.wagers.';
  EXCEPTION WHEN insufficient_privilege THEN
    RAISE NOTICE 'PASS: anonymous SELECT on public.wagers is denied.';
  END;
  BEGIN
    PERFORM 1 FROM public.player_aliases LIMIT 1;
    RAISE EXCEPTION 'Anonymous SELECT unexpectedly succeeded on public.player_aliases.';
  EXCEPTION WHEN insufficient_privilege THEN
    RAISE NOTICE 'PASS: anonymous SELECT on public.player_aliases is denied.';
  END;
  BEGIN
    PERFORM 1 FROM public.user_preferences LIMIT 1;
    RAISE EXCEPTION 'Anonymous SELECT unexpectedly succeeded on public.user_preferences.';
  EXCEPTION WHEN insufficient_privilege THEN
    RAISE NOTICE 'PASS: anonymous SELECT on public.user_preferences is denied.';
  END;

  SELECT count(*) INTO public_rows FROM public.public_wagers_page(500, 0);
  IF public_rows = 0 THEN RAISE EXCEPTION 'The anonymous public wager interface returned no wagers.'; END IF;
  SELECT count(*) INTO pending_rows
  FROM public.public_wagers_page(500, 0) AS page
  WHERE page.wager ->> 'id' = current_setting('courtside.test_pending_wager_id')
    AND page.wager ->> 'result' = 'pending';
  IF pending_rows <> 1 THEN RAISE EXCEPTION 'The configured pending wager was not returned by the public interface.'; END IF;
  IF EXISTS (
    SELECT 1
    FROM public.public_wagers_page(500, 0) AS page
    WHERE page.wager ?| ARRAY['user_id', 'notes', 'email', 'created_at', 'updated_at', 'auth_metadata']
  ) THEN
    RAISE EXCEPTION 'The public wager interface returned a private or internal field.';
  END IF;

  BEGIN
    UPDATE public.wagers SET notes = notes
    WHERE id::text = current_setting('courtside.test_wager_id');
    RAISE EXCEPTION 'Anonymous UPDATE unexpectedly succeeded on public.wagers.';
  EXCEPTION WHEN insufficient_privilege THEN
    RAISE NOTICE 'PASS: anonymous wager UPDATE is denied.';
  END;
  BEGIN
    INSERT INTO public.wagers SELECT * FROM pg_temp.courtside_test_wager;
    RAISE EXCEPTION 'Anonymous INSERT unexpectedly succeeded on public.wagers.';
  EXCEPTION WHEN insufficient_privilege THEN
    RAISE NOTICE 'PASS: anonymous wager INSERT is denied.';
  END;
  BEGIN
    DELETE FROM public.wagers WHERE id::text = current_setting('courtside.test_wager_id');
    RAISE EXCEPTION 'Anonymous DELETE unexpectedly succeeded on public.wagers.';
  EXCEPTION WHEN insufficient_privilege THEN
    RAISE NOTICE 'PASS: anonymous wager DELETE is denied.';
  END;
  BEGIN
    UPDATE public.player_aliases SET canonical_name = canonical_name;
    RAISE EXCEPTION 'Anonymous UPDATE unexpectedly succeeded on public.player_aliases.';
  EXCEPTION WHEN insufficient_privilege THEN
    RAISE NOTICE 'PASS: anonymous alias UPDATE is denied.';
  END;
  BEGIN
    INSERT INTO public.player_aliases SELECT * FROM pg_temp.courtside_test_alias;
    RAISE EXCEPTION 'Anonymous INSERT unexpectedly succeeded on public.player_aliases.';
  EXCEPTION WHEN insufficient_privilege THEN
    RAISE NOTICE 'PASS: anonymous alias INSERT is denied.';
  END;
  BEGIN
    DELETE FROM public.player_aliases;
    RAISE EXCEPTION 'Anonymous DELETE unexpectedly succeeded on public.player_aliases.';
  EXCEPTION WHEN insufficient_privilege THEN
    RAISE NOTICE 'PASS: anonymous alias DELETE is denied.';
  END;
  BEGIN
    UPDATE public.user_preferences SET theme = theme;
    RAISE EXCEPTION 'Anonymous UPDATE unexpectedly succeeded on public.user_preferences.';
  EXCEPTION WHEN insufficient_privilege THEN
    RAISE NOTICE 'PASS: anonymous preference UPDATE is denied.';
  END;
  BEGIN
    INSERT INTO public.user_preferences SELECT * FROM pg_temp.courtside_test_preference;
    RAISE EXCEPTION 'Anonymous INSERT unexpectedly succeeded on public.user_preferences.';
  EXCEPTION WHEN insufficient_privilege THEN
    RAISE NOTICE 'PASS: anonymous preference INSERT is denied.';
  END;
  BEGIN
    DELETE FROM public.user_preferences;
    RAISE EXCEPTION 'Anonymous DELETE unexpectedly succeeded on public.user_preferences.';
  EXCEPTION WHEN insufficient_privilege THEN
    RAISE NOTICE 'PASS: anonymous preference DELETE is denied.';
  END;
  IF has_table_privilege('anon', 'public.wagers', 'TRUNCATE') OR
     has_table_privilege('anon', 'public.player_aliases', 'TRUNCATE') OR
     has_table_privilege('anon', 'public.user_preferences', 'TRUNCATE') OR
     has_table_privilege('authenticated', 'public.wagers', 'TRUNCATE') OR
     has_table_privilege('authenticated', 'public.player_aliases', 'TRUNCATE') OR
     has_table_privilege('authenticated', 'public.user_preferences', 'TRUNCATE') OR
     has_table_privilege('authenticated', 'public.wagers', 'TRIGGER') OR
     has_table_privilege('authenticated', 'public.player_aliases', 'TRIGGER') OR
     has_table_privilege('authenticated', 'public.user_preferences', 'TRIGGER') THEN
    RAISE EXCEPTION 'A public-facing API role has TRUNCATE or TRIGGER privileges.';
  END IF;
  IF has_schema_privilege('authenticated', 'public', 'CREATE') OR
     has_schema_privilege('anon', 'public', 'CREATE') THEN
    RAISE EXCEPTION 'A public-facing API role can create objects in the public schema.';
  END IF;
END;
$anonymous_checks$;

RESET ROLE;
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', current_setting('courtside.test_other_user_id'), true);
DO $unauthorized_user_checks$
DECLARE
  affected integer;
  admin_id text := current_setting('courtside.test_admin_user_id');
BEGIN
  IF public.is_courtside_admin() THEN RAISE EXCEPTION 'The non-admin test account was authorized as administrator.'; END IF;
  IF EXISTS (SELECT 1 FROM public.wagers WHERE user_id::text = admin_id) OR
     EXISTS (SELECT 1 FROM public.player_aliases WHERE user_id::text = admin_id) OR
     EXISTS (SELECT 1 FROM public.user_preferences WHERE user_id::text = admin_id) THEN
    RAISE EXCEPTION 'The non-admin account can read underlying administrator records.';
  END IF;

  UPDATE public.wagers SET notes = notes WHERE id::text = current_setting('courtside.test_wager_id');
  GET DIAGNOSTICS affected = ROW_COUNT;
  IF affected <> 0 THEN RAISE EXCEPTION 'Non-admin UPDATE changed an administrator wager.'; END IF;
  DELETE FROM public.wagers WHERE id::text = current_setting('courtside.test_wager_id');
  GET DIAGNOSTICS affected = ROW_COUNT;
  IF affected <> 0 THEN RAISE EXCEPTION 'Non-admin DELETE removed an administrator wager.'; END IF;
  UPDATE public.player_aliases SET canonical_name = canonical_name WHERE user_id::text = admin_id;
  GET DIAGNOSTICS affected = ROW_COUNT;
  IF affected <> 0 THEN RAISE EXCEPTION 'Non-admin UPDATE changed an administrator alias.'; END IF;
  DELETE FROM public.player_aliases WHERE user_id::text = admin_id;
  GET DIAGNOSTICS affected = ROW_COUNT;
  IF affected <> 0 THEN RAISE EXCEPTION 'Non-admin DELETE removed an administrator alias.'; END IF;
  UPDATE public.user_preferences SET theme = theme WHERE user_id::text = admin_id;
  GET DIAGNOSTICS affected = ROW_COUNT;
  IF affected <> 0 THEN RAISE EXCEPTION 'Non-admin UPDATE changed administrator preferences.'; END IF;
  DELETE FROM public.user_preferences WHERE user_id::text = admin_id;
  GET DIAGNOSTICS affected = ROW_COUNT;
  IF affected <> 0 THEN RAISE EXCEPTION 'Non-admin DELETE removed administrator preferences.'; END IF;

  BEGIN
    INSERT INTO public.wagers SELECT * FROM pg_temp.courtside_test_wager;
    RAISE EXCEPTION 'Non-admin INSERT unexpectedly succeeded on public.wagers.';
  EXCEPTION WHEN insufficient_privilege THEN
    RAISE NOTICE 'PASS: non-admin wager INSERT is denied by row security.';
  END;
  BEGIN
    INSERT INTO public.player_aliases SELECT * FROM pg_temp.courtside_test_alias;
    RAISE EXCEPTION 'Non-admin INSERT unexpectedly succeeded on public.player_aliases.';
  EXCEPTION WHEN insufficient_privilege THEN
    RAISE NOTICE 'PASS: non-admin alias INSERT is denied by row security.';
  END;
  BEGIN
    INSERT INTO public.user_preferences SELECT * FROM pg_temp.courtside_test_preference;
    RAISE EXCEPTION 'Non-admin INSERT unexpectedly succeeded on public.user_preferences.';
  EXCEPTION WHEN insufficient_privilege THEN
    RAISE NOTICE 'PASS: non-admin preference INSERT is denied by row security.';
  END;
END;
$unauthorized_user_checks$;

RESET ROLE;
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', current_setting('courtside.test_admin_user_id'), true);
DO $administrator_checks$
DECLARE
  affected integer;
BEGIN
  IF NOT public.is_courtside_admin() THEN RAISE EXCEPTION 'The designated administrator was not authorized.'; END IF;
  UPDATE public.wagers SET notes = notes WHERE id::text = current_setting('courtside.test_wager_id');
  GET DIAGNOSTICS affected = ROW_COUNT;
  IF affected <> 1 THEN RAISE EXCEPTION 'Administrator UPDATE of the selected wager was not authorized.'; END IF;
  UPDATE public.player_aliases SET canonical_name = canonical_name WHERE user_id::text = current_setting('courtside.test_admin_user_id');
  GET DIAGNOSTICS affected = ROW_COUNT;
  IF affected = 0 THEN RAISE EXCEPTION 'Administrator could not access owned aliases.'; END IF;
  UPDATE public.user_preferences SET theme = theme WHERE user_id::text = current_setting('courtside.test_admin_user_id');
  GET DIAGNOSTICS affected = ROW_COUNT;
  IF affected <> 1 THEN RAISE EXCEPTION 'Administrator UPDATE of owned preferences was not authorized.'; END IF;

  INSERT INTO public.wagers SELECT * FROM pg_temp.courtside_test_admin_insert;
  DELETE FROM public.wagers WHERE id::text = current_setting('courtside.test_wager_id');
  GET DIAGNOSTICS affected = ROW_COUNT;
  IF affected <> 1 THEN RAISE EXCEPTION 'Administrator DELETE of the selected wager was not authorized.'; END IF;
END;
$administrator_checks$;

ROLLBACK;
