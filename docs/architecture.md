# Architecture

## Overview

A single-page Vue app served by Vercel (all routes rewrite to `index.html`) talks directly to Supabase with the publishable key. There is no custom backend. Row Level Security is the authorization layer. Server-side work only runs in Supabase (edge functions + pg_cron).

```
View / Component ─▶ Composable ─▶ src/api/* ─▶ Supabase (Postgres + RLS)
                         │
                         └▶ src/util/* (localStorage, alerts, push)
```

## Auth and routing

- `src/router/index.ts` marks routes with `meta.requiresAuth`. A `beforeEach` guard checks `supabase.auth.getSession()`, sends signed-out users to `/login`, and sends signed-in users away from `/login`.
- Routes: `/login`, `/` (dashboard), `/workouts/:id`, `/settings`.
- `App.vue` reacts to auth changes. On sign-in it loads preferences. On sign-out it cancels any running rest timer, deletes/unsubscribes the device's push subscription, resets preferences, and calls `clearAppStorage()`, which removes every `gympad:` localStorage key.

## State

- **Preferences:** `usePreferences` holds a module-level ref that the whole app shares. Updates are optimistic and roll back if the save fails.
- **Set progress:** `useSetProgress` keeps how many sets of each exercise are done today in localStorage (`gympad:done:<workoutId>:<YYYY-MM-DD>`). It is never sent to the server, and entries from earlier days are pruned.
- **Workout completion:** `util/workoutCompletion.recordCompletion` writes `workouts.last_completed_at`. If the write fails, it stores `gympad:pending-done:<id>` and the dashboard retries with `flushPendingCompletions()`. The update only moves `last_completed_at` forward.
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

## Deployment

- Frontend: Vercel, configured in `gym-pad-frontend/vercel.json` (SPA rewrite + strict CSP). **Adding a new external origin requires updating `connect-src` in the CSP.**
- Client env: `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY`, `VITE_VAPID_PUBLIC_KEY`.
- Edge function secrets: `VAPID_SUBJECT`, `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `CRON_SECRET`. The cron job reads the matching `rest_over_cron_secret` from Vault.
