# Repository Privacy and Security Review

**Review date:** 2026-12-07
**Purpose:** Assess privacy and security risks before changing this repository from private to public.

## Scope and limitations

The review covered tracked files in the local working tree and the locally available branches, tags, and reachable Git history. No Supabase project or remote service was contacted. The audit did not change application code, credentials, repository settings, or Git history. This report is the only file added for the selected follow-up.

Remote-only branches, server-side hidden refs, forks, caches, and content previously copied elsewhere were not independently inspected. There are no Git tags in the locally inspected repository.

## Findings

| # | Severity | File | Lines | Finding | Confidence |
|---|----------|------|-------|---------|------------|
| 1 | 🟡 MEDIUM | Git commit metadata (reachable history) | — | Personal email addresses appear in author/committer metadata and remain visible in reachable history. | 10/10 |
| 2 | 🟡 MEDIUM | `src/data/historicalBets.ts` | — | A tracked test fixture exposes 146 dated wager records and related player, pick, stake, odds, result, and collaborator details in source and history. Excluding it from production assets does not protect it when the repository itself is public. | 9/10 |
| 3 | ⚪ LOW | `README.md`; `scripts/check-production-privacy.mjs`; `supabase/migrations/20261207000000_public_dashboard_admin_access.sql`; `supabase/sql-editor/apply_public_dashboard_admin_access.sql` | — | The administrator Auth UUID appears in source, documentation, and history. It is an identifier, not an authentication credential, and does not by itself bypass authorization or Row Level Security. | 9/10 |

### 1. Commit metadata contains personal email addresses

Personal email addresses are present in author/committer metadata across reachable commits, including early commits `8116982`, `63ac018`, and `5da943c`, and later history through `f7b564d`. The values are intentionally omitted from this report.

**Remediation:** Before public release, rewrite the repository history to replace the addresses with privacy-preserving identities. Configure a privacy-preserving Git author and committer identity for future commits. If the repository has already been shared publicly, rewriting history does not remove copies in forks, caches, or existing clones.

### 2. Historical wager fixture is publicly disclosable from source

`src/data/historicalBets.ts` contains 146 dated wagers and associated player/pick, stake, odds, result, and collaborator information. The fixture was introduced in `63ac018` and remains in `f7b564d`. The audit found no private notes, owner IDs, or authentication fields in the fixture.

The production asset privacy check excludes the fixture from the downloadable application bundle, but the tracked source and Git history would become accessible if the repository becomes public.

**Remediation:** Confirm that every included wager and associated detail is approved for public disclosure. Otherwise replace the fixture with synthetic or minimized test data and remove the historical records from all reachable Git history.

### 3. Administrator UUID appears in source and documentation

The administrator UUID is present in the listed files and remains in history, including commits `a54c152` and `635c3cd`. An Auth UUID alone is not a password, token, or service credential and does not bypass the database authorization checks or RLS.

**Remediation:** If the identifier is not intended for public disclosure, move its configuration out of committed documentation/source and remove it from reachable history. This is privacy hardening; the audit did not find evidence that disclosure of the UUID alone compromises authorization.

## Other checks

- No Supabase secret/service-role keys, database passwords, or live authentication tokens were identified in tracked files or reachable local history.
- Supabase `sb_publishable_` keys are publishable client credentials, not secret/service-role keys.
- `.env.local` is ignored and contains Vite Supabase configuration; no secret credential was identified in the tracked tree.
- No tracked JSON backups or database exports were identified.
- The production bundle privacy check excludes the historical wager fixture and administrator UUID from current emitted assets. This does not mitigate disclosure through public source or Git history.

## Release recommendation

**Hold public release pending review.** First determine whether the historical wager records are approved for disclosure and address the personal commit-email metadata. If wager data is not approved for disclosure, replace it and purge it from reachable history. The administrator UUID is a low-severity privacy concern and is not, by itself, an authorization compromise. The audit found no actual Supabase secret, service-role key, database password, or live access token.
