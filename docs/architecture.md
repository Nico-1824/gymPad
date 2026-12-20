# Architecture

## Overview

A single-page Vue app served by Vercel talks directly to Supabase with the publishable key. Row Level Security is the authorization layer. Server-side work runs in Supabase (edge functions + pg_cron) and in stateless Vercel Serverless Functions under `gym-pad-frontend/api/` for the remote MCP bulk-import endpoint.

```
View / Component ─▶ Composable ─▶ src/api/* ─▶ Supabase (Postgres + RLS)
                         │
                         └▶ src/util/* (localStorage, alerts, push)
```

## Auth and routing

- `src/router/index.ts` marks authenticated routes with `meta.requiresAuth`. A `beforeEach` guard checks `supabase.auth.getSession()`, sends signed-out users on protected routes to `/login` (preserving safe internal `?redirect=` targets), and sends signed-in users away from `/login`.
- Routes: `/` (renders `LandingPage` when signed out, `DashboardPage` when signed in), `/login`, `/workouts/:id`, `/settings`, `/oauth/consent`, plus a catch-all redirect to `/`.
- `App.vue` reacts to auth changes. On sign-in it loads preferences. On sign-out (`{ scope: 'local' }` so browser sign-out does not revoke external OAuth clients) it cancels any running rest timer, deletes/unsubscribes the device's push subscription, resets preferences, and calls `clearAppStorage()`, which removes every `gympad:` localStorage key.

## State

- **Preferences:** `usePreferences` holds a module-level ref that the whole app shares. Updates are optimistic and roll back if the save fails.
- **Set progress & daily exercise swaps:** `useSetProgress` keeps how many sets of each exercise are done today in localStorage (`gympad:done:<workoutId>:<YYYY-MM-DD>`), and `useExerciseSwaps` stores today-only exercise swaps in localStorage (`gympad:swaps:<workoutId>:<YYYY-MM-DD>`). Neither is sent to the server, entries from earlier days are pruned, and clicking Reset clears both. When a user opens the inline Swap panel on `ExerciseCard`, `api/recommendations.ts` reads `is_suggestion = true` rows for the exercise's specific `muscle_group` directly from Postgres (running `classify-exercise` once on demand if unclassified, with a 14-muscle picker fallback); users can swap for today (hiding the original saved weight) or pre-fill `ExerciseForm` to add the alternative to their workout plan.
- **Workout completion & weight snapshots:** `util/workoutCompletion.recordCompletion` calls the `schedule_workout_snapshot` RPC, which moves `workouts.last_completed_at` forward and schedules (or debounces) a row in `pending_workout_snapshots` for 1 hour later. Once a workout reaches `≥50%` done, any additional set logged, exercise completed, or exercise edited resets the 1-hour timer; clicking Reset calls `cancelPendingCompletion`. A minute-level `pg_cron` job (`flush-workout-snapshots`) claims due rows and snapshots weighted exercises into `exercise_weight_logs`. If the write fails offline, `gympad:pending-done:<id>` is queued and flushed on dashboard load (writing logs immediately if >1 hour has elapsed).
- **Dashboard progress metrics & muscle classification:** Creating/renaming an exercise or bulk-importing exercises triggers the `classify-exercise` Edge Function asynchronously (`Supabase.ai.Session('gte-small')` + `pgvector` HNSW lookup against `exercise_muscle_catalog`), updating `exercises.muscle_group` under RLS. On dashboard load, `DashboardPage.vue` reads only indexed `exercise_weight_logs` and computes 30-day cumulative gains and top improving muscle groups in `util/progressMetrics.ts` with zero AI or vector calls on read.
- **Freshness:** `util/lastDone` turns `last_completed_at` into "Last done …" text and a `fresh | aging | stale` level that drives the card glow (aging from day 5, stale after day 10).

## Rest timer and push notifications

The timer runs locally. A copy on the server makes sure a push still arrives when the app is closed.

1. `useRestTimer.startFromTap` starts local clocks, saves the timer in `gympad:rest-timer` so it survives a reload, and from the user's tap unlocks audio and asks for notification permission.
2. If push is enabled (`util/push.pushEnabled`: VAPID key set, permission granted), the device's push subscription is upserted via the `save_push_subscription` RPC, and the timer end is mirrored to `rest_timers` (`api/restPush.saveRestEnd`).
3. When the timer ends locally: if the app is visible it beeps and vibrates, otherwise it shows a local notification.
4. Server side: a pg_cron job runs every second and, if any `rest_timers.ends_at <= now()`, POSTs to the `send-rest-over` edge function with the `x-cron-secret` header.
5. `send-rest-over` deletes the timer rows that are due (deleting them claims them, so each is sent once), looks up those users' subscriptions, and sends web pushes (TTL 60s, high urgency). Subscriptions that return 404/410 are deleted.
6. `public/sw.js` shows the push and focuses the app when the notification is tapped.

Cancelling a timer deletes the server row (`deleteRestEnd`), so no push is sent.

## Remote MCP bulk import

External AI assistants (ChatGPT, Claude, Gemini, etc.) connect to GymPad over Streamable HTTP at `/api/mcp` (`gym-pad-frontend/api/mcp.ts`).

1. Unauthenticated requests return `401` with `WWW-Authenticate: Bearer resource_metadata="https://<origin>/.well-known/oauth-protected-resource/api/mcp"`.
2. `/.well-known/oauth-protected-resource` and `/.well-known/oauth-protected-resource/api/mcp` rewrite to `api/oauth-protected-resource.ts`, advertising Supabase Auth (`https://<project-ref>.supabase.co/auth/v1`) as the OAuth 2.1 authorization server (PKCE + Dynamic Client Registration).
3. Users approve or deny access at `/oauth/consent` (`OAuthConsentPage.vue`) and can revoke connected clients later in `/settings` (`SettingsPage.vue`).
4. `/api/mcp` verifies the Bearer token with `supabase.auth.getUser(token)`, creates a user-scoped Supabase client with the publishable key (no service role key), and exposes a single `import_workouts` tool (`dry_run: true` by default).
5. Dry runs rate-limit via `consume_mcp_import_rate_limit(true)` and return a normalized create/merge preview (`kg → lbs` converted and rounded). Commits (`dry_run: false`) call the `bulk_import_workouts` Postgres RPC so all creates/merges execute atomically under RLS.

## Deployment

- CI/CD pipeline: `.github/workflows/ci.yml` runs on pull requests and pushes to `main` in two sequential jobs — `Build` (`npm run lint:check`, `npm run type-check`, `npm run build-only`) followed by `Test` (`npm run test:unit -- --run`). GitHub branch protection on `main` should require both the `Build` and `Test` status checks (and block direct pushes) so Vercel's native GitHub integration only deploys verified merges to production.
- Frontend & MCP API: Vercel, configured in `gym-pad-frontend/vercel.json` (routes `/api/*` and `/.well-known/oauth-protected-resource*` to Vercel Functions, rewrites remaining paths to `index.html`, and enforces a strict CSP). **Adding a new external origin requires updating `connect-src` in the CSP.**
- Client env: `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY`, `VITE_VAPID_PUBLIC_KEY`.
- Optional MCP server env: `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY` (fall back to `VITE_*`), `MCP_PUBLIC_ORIGIN`.
- Edge function secrets: `VAPID_SUBJECT`, `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `CRON_SECRET`. The cron job reads the matching `rest_over_cron_secret` from Vault.
