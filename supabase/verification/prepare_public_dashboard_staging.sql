BEGIN;

DO $seed_disposable_staging_data$
DECLARE
  admin_user_id uuid := 'REPLACE_WITH_DESIGNATED_STAGING_ADMIN_UUID';
  settled_wager_id text := '11111111-1111-4111-8111-111111111101';
  pending_wager_id text := '11111111-1111-4111-8111-111111111102';
  wager_id_type text;
  collaborators_type text;
  collaborators_expression text;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM auth.users WHERE id = admin_user_id) THEN
    RAISE EXCEPTION 'Create the designated staging admin in Supabase Auth and replace the UUID placeholder.';
  END IF;
  IF EXISTS (SELECT 1 FROM public.wagers WHERE user_id = admin_user_id)
     OR EXISTS (SELECT 1 FROM public.player_aliases WHERE user_id = admin_user_id)
     OR EXISTS (SELECT 1 FROM public.user_preferences WHERE user_id = admin_user_id) THEN
    RAISE EXCEPTION 'The staging admin must have no existing rows; use a fresh disposable Auth user.';
  END IF;

  SELECT pg_catalog.format_type(attribute.atttypid, attribute.atttypmod)
  INTO wager_id_type
  FROM pg_catalog.pg_attribute AS attribute
  WHERE attribute.attrelid = 'public.wagers'::regclass
    AND attribute.attname = 'id'
    AND attribute.attnum > 0
    AND NOT attribute.attisdropped;
  IF wager_id_type NOT IN ('uuid', 'text') AND wager_id_type NOT LIKE 'character varying%' THEN
    RAISE EXCEPTION 'Unsupported staging wagers.id type: %.', wager_id_type;
  END IF;

  SELECT pg_catalog.format_type(attribute.atttypid, attribute.atttypmod)
  INTO collaborators_type
  FROM pg_catalog.pg_attribute AS attribute
  WHERE attribute.attrelid = 'public.wagers'::regclass
    AND attribute.attname = 'collaborators'
    AND attribute.attnum > 0
    AND NOT attribute.attisdropped;
  collaborators_expression := CASE collaborators_type
    WHEN 'text[]' THEN 'ARRAY[]::text[]'
    WHEN 'character varying[]' THEN 'ARRAY[]::character varying[]'
    WHEN 'jsonb' THEN '''[]''::jsonb'
    ELSE NULL
  END;
  IF collaborators_expression IS NULL THEN
    RAISE EXCEPTION 'Unsupported staging wagers.collaborators type: %.', collaborators_type;
  END IF;

  EXECUTE pg_catalog.format(
    'INSERT INTO public.wagers (
      user_id, id, date, original_player_name, canonical_player_name, original_pick,
      market, direction, line, odds_american, stake_units, result, classification,
      is_dejuicer_parlay, is_hook_loss, overnight, collaborators, sportsbook, notes,
      created_at, updated_at
    ) VALUES (
      %L::uuid, %L::%s, %L, %L, %L, %L, %L, %L, %L, %L, %L, %L, %L,
      false, false, false, %s, NULL, NULL, now(), now()
    )',
    admin_user_id,
    settled_wager_id,
    wager_id_type,
    '2026-12-01',
    'Staging Player',
    'Staging Player',
    'Staging Player over 1.5 points',
    'PTS',
    'over',
    1.5,
    -110,
    1.0,
    'win',
    'official',
    collaborators_expression
  );

  EXECUTE pg_catalog.format(
    'INSERT INTO public.wagers (
      user_id, id, date, original_player_name, canonical_player_name, original_pick,
      market, direction, line, odds_american, stake_units, result, classification,
      is_dejuicer_parlay, is_hook_loss, overnight, collaborators, sportsbook, notes,
      created_at, updated_at
    ) VALUES (
      %L::uuid, %L::%s, %L, %L, %L, %L, %L, %L, %L, %L, %L, %L, %L,
      false, false, false, %s, NULL, NULL, now(), now()
    )',
    admin_user_id,
    pending_wager_id,
    wager_id_type,
    '2026-12-02',
    'Staging Player',
    'Staging Player',
    'Staging Player over 2.5 rebounds',
    'REB',
    'over',
    2.5,
    -105,
    0.5,
    'pending',
    'official',
    collaborators_expression
  );

  INSERT INTO public.player_aliases (user_id, alias, canonical_name)
  VALUES (admin_user_id, 'Staging Alias', 'Staging Player');
  INSERT INTO public.user_preferences (user_id, theme, migration_completed, updated_at)
  VALUES (admin_user_id, 'light', false, now());
END;
$seed_disposable_staging_data$;

SELECT id, date, result, stake_units
FROM public.wagers
WHERE user_id::text = 'REPLACE_WITH_DESIGNATED_STAGING_ADMIN_UUID'
  AND id::text IN (
    '11111111-1111-4111-8111-111111111101',
    '11111111-1111-4111-8111-111111111102'
  )
ORDER BY date, id;

COMMIT;
