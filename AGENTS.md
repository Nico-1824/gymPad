# GymPad

A gym tracking app for workout plans, exercises, and weights. The product goal is simplicity: every screen should be obvious without explanation. Prefer fewer, clearer features over configurable ones.

Stack: Vue 3 + TypeScript (Vite), Supabase (Postgres, Auth, Edge Functions, pg_cron), hosted on Vercel as a PWA.

## Layout

All app code lives in `gym-pad-frontend/`.

| Path | Put here |
|---|---|
| `src/api/` | The only place that calls Supabase. One file per domain (`workouts.ts`, `preferences.ts`, `restPush.ts`). Functions throw on error. |
| `src/composables/` | Stateful logic shared by views, named `use*`. Module-level refs for app-wide state (see `usePreferences`). |
| `src/util/` | Pure helpers and browser glue (localStorage, alerts, push). New logic here gets a spec. |
| `src/components/` | Reusable UI pieces (cards, forms, timer). |
| `src/views/` | Routed pages; routes live in `src/router/index.ts`. |
| `src/types/` | Shared types mirroring DB rows (`Workout`, `Exercise`, `Preferences`). |
| `src/__tests__/` | Vitest specs, `<module>.spec.ts`. |
| `public/sw.js` | Service worker: handles `push` and `notificationclick`. |
| `supabase/migrations/` | SQL migrations, `YYYYMMDDHHMMSS_name.sql`. |
| `supabase/functions/` | Deno edge functions. |

## Commands

Run from `gym-pad-frontend/`:

- `npm run dev`: local dev server
- `npm run type-check`
- `npm run lint`: oxlint + eslint, auto-fixes
- `npm run test:unit -- --run`
- `npm run build`

**Before calling a task done:**
1. Type-check, lint, and tests must pass.
2. If the change touches code, SQL, or edge functions, run the `/security-review` skill on the diff. Fix real findings, or report them to the user if they are out of scope. Docs-only changes skip this.
3. If you changed UI, say what you could not verify visually.

## Workflow for features and fixes

Skip this workflow for trivial edits (copy tweaks, docs, styling nudges, config).

- Before writing code for a new feature or bug fix, run the `/grill-me` skill and work through the questions with the user until they confirm a shared understanding.
- During grilling, ask the user whether they have tests in mind to develop against, and suggest tests worth writing for the feature.
- Ship new features and fixes with tests when a test adds real value: a component test for UI behavior, a spec for logic. Skip tests that would only restate the implementation.
- Keep security in mind while designing, not only at review time (see Security below).
- Split execution across dedicated subagents:
  1. **Implement**: one agent writes the code and tests.
  2. **Code review**: a separate agent reviews the diff for correctness, conventions, and security (including `/security-review`). Send real findings back to the implementing agent to fix.
  3. **Test**: a separate agent runs type-check, lint, and the test suite, and checks that the changes are covered. If anything fails, send it back to the implementing agent.
  4. **Summarize**: once review and tests pass, summarize the full dev process for the user (what was implemented, review findings and fixes, test results, and anything that could not be verified visually).

## Security

Beyond the Conventions and Database rules:

- Secrets (service role key, VAPID private key, cron secret) never appear in client code or `VITE_*` env vars.
- `security definer` functions set a pinned `search_path` and are granted only to the roles that need them.
- New edge functions are guarded by user auth or a shared secret header.
- After applying a migration, run Supabase `get_advisors` for security and performance and address the findings.

## Conventions

- **No comments.** This is enforced by `eslint-rules/no-comments.ts`. Make intent readable through names, e.g. `userIdIsFilledInByDatabaseDefault`, `rowLevelSecurityLimitsThisToOwnRow`.
- Named constants instead of magic numbers (`MAX_SETS`, `DEFAULT_REST_SECONDS`).
- Columns are listed explicitly in `select` strings (`WORKOUT_COLUMNS`), not `*`.
- `user_id` is never sent from the client; the DB default `auth.uid()` fills it and RLS scopes every query.
- localStorage keys must start with `APP_STORAGE_PREFIX` (`gympad:`) so logout clears them.
- Exercise limits in `src/util/exerciseLimits.ts` must match the DB check constraints.

## Database

- Schema changes go through a migration file in `supabase/migrations/`. Never change the schema ad hoc.
- Apply migrations with the Supabase MCP **only after the user confirms**.
- Every new table needs RLS enabled and policies scoped to `auth.uid()`.
- Read `docs/database.md` before touching tables, policies, or the cron job.

## Don't

- Read, print, or commit `.env` / `.env.local`.
- Call `supabase` directly from components or views.
- Merge PRs or push to `main` without being asked.

## More docs (read when relevant)

- `docs/architecture.md`: data flow, auth, offline handling, rest-timer push flow
- `docs/database.md`: tables, RLS, functions, cron, migration workflow
- `docs/adr/`: architecture decisions and why they were made
