# Database

Supabase Postgres, all tables in `public`, RLS enabled everywhere. Clients connect as `authenticated`; `anon` has no table access. Owner columns default to `auth.uid()`, so the client never sends `user_id`.

## Tables

### workouts
| Column | Type | Notes |
|---|---|---|
| workout_id | bigint identity | PK |
| user_id | uuid | default `auth.uid()`, FK `auth.users` on delete cascade |
| workout_name | varchar | trimmed length 1–100 |
| created_at | timestamptz | default `now()`, used for ordering |
| last_completed_at | timestamptz null | only moved forward by `recordWorkoutDone` |

Policy `own workouts` (ALL): `user_id = auth.uid()`.

### exercises
| Column | Type | Notes |
|---|---|---|
| exercise_id | bigint identity | PK |
| workout_id | bigint | FK `workouts` on delete cascade |
| name | varchar | trimmed length 1–100 |
| sets | smallint | 1–20 |
| reps | smallint | 1–999 |
| weight | smallint null | 0–9999 |
| muscle_group | varchar(20) null | one of `Chest`, `Lats`, `Upper Back`, `Lower Back`, `Delts`, `Rear Delts`, `Biceps`, `Triceps`, `Forearms`, `Quads`, `Hamstrings`, `Glutes`, `Calves`, `Core` |
| created_at | timestamptz | default `now()`, used for ordering |

Policy `own exercises` (ALL): the parent workout must belong to `auth.uid()`.
These limits are mirrored in `src/util/exerciseLimits.ts`. Change both together.

### user_preferences
| Column | Type | Notes |
|---|---|---|
| user_id | uuid | PK, default `auth.uid()`, FK on delete cascade |
| show_rest_timer | boolean | default `true` |
| updated_at | timestamptz | default `now()` |

Policies: select, insert, and update own row (no delete). The client upserts on `user_id`. A missing row means defaults (`DEFAULT_PREFERENCES`).

### push_subscriptions
One row per device (capped at 5 per user). PK `endpoint` (HTTPS, ≤ 2048 chars, restricted to standard Web Push service hosts), plus `user_id`, `p256dh` (16–256 base64/base64url chars), `auth` (8–128 base64/base64url chars), `created_at`.
Clients can select and delete their own rows (sign-out deletes the current device's row). Inserts go only through `save_push_subscription` (security definer), which upserts on `endpoint`, reassigns the device to the current user, and evicts oldest rows beyond 5 per user.

### rest_timers
At most one running rest per user: PK `user_id`, `ends_at`, `label` (≤ 200 chars). Clients have full access to their own row. The edge function deletes rows once their push is sent.

### mcp_import_requests
Recent MCP import calls per user for sliding-window rate limiting (`request_id`, `user_id`, `dry_run`, `created_at`), indexed on `(user_id, created_at desc)`. RLS allows `authenticated` to `select` their own rows only; inserts and pruning happen exclusively inside `consume_mcp_import_rate_limit` (security definer) so users cannot reset their own rate limit.

### exercise_weight_logs
Point-in-time weight snapshots captured 1 hour after workout activity (`log_id`, `user_id`, `workout_id`, `exercise_id` nullable on delete set null, `exercise_name`, `muscle_group`, `weight`, `completed_at`). Indexed on `(user_id, completed_at desc)`, `(user_id, exercise_id, completed_at desc)`, `(workout_id)`, and `(exercise_id)`, with a partial unique index on `(user_id, workout_id, exercise_id, completed_at)` to prevent duplicate offline flushes. RLS grants `authenticated` `select` and `insert` on own rows (insert verifies parent workout ownership).

### pending_workout_snapshots
At most one pending weight snapshot per workout (`workout_id` PK, `user_id`, `completed_at`, `snapshot_at`), indexed on `(snapshot_at)` and `(user_id)`. RLS grants `authenticated` full access to own rows (verifying parent workout ownership). Claimed and deleted by `flush_due_workout_snapshots()`.

### exercise_muscle_catalog
Reference table of canonical gym exercises (`id`, `canonical_name`, `muscle_group`, `is_suggestion`, `embedding extensions.vector(384)`), indexed with HNSW (`extensions.vector_cosine_ops`) for RAG lookup and a partial B-tree index on `(muscle_group, canonical_name) where is_suggestion = true` for swap recommendations. Aliases/abbreviations (`OHP`, `RDL`, alternate spellings) have `is_suggestion = false` so they aid RAG matching without appearing as duplicate recommendations. RLS grants read-only `select` to `authenticated`.

## Functions and jobs

- `save_push_subscription(device_endpoint, device_p256dh, device_auth)`: executable by `authenticated` only.
- `consume_mcp_import_rate_limit(is_dry_run)`: security definer, pinned `search_path`, executable by `authenticated` only. Enforces 20 MCP import calls per 10-minute sliding window per user using a per-user advisory lock.
- `bulk_import_workouts(workouts_payload)`: security invoker, pinned `search_path`, executable by `authenticated` only. Validates batch limits (≤ 25 workouts, ≤ 50 exercises/workout, ≤ 250 total exercises, ≤ 256 KB), consumes the rate limit, atomically creates or merges workouts/exercises under RLS, and returns `created_exercises` for background muscle-group classification.
- `create_workout_with_exercises(new_workout_name, new_exercises jsonb)`: security invoker, so RLS applies. Creates a workout and 1–10 exercises in one transaction for the bulk import and returns the new `workout_id`. Executable by `authenticated` only. Its exercises share one `created_at`, so the client also orders exercises by `exercise_id`.
- `schedule_workout_snapshot(target_workout_id, completion_time)`: security invoker, pinned `search_path`, executable by `authenticated` only. Moves `workouts.last_completed_at` forward and upserts a debounced 1-hour entry in `pending_workout_snapshots` (or inserts `exercise_weight_logs` immediately if an offline completion is already >1 hour old).
- `flush_due_workout_snapshots()`: security definer, pinned `search_path`, revoked from `public`, `anon`, and `authenticated`. Atomically claims due rows from `pending_workout_snapshots` and inserts one `exercise_weight_logs` row per weighted exercise.
- `match_exercise_muscle_group(query_embedding, min_similarity)`: security invoker, pinned `search_path`, executable by `authenticated` and `service_role`. Runs nearest-neighbor cosine lookup on `exercise_muscle_catalog`.
- `sync_send_rest_over_cron()` / `sync_flush_workout_snapshots_cron()`: `security definer` trigger functions with pinned `search_path`, revoked from `public`, `anon`, and `authenticated`. Fired `after insert or delete for each statement` on `rest_timers` and `pending_workout_snapshots`, serialized with `pg_advisory_xact_lock`, to toggle `cron.job.active` on demand.
- pg_cron `send-rest-over`: runs every second only while `rest_timers` is non-empty (paused automatically when empty), and calls the edge function only when a timer is due.
- pg_cron `flush-workout-snapshots`: runs every minute only while `pending_workout_snapshots` is non-empty (paused automatically when empty), and executes `public.flush_due_workout_snapshots()`.
- pg_cron `purge-cron-run-log`: daily at 03:00, keeps one day of `cron.job_run_details`.
- Edge function `supabase/functions/send-rest-over`: uses the service role and is guarded by the `x-cron-secret` header.
- Edge function `supabase/functions/classify-exercise`: generates 384-dim `gte-small` embeddings, queries `match_exercise_muscle_group`, and updates `exercises.muscle_group` under the caller's user JWT and RLS (plus `x-cron-secret`-guarded admin catalog seeding, exercise backfill with weight-log syncing, and weight-log backfill).

## Migration workflow

1. Write `supabase/migrations/YYYYMMDDHHMMSS_short_name.sql`.
2. New tables: enable RLS, add policies on `(select auth.uid())`, revoke from `anon`, grant only what the client needs, and add a table comment.
3. Update `src/types/` and the column strings in `src/api/` to match.
4. Show the SQL to the user and apply it via Supabase MCP `apply_migration` only after they confirm.
5. Run Supabase advisors (`get_advisors`) for security and performance after applying.

## Known gap

`workouts`, `exercises`, and `user_preferences` were created in the dashboard, so no migration file covers them. Only the push and rest tables are in `supabase/migrations/`. A baseline migration would make the schema reproducible.
