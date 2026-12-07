# Courtside IQ

Courtside IQ is a private NBA betting analytics dashboard built with React, Vite, TypeScript, Tailwind CSS, Recharts, and Supabase. It calculates all financial and performance statistics from authenticated wager records; it does not generate sample wagers.

## Local development

Requirements: Node.js 22 or later and npm.

```sh
npm install
cp .env.example .env.local
```

Set the project URL and **publishable** key in `.env.local`, then start Vite:

```sh
npm run dev
```

Only `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` belong in frontend configuration. Vite embeds `VITE_*` values into public JavaScript. Never put a database password, secret API key, or service-role key in any `VITE_*` variable or deploy setting.

## Vercel deployment

1. Import the repository into Vercel.
2. Set the build command to `npm run build` and output directory to `dist`.
3. Add `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` to the Vercel Production environment (and Preview/Development only when those deployments should connect to Supabase).
4. Configure Supabase Auth's Site URL and allowed redirect URLs for the exact production domain and any approved preview domains. Keep public sign-up and anonymous sign-in disabled; create authorized users through the trusted Supabase administration workflow.
5. Deploy only after confirming the existing owner-only Row Level Security policies on `wagers`, `player_aliases`, and `user_preferences`. The application does not create, drop, or modify database tables or policies.

[`vercel.json`](./vercel.json) rewrites application routes to the Vite entry point so direct links and browser refreshes work. `npm run build` type-checks, builds the SPA, and scans every file in `dist/` (including any source maps) for the historical fixture's wager IDs and original pick descriptions. Production source maps are disabled.

## Authentication and data architecture

- `src/auth/` restores and monitors the Supabase session. Protected dashboard pages are not rendered before authentication succeeds; logout or session expiration unmounts the authenticated workspace.
- `src/data/supabaseClient.ts` constructs a persistent Supabase client from the two public Vite variables and reports missing configuration.
- `src/data/supabaseRepository.ts` validates database records, maps snake_case columns to the application model, paginates reads, and scopes every table operation to the authenticated user ID. RLS remains the authorization boundary.
- Wager edits and deletes use the `updated_at` value from the record shown to the user as a compare-and-set condition. Theme and alias updates also check their observed versions/current values. A conflict is surfaced for refresh/retry rather than silently overwriting a newer change.
- `src/components/AuthenticatedDashboard.tsx` loads cloud data, refreshes on return/online, and reports Saving, Synced, Offline, or Sync failed. Failed or partial writes remain visible and are refreshed from the cloud where possible.
- The one-time browser-to-cloud migration is only available after sign-in and requires explicit confirmation in the application. It verifies uploaded records before setting `migration_completed`; it never deletes the local backup.
- `src/data/historicalBets.ts` is retained as a regression fixture, not imported by the production application. The build privacy check verifies the fixture IDs and picks do not appear in downloadable output.
- UI and financial calculations remain in `src/pages/`, `src/components/`, and `src/utils/analytics.ts`. Financial rules are tested against the historical regression fixture.

The database schema is expected to already exist: `wagers`, `player_aliases`, and `user_preferences`, with the owner-only policies enabled. Do not add a service-role key to the browser or disable RLS.

## Read-only RLS verification

The verifier makes only `GET` requests. It checks that an unauthenticated request receives no wager rows, verifies two short-lived test-user tokens against their configured IDs, confirms user A can read a known existing test wager, and confirms user B cannot read that same row. It does not create or alter records.

Use a **non-production Supabase project**, two dedicated test users, and a known wager row that already exists for user A. The verifier intentionally refuses to treat an invalid token or missing owner row as a successful test. It never prints tokens or returned wager data.

Create an untracked local file such as `.env.rls-check` (ignored by Git) with:

```dotenv
SUPABASE_URL=https://your-test-project.supabase.co
SUPABASE_PUBLISHABLE_KEY=your-test-project-publishable-key
RLS_USER_A_TOKEN=short-lived-user-a-access-token
RLS_USER_A_ID=user-a-auth-uuid
RLS_USER_B_TOKEN=short-lived-user-b-access-token
RLS_USER_B_ID=user-b-auth-uuid
RLS_USER_A_WAGER_ID=existing-user-a-wager-id
```

Then run:

```sh
RLS_VERIFY_ENV_FILE=.env.rls-check npm run verify:rls
```

Use only a publishable key, never a service-role key. Keep the verification file outside version control and remove it when finished. Do not run this check against production unless the selected accounts and existing wager are explicitly approved for a read-only test.

## Backups

While signed in, open **Settings → Data & storage**:

- Export all wagers to CSV, or export the filtered ledger CSV from Bet History.
- Download a versioned JSON backup containing wagers, player aliases, and theme preference.
- To restore, select a JSON backup, review the validation and duplicate preview, choose merge or replace, and confirm. Replace requires an additional confirmation. Do not close the page until Supabase confirms the restore; a partial failure is reported and the current cloud state is reloaded where possible.

Keep downloaded backups in an access-controlled location. The application does not remove local backups after migration or cloud restore.

## Checks

```sh
npm test
npm run lint
npm run build
git diff --check
```
