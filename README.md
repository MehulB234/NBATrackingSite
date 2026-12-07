# Mehul 26/27 NBA Tracker

Mehul 26/27 NBA Tracker is a public, read-only NBA betting analytics site with an exclusive administrator workspace. React, Vite, TypeScript, Recharts, and Supabase power the dashboard. Analytics are calculated from authorized Supabase wager data; the application does not create sample or production wagers.

## Local development

Requirements: Node.js 22 or later and npm.

```sh
npm install
cp .env.example .env.local
```

Set `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` in `.env.local`, then start Vite:

```sh
npm run dev
```

Only the project URL and publishable key belong in frontend configuration. `VITE_*` values are included in downloadable JavaScript. Never add a database password, secret API key, or service-role key to source code, `.env.local` committed files, or Vercel `VITE_*` settings.

## Public and administrator access

- The default application routes (`/`, `/history`, `/markets`, `/players`, `/timing`, `/collaboration`, and `/calendar`) are public and read-only.
- Public visitors can see historical, future, pending, and settled wagers, and use the existing search, filters, charts, and calendar.
- Public UI state uses a dedicated `PublicBet` type and the separate `src/data/publicBetRepository.ts` repository. It calls only `public.public_wagers_page`; it never queries the private tables or loads browser backups.
- Public results contain only wager ID, date, original/canonical player names, original pick, market, direction, line, American odds, stake, result, classification, dejuicer/hook/overnight flags, collaborators, and sportsbook. They exclude owner IDs, notes, aliases, preferences, emails, auth/session data, and internal timestamps. The public endpoint includes pending wagers; pending rows remain excluded from settled financial calculations.
- The database remains authoritative. Public pages refresh on request, when the app returns to the foreground, and on reconnect. Public data changes do not require a frontend deployment.
- Visitor theme preferences are stored under a separate browser-local key and do not read or modify the administrator’s cloud theme.
- `/login` is administrator sign-in only; registration and anonymous account creation remain disabled. A valid Supabase session is not sufficient for administrator access: the app waits for the database `public.is_courtside_admin()` result before mounting private data.
- The administrator sees the existing editable dashboard, Add Bets, Settings, migration, alias, import, and backup functionality. Private operations independently verify administrator authorization in the client repository, while RLS is the security boundary. Logging out returns to the public dashboard and unmounts the private workspace.
- Non-administrator authenticated users receive the same public wager interface as visitors. Direct `/add`, `/settings`, or migration-route navigation cannot bypass the database authorization check.

## Database security migration

The database migration and its rollback are version-controlled at:

- **Apply:** [`supabase/migrations/20261207000000_public_dashboard_admin_access.sql`](./supabase/migrations/20261207000000_public_dashboard_admin_access.sql)
- **Rollback:** [`supabase/rollback/20261207000000_restore_private_dashboard.sql`](./supabase/rollback/20261207000000_restore_private_dashboard.sql)
- **SQL Editor apply:** [`supabase/sql-editor/apply_public_dashboard_admin_access.sql`](./supabase/sql-editor/apply_public_dashboard_admin_access.sql)
- **SQL Editor rollback:** [`supabase/sql-editor/restore_private_dashboard.sql`](./supabase/sql-editor/restore_private_dashboard.sql)
- **Disposable staging data:** [`supabase/verification/prepare_public_dashboard_staging.sql`](./supabase/verification/prepare_public_dashboard_staging.sql)
- **Transactional verification procedure:** [`supabase/verification/public_dashboard_security_checks.sql`](./supabase/verification/public_dashboard_security_checks.sql)

**Neither the migration nor rollback has been executed.** Review and test both files against a separate staging Supabase project first. Before a production change:

1. Make and independently verify an access-controlled database backup.
2. Confirm the three existing tables, their columns, triggers, constraints, and current owner-only RLS behavior in staging.
3. Use either the unwrapped migration file with the normal migration runner, or the explicit `BEGIN`/`COMMIT` SQL Editor variant. Do not execute both.
4. Run the staging procedure below, including rollback and the before/after wager fingerprint comparison.
5. Apply the reviewed migration to production only after explicit approval and an approved maintenance window. No wager rows are changed by the migration.

The migration preflight verifies the configured administrator exists in `auth.users`, checks every required column on the three existing tables, refuses to proceed if the `courtside_private` schema already exists, and refuses to replace either public function when its signature is already present. The functions are created, not replaced. It snapshots existing policies, table/column grants, and RLS enabled/forced states in the non-API `courtside_private` schema before replacing policies. Its authorization table stores only the single designated administrator UUID (`c28a9eb6-2e0f-4424-85fd-c5a0f05e898f`); the UUID is not embedded in frontend code. The policy helper exposes only a boolean for the current authenticated caller.

All existing policies on `wagers`, `player_aliases`, and `user_preferences` are replaced (not supplemented). Authenticated table access is granted only with policies that require both the database administrator check and `auth.uid() = user_id`. Anonymous users receive no direct underlying-table permissions. The public read function is `SECURITY DEFINER`, owned by `postgres`, has a fixed `pg_catalog` search path, accepts only bounded pagination arguments, selects an explicit public projection, and binds results to the configured administrator row without accepting an owner identity from the caller.

The rollback reconstructs the snapshotted pre-migration table policies, table/column grants, and RLS flags, then removes only the migration’s functions and private configuration schema. In the same transaction, it compares every wager row before and after the rollback using bidirectional `EXCEPT ALL` checks; any difference raises an error and prevents a successful commit. Run it only as a deliberate rollback, in reverse migration order. Do not remove the snapshot tables before rollback.

### Exact SQL Editor staging procedure

Use a **new disposable Supabase project**, never production. The SQL below creates clearly synthetic test rows, and the verification procedure performs rollback-only test mutations. Delete the staging project after verification.

1. In the staging project, create two users in **Authentication → Users**: one administrator test user and one non-administrator test user. Use fresh accounts with no existing rows in `wagers`, `player_aliases`, or `user_preferences`; record their UUIDs. In a staging-only SQL Editor copy of the apply script, replace every occurrence of the repository’s configured administrator UUID with the staging administrator UUID. Do not save that staging substitution into the repository.
2. Open [`supabase/verification/prepare_public_dashboard_staging.sql`](./supabase/verification/prepare_public_dashboard_staging.sql), replace both instances of `REPLACE_WITH_DESIGNATED_STAGING_ADMIN_UUID`, and execute the **entire file** in the staging project’s SQL Editor as the database owner. It atomically creates two disposable wagers (one settled and one pending), one alias, and one preference for the test admin. It refuses to seed if that user already has rows. Confirm the final query returns both seeded wager IDs.
3. Record the baseline wager row count and fingerprint by running:

   ```sql
   SELECT count(*) AS wager_rows,
          md5(COALESCE(string_agg(to_jsonb(w)::text, E'\n' ORDER BY w.user_id::text, w.id::text), '')) AS wager_fingerprint
   FROM public.wagers AS w;
   ```

4. Regenerate the SQL Editor variants from the migration-tool sources with `npm run sql-editor:generate`. In SQL Editor, paste the complete contents of [`supabase/sql-editor/apply_public_dashboard_admin_access.sql`](./supabase/sql-editor/apply_public_dashboard_admin_access.sql), make the staging-only administrator UUID substitution, and run the complete query as the database owner. The file explicitly begins with `BEGIN;` and ends with `COMMIT;`. Do not select or execute only part of it. If any statement errors, do not continue: issue `ROLLBACK;` in that SQL Editor session and investigate before retrying.
5. Run the complete [`supabase/verification/public_dashboard_security_checks.sql`](./supabase/verification/public_dashboard_security_checks.sql) after replacing its admin and non-admin UUID placeholders. Its two seeded wager IDs are already configured. It tests anonymous read/mutation denial, non-admin isolation, admin access, pending-wager visibility, and the public-field allowlist; it ends with `ROLLBACK;`, so its temporary test mutations are not committed.
6. Re-run the baseline query and confirm both the row count and fingerprint match the original values.
7. In a separate SQL Editor execution, paste all of [`supabase/sql-editor/restore_private_dashboard.sql`](./supabase/sql-editor/restore_private_dashboard.sql) and run it as the database owner. The rollback wrapper is explicitly transactional and has its own in-transaction, bidirectional wager-row equivalence assertion. If it errors, do not commit; issue `ROLLBACK;` and retain the staging project for diagnosis.
8. Run the baseline query a final time. Confirm the wager count and fingerprint still match, then delete the disposable staging project.

The files under `supabase/migrations/` and `supabase/rollback/` are intentionally unwrapped for migration tooling. The SQL Editor variants are generated copies with explicit transaction boundaries; regenerate them after changing either source script. These procedures have not been run against Supabase.

## Security verification

### Public API read-only verifier

[`scripts/verify-public-api.mjs`](./scripts/verify-public-api.mjs) verifies public pagination and exact response field allowlisting, confirms anonymous callers cannot read the underlying tables, confirms an unrelated authenticated user receives no private rows, and checks that the configured administrator can read an existing owned wager. It sends `GET` requests plus a `POST` to the explicitly read-only `STABLE` public RPC; it sends **no database write request**.

Use a staging project, dedicated administrator and non-administrator test users, and an existing administrator wager. Put these values in an ignored local file such as `.env.public-check` (never commit it):

```dotenv
SUPABASE_URL=https://your-staging-project.supabase.co
SUPABASE_PUBLISHABLE_KEY=your-staging-publishable-key
PUBLIC_ADMIN_ACCESS_TOKEN=short-lived-admin-access-token
PUBLIC_ADMIN_USER_ID=designated-admin-auth-uuid
PUBLIC_ADMIN_WAGER_ID=existing-admin-wager-id
PUBLIC_OTHER_USER_ACCESS_TOKEN=short-lived-non-admin-access-token
PUBLIC_OTHER_USER_ID=non-admin-auth-uuid
```

Then run:

```sh
PUBLIC_VERIFY_ENV_FILE=.env.public-check npm run verify:public-api
```

The script does not print tokens, IDs, or wager contents. It does not test writes.

### Interactive staging verifier

For the configured staging project and test accounts, run this from a terminal attached to the repository:

```sh
npm run verify:public-api:staging
```

It prompts separately for both passwords with terminal echo disabled, authenticates the two configured staging accounts, and keeps access tokens in memory only. It never reads or changes `.env.local`, writes a credential file, or targets any host other than the configured staging Supabase project. In addition to the checks above, it requires the administrator RPC to return `true` for the administrator and `false` for the visitor, and confirms that the visitor can use the public wager RPC. Its HTTP requests are limited to authentication, read-only RPC calls, and GET requests; no wager or preference mutation is sent. Run it interactively; piped input is rejected.

### SQL policy and mutation checks

Use [`supabase/verification/public_dashboard_security_checks.sql`](./supabase/verification/public_dashboard_security_checks.sql) **only on staging**, following the exact SQL Editor procedure above. It requires the seeded admin wager, alias, preference, and pending wager, plus a separate test user with no rows in the private tables. It starts a transaction, creates only temporary fixture copies, tests anonymous reads and mutations, unauthorized reads/inserts/updates/deletes, administrator reads and writes, the public field allowlist, and pending-wager visibility, then ends with `ROLLBACK`. If any assertion fails, stop and explicitly roll back before closing the session.

Do not use the transactional mutation checks against production. The API verifier is read-only and can be run separately against staging.

## Financial integrity and data privacy

The calculation engine in `src/utils/analytics.ts` remains shared by public and administrator dashboards. It preserves American-odds settlement, fractional stakes, push and pending treatment, official record exclusions for ladders/lottos, hooks, combination/parlay distinctions, timing/collaboration/player analytics, chronological streak conventions, and drawdown. Historical expected values remain tests, not UI constants.

The historical wager fixture remains available only to regression tests. `vite.config.ts` prevents it entering the production module graph; source maps are disabled; the production build scans all emitted assets. The database, not a downloaded JavaScript bundle, is the source of public wager data. Public display fields are intentionally public, so treat public pick/player/collaborator/sportsbook values as publishable when entering or correcting wagers. Private notes are not selected by the public function or included in the public TypeScript model.

## Backups and recovery

The administrator can use **Settings → Data & storage** to export CSV/JSON backups and restore a validated backup using merge or replace. Keep backups in an access-controlled location. The application does not remove local backups after migration or restore. A failed multi-row operation is surfaced; reload the confirmed cloud state and review before retrying.

The existing schema has no transaction/RPC contract for multi-row imports, alias migration, or backup restore. Those workflows can partially commit if a later request fails. Stale-write checks and RLS prevent silent overwrites/unauthorized access, but a partial operation may need manual review and retry. This is a known limitation; do not assume automatic rollback for multi-request operations.

## Vercel deployment

1. Import the repository into Vercel.
2. Use build command `npm run build` and output directory `dist`.
3. Set only `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY`.
4. Configure Supabase Auth Site URL and approved redirect URLs for the exact production domain. Keep sign-up and anonymous authentication disabled.
5. Review and apply the database migration separately, only after staging verification and approval. The application deployment does not execute SQL.
6. Confirm the production public API verifier and browser smoke checks after the database change.

[`vercel.json`](./vercel.json) rewrites SPA paths to the Vite entry point. Production source maps are disabled. `npm run build` type-checks, builds, and scans emitted files for historical fixture content.

## Validation

```sh
npm test
npm run lint
npm run build
git diff --check
```

Database migrations, rollback SQL, live API verification, production records, and Vercel deployment are separate manual operations; automated tests use mocked Supabase clients and isolated fixtures.
