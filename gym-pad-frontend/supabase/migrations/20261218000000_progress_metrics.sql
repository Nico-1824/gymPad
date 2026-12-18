create extension if not exists vector with schema extensions;

alter table public.exercises
    add column if not exists muscle_group varchar(20) null
    check (
        muscle_group is null
        or muscle_group in ('Chest', 'Back', 'Shoulders', 'Arms', 'Legs', 'Glutes', 'Core')
    );

create table public.exercise_weight_logs (
    log_id bigint generated always as identity primary key,
    user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
    workout_id bigint not null references public.workouts(workout_id) on delete cascade,
    exercise_id bigint null references public.exercises(exercise_id) on delete set null,
    exercise_name varchar(100) not null check (char_length(btrim(exercise_name)) between 1 and 100),
    muscle_group varchar(20) null check (
        muscle_group is null
        or muscle_group in ('Chest', 'Back', 'Shoulders', 'Arms', 'Legs', 'Glutes', 'Core')
    ),
    weight smallint not null check (weight >= 0 and weight <= 9999),
    completed_at timestamptz not null default pg_catalog.now()
);

comment on table public.exercise_weight_logs is 'point-in-time exercise weight snapshots captured 1 hour after workout activity for dashboard progress metrics';

create index exercise_weight_logs_user_completed_idx
    on public.exercise_weight_logs (user_id, completed_at desc);

create index exercise_weight_logs_user_exercise_completed_idx
    on public.exercise_weight_logs (user_id, exercise_id, completed_at desc);

create index exercise_weight_logs_workout_id_idx
    on public.exercise_weight_logs (workout_id);

create index exercise_weight_logs_exercise_id_idx
    on public.exercise_weight_logs (exercise_id);

create unique index exercise_weight_logs_dedupe_idx
    on public.exercise_weight_logs (user_id, workout_id, exercise_id, completed_at)
    where exercise_id is not null;

alter table public.exercise_weight_logs enable row level security;

revoke all on public.exercise_weight_logs from public, anon, authenticated;
grant select, insert on public.exercise_weight_logs to authenticated;

create policy "read own exercise weight logs"
    on public.exercise_weight_logs
    for select
    to authenticated
    using (user_id = (select auth.uid()));

create policy "insert own exercise weight logs"
    on public.exercise_weight_logs
    for insert
    to authenticated
    with check (
        user_id = (select auth.uid())
        and exists (
            select 1
            from public.workouts w
            where w.workout_id = exercise_weight_logs.workout_id
              and w.user_id = (select auth.uid())
        )
    );

create table public.pending_workout_snapshots (
    workout_id bigint primary key references public.workouts(workout_id) on delete cascade,
    user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
    completed_at timestamptz not null default pg_catalog.now(),
    snapshot_at timestamptz not null
);

comment on table public.pending_workout_snapshots is 'debounced workout weight snapshots scheduled 1 hour after the last set or edit';

create index pending_workout_snapshots_snapshot_at_idx
    on public.pending_workout_snapshots (snapshot_at);

create index pending_workout_snapshots_user_id_idx
    on public.pending_workout_snapshots (user_id);

alter table public.pending_workout_snapshots enable row level security;

revoke all on public.pending_workout_snapshots from public, anon, authenticated;
grant select, insert, update, delete on public.pending_workout_snapshots to authenticated;

create policy "manage own pending workout snapshots"
    on public.pending_workout_snapshots
    for all
    to authenticated
    using (user_id = (select auth.uid()))
    with check (
        user_id = (select auth.uid())
        and exists (
            select 1
            from public.workouts w
            where w.workout_id = pending_workout_snapshots.workout_id
              and w.user_id = (select auth.uid())
        )
    );

create or replace function public.schedule_workout_snapshot(
    target_workout_id bigint,
    completion_time timestamptz default pg_catalog.now()
)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
    snapshot_delay constant interval := interval '1 hour';
    max_clock_skew constant interval := interval '5 minutes';
    caller_id uuid := auth.uid();
    now_ts timestamptz := pg_catalog.now();
    effective_completed_at timestamptz;
    due_at timestamptz;
    owns_workout boolean;
begin
    if caller_id is null then
        raise exception 'authentication required' using errcode = '28000';
    end if;

    if completion_time is null or not pg_catalog.isfinite(completion_time) then
        raise exception 'completion_time must be a finite timestamp' using errcode = '22023';
    end if;

    select exists (
        select 1
        from public.workouts w
        where w.workout_id = target_workout_id
          and w.user_id = caller_id
    ) into owns_workout;

    if not owns_workout then
        return;
    end if;

    effective_completed_at := pg_catalog.least(completion_time, now_ts + max_clock_skew);

    update public.workouts
    set last_completed_at = effective_completed_at
    where workout_id = target_workout_id
      and user_id = caller_id
      and (last_completed_at is null or last_completed_at < effective_completed_at);

    due_at := effective_completed_at + snapshot_delay;

    if due_at <= now_ts then
        delete from public.pending_workout_snapshots
        where workout_id = target_workout_id
          and user_id = caller_id;

        insert into public.exercise_weight_logs (
            user_id,
            workout_id,
            exercise_id,
            exercise_name,
            muscle_group,
            weight,
            completed_at
        )
        select
            caller_id,
            target_workout_id,
            e.exercise_id,
            e.name,
            e.muscle_group,
            e.weight,
            effective_completed_at
        from public.exercises e
        where e.workout_id = target_workout_id
          and e.weight is not null
        on conflict (user_id, workout_id, exercise_id, completed_at) where exercise_id is not null do nothing;
    else
        insert into public.pending_workout_snapshots (workout_id, user_id, completed_at, snapshot_at)
        values (target_workout_id, caller_id, effective_completed_at, due_at)
        on conflict (workout_id) do update
            set completed_at = pg_catalog.greatest(public.pending_workout_snapshots.completed_at, excluded.completed_at),
                snapshot_at = pg_catalog.greatest(public.pending_workout_snapshots.snapshot_at, excluded.snapshot_at);
    end if;
end;
$$;

comment on function public.schedule_workout_snapshot(bigint, timestamptz) is 'updates last_completed_at and schedules or debounces a 1-hour weight snapshot for a workout (or writes immediately for old offline completions)';

revoke execute on function public.schedule_workout_snapshot(bigint, timestamptz) from public, anon;
grant execute on function public.schedule_workout_snapshot(bigint, timestamptz) to authenticated;

create or replace function public.flush_due_workout_snapshots()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
    inserted_rows integer;
begin
    with claimed as (
        delete from public.pending_workout_snapshots
        where snapshot_at <= pg_catalog.now()
        returning workout_id, user_id, completed_at
    ),
    inserted as (
        insert into public.exercise_weight_logs (
            user_id,
            workout_id,
            exercise_id,
            exercise_name,
            muscle_group,
            weight,
            completed_at
        )
        select
            c.user_id,
            c.workout_id,
            e.exercise_id,
            e.name,
            e.muscle_group,
            e.weight,
            c.completed_at
        from claimed c
        join public.workouts w
          on w.workout_id = c.workout_id
         and w.user_id = c.user_id
        join public.exercises e
          on e.workout_id = w.workout_id
        where e.weight is not null
        on conflict (user_id, workout_id, exercise_id, completed_at) where exercise_id is not null do nothing
        returning 1
    )
    select count(*) into inserted_rows from inserted;

    return inserted_rows;
end;
$$;

comment on function public.flush_due_workout_snapshots() is 'pg_cron worker that atomically claims due pending workout snapshots and inserts rows into exercise_weight_logs';

revoke all on function public.flush_due_workout_snapshots() from public, anon, authenticated;

select cron.schedule(
    'flush-workout-snapshots',
    '* * * * *',
    $$ select public.flush_due_workout_snapshots(); $$
);

create table public.exercise_muscle_catalog (
    id bigint generated always as identity primary key,
    canonical_name varchar(100) not null unique,
    muscle_group varchar(20) not null check (
        muscle_group in ('Chest', 'Back', 'Shoulders', 'Arms', 'Legs', 'Glutes', 'Core')
    ),
    embedding extensions.vector(384) null
);

comment on table public.exercise_muscle_catalog is 'canonical gym exercise catalog with 384-dim gte-small embeddings for pgvector muscle group classification';

create index exercise_muscle_catalog_embedding_hnsw_idx
    on public.exercise_muscle_catalog
    using hnsw (embedding extensions.vector_cosine_ops);

alter table public.exercise_muscle_catalog enable row level security;

revoke all on public.exercise_muscle_catalog from public, anon, authenticated;
grant select on public.exercise_muscle_catalog to authenticated;
grant select, update on public.exercise_muscle_catalog to service_role;

create policy "authenticated can read exercise muscle catalog"
    on public.exercise_muscle_catalog
    for select
    to authenticated
    using (true);

create or replace function public.match_exercise_muscle_group(
    query_embedding extensions.vector(384),
    min_similarity double precision default 0.86
)
returns table (
    canonical_name varchar(100),
    muscle_group varchar(20),
    similarity double precision
)
language sql
stable
security invoker
set search_path = ''
as $$
    select top_match.canonical_name, top_match.muscle_group, top_match.similarity
    from (
        select
            c.canonical_name,
            c.muscle_group,
            1 - (c.embedding operator(extensions.<=>) query_embedding) as similarity
        from public.exercise_muscle_catalog c
        where c.embedding is not null
        order by c.embedding operator(extensions.<=>) query_embedding asc
        limit 1
    ) as top_match
    where top_match.similarity >= min_similarity;
$$;

comment on function public.match_exercise_muscle_group(extensions.vector, double precision) is 'returns the nearest canonical exercise and muscle group meeting the cosine similarity threshold';

revoke execute on function public.match_exercise_muscle_group(extensions.vector, double precision) from public, anon;
grant execute on function public.match_exercise_muscle_group(extensions.vector, double precision) to authenticated, service_role;

insert into public.exercise_muscle_catalog (canonical_name, muscle_group) values
    ('Bench Press', 'Chest'),
    ('Barbell Bench Press', 'Chest'),
    ('Dumbbell Bench Press', 'Chest'),
    ('Incline Bench Press', 'Chest'),
    ('Incline Dumbbell Press', 'Chest'),
    ('Decline Bench Press', 'Chest'),
    ('Chest Press Machine', 'Chest'),
    ('Seated Chest Press', 'Chest'),
    ('Chest Fly', 'Chest'),
    ('Dumbbell Fly', 'Chest'),
    ('Cable Fly', 'Chest'),
    ('Cable Crossover', 'Chest'),
    ('Pec Deck', 'Chest'),
    ('Pec Deck Fly', 'Chest'),
    ('Push Up', 'Chest'),
    ('Weighted Push Up', 'Chest'),
    ('Chest Dip', 'Chest'),
    ('Smith Machine Bench Press', 'Chest'),
    ('Landmine Chest Press', 'Chest'),
    ('Dumbbell Pullover', 'Chest'),
    ('Floor Press', 'Chest'),

    ('Pull Up', 'Back'),
    ('Chin Up', 'Back'),
    ('Lat Pulldown', 'Back'),
    ('Cable Pulldown', 'Back'),
    ('Cable Pull Down', 'Back'),
    ('Single Arm Cable Pull Down', 'Back'),
    ('Wide Grip Lat Pulldown', 'Back'),
    ('Close Grip Lat Pulldown', 'Back'),
    ('Seated Cable Row', 'Back'),
    ('Barbell Row', 'Back'),
    ('Bent Over Row', 'Back'),
    ('Pendlay Row', 'Back'),
    ('Dumbbell Row', 'Back'),
    ('Single Arm Dumbbell Row', 'Back'),
    ('T-Bar Row', 'Back'),
    ('Chest Supported Row', 'Back'),
    ('Machine Row', 'Back'),
    ('Inverted Row', 'Back'),
    ('Straight Arm Pulldown', 'Back'),
    ('Cable Pullover', 'Back'),
    ('Deadlift', 'Back'),
    ('Conventional Deadlift', 'Back'),
    ('Rack Pull', 'Back'),
    ('Back Extension', 'Back'),
    ('Hyperextension', 'Back'),
    ('Face Pull', 'Back'),
    ('Barbell Shrug', 'Back'),
    ('Dumbbell Shrug', 'Back'),
    ('Meadows Row', 'Back'),
    ('Seal Row', 'Back'),

    ('Overhead Press', 'Shoulders'),
    ('OHP', 'Shoulders'),
    ('Barbell Overhead Press', 'Shoulders'),
    ('Military Press', 'Shoulders'),
    ('Shoulder Press', 'Shoulders'),
    ('Dumbbell Shoulder Press', 'Shoulders'),
    ('Seated Dumbbell Shoulder Press', 'Shoulders'),
    ('Machine Shoulder Press', 'Shoulders'),
    ('Arnold Press', 'Shoulders'),
    ('Push Press', 'Shoulders'),
    ('Lateral Raise', 'Shoulders'),
    ('Dumbbell Lateral Raise', 'Shoulders'),
    ('Cable Lateral Raise', 'Shoulders'),
    ('Machine Lateral Raise', 'Shoulders'),
    ('Front Raise', 'Shoulders'),
    ('Rear Delt Fly', 'Shoulders'),
    ('Reverse Pec Deck', 'Shoulders'),
    ('Bent Over Rear Delt Fly', 'Shoulders'),
    ('Upright Row', 'Shoulders'),
    ('Landmine Press', 'Shoulders'),
    ('Lu Raise', 'Shoulders'),

    ('Bicep Curl', 'Arms'),
    ('Barbell Curl', 'Arms'),
    ('Dumbbell Curl', 'Arms'),
    ('EZ Bar Curl', 'Arms'),
    ('Hammer Curl', 'Arms'),
    ('Incline Dumbbell Curl', 'Arms'),
    ('Preacher Curl', 'Arms'),
    ('Cable Curl', 'Arms'),
    ('Concentration Curl', 'Arms'),
    ('Spider Curl', 'Arms'),
    ('Reverse Curl', 'Arms'),
    ('Bayesian Cable Curl', 'Arms'),
    ('Tricep Pushdown', 'Arms'),
    ('Cable Tricep Pushdown', 'Arms'),
    ('Rope Pushdown', 'Arms'),
    ('Tricep Extension', 'Arms'),
    ('Overhead Tricep Extension', 'Arms'),
    ('Skull Crusher', 'Arms'),
    ('Lying Tricep Extension', 'Arms'),
    ('Close Grip Bench Press', 'Arms'),
    ('Tricep Dip', 'Arms'),
    ('Bench Dip', 'Arms'),
    ('Tricep Kickback', 'Arms'),
    ('JM Press', 'Arms'),
    ('Wrist Curl', 'Arms'),
    ('Forearm Curl', 'Arms'),

    ('Squat', 'Legs'),
    ('Barbell Back Squat', 'Legs'),
    ('Front Squat', 'Legs'),
    ('Goblet Squat', 'Legs'),
    ('Hack Squat', 'Legs'),
    ('Smith Machine Squat', 'Legs'),
    ('Pendulum Squat', 'Legs'),
    ('Box Squat', 'Legs'),
    ('Leg Press', 'Legs'),
    ('Leg Extension', 'Legs'),
    ('Leg Curl', 'Legs'),
    ('Lying Leg Curl', 'Legs'),
    ('Seated Leg Curl', 'Legs'),
    ('Hamstring Curl', 'Legs'),
    ('Romanian Deadlift', 'Legs'),
    ('RDL', 'Legs'),
    ('Dumbbell Romanian Deadlift', 'Legs'),
    ('Stiff Leg Deadlift', 'Legs'),
    ('Sumo Deadlift', 'Legs'),
    ('Trap Bar Deadlift', 'Legs'),
    ('Lunge', 'Legs'),
    ('Walking Lunge', 'Legs'),
    ('Reverse Lunge', 'Legs'),
    ('Bulgarian Split Squat', 'Legs'),
    ('Split Squat', 'Legs'),
    ('Step Up', 'Legs'),
    ('Sissy Squat', 'Legs'),
    ('Nordic Hamstring Curl', 'Legs'),
    ('Calf Raise', 'Legs'),
    ('Standing Calf Raise', 'Legs'),
    ('Seated Calf Raise', 'Legs'),
    ('Leg Press Calf Raise', 'Legs'),
    ('Hip Adduction Machine', 'Legs'),

    ('Hip Thrust', 'Glutes'),
    ('Barbell Hip Thrust', 'Glutes'),
    ('Machine Hip Thrust', 'Glutes'),
    ('Glute Bridge', 'Glutes'),
    ('Single Leg Glute Bridge', 'Glutes'),
    ('Glute Kickback', 'Glutes'),
    ('Cable Glute Kickback', 'Glutes'),
    ('Cable Pull Through', 'Glutes'),
    ('Hip Abduction Machine', 'Glutes'),
    ('Seated Hip Abduction', 'Glutes'),
    ('Glute Ham Raise', 'Glutes'),
    ('Frog Pump', 'Glutes'),
    ('Curtsy Lunge', 'Glutes'),
    ('Donkey Kick', 'Glutes'),
    ('Clamshell', 'Glutes'),
    ('Kettlebell Swing', 'Glutes'),

    ('Plank', 'Core'),
    ('Side Plank', 'Core'),
    ('Crunch', 'Core'),
    ('Cable Crunch', 'Core'),
    ('Ab Crunch Machine', 'Core'),
    ('Bicycle Crunch', 'Core'),
    ('Reverse Crunch', 'Core'),
    ('Sit Up', 'Core'),
    ('Decline Sit Up', 'Core'),
    ('Leg Raise', 'Core'),
    ('Hanging Leg Raise', 'Core'),
    ('Hanging Knee Raise', 'Core'),
    ('Captain Chair Leg Raise', 'Core'),
    ('Ab Wheel Rollout', 'Core'),
    ('Ab Rollout', 'Core'),
    ('Russian Twist', 'Core'),
    ('Woodchopper', 'Core'),
    ('Cable Woodchop', 'Core'),
    ('Pallof Press', 'Core'),
    ('Dead Bug', 'Core'),
    ('Bird Dog', 'Core'),
    ('Mountain Climber', 'Core'),
    ('V-Up', 'Core'),
    ('Toe Touch', 'Core'),
    ('Hollow Body Hold', 'Core'),
    ('Dragon Flag', 'Core'),
    ('Farmers Carry', 'Core'),
    ('Suitcase Carry', 'Core')
on conflict (canonical_name) do nothing;

create or replace function public.bulk_import_workouts(workouts_payload jsonb)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
    max_payload_bytes constant int := 262144;
    max_workouts_per_import constant int := 25;
    max_exercises_per_workout constant int := 50;
    max_total_exercises_per_import constant int := 250;
    min_name_length constant int := 1;
    max_name_length constant int := 100;
    min_sets constant int := 1;
    max_sets constant int := 20;
    min_reps constant int := 1;
    max_reps constant int := 999;
    min_weight constant int := 0;
    max_weight constant int := 9999;

    caller_id uuid := auth.uid();
    workout_count int;
    total_exercises int := 0;
    workout_item jsonb;
    exercise_item jsonb;
    exercise_count int;

    trimmed_workout_name text;
    parsed_completed_at timestamptz;
    existing_workout_id bigint;
    existing_completed_at timestamptz;
    target_workout_id bigint;
    workout_action text;

    trimmed_exercise_name text;
    parsed_sets int;
    parsed_reps int;
    parsed_weight int;
    existing_exercise_id bigint;
    inserted_exercise_id bigint;

    workouts_created int := 0;
    workouts_merged int := 0;
    exercises_created int := 0;
    exercises_updated int := 0;
    workout_exercises_created int;
    workout_exercises_updated int;
    workout_results jsonb := '[]'::jsonb;
    created_exercises jsonb := '[]'::jsonb;
begin
    if caller_id is null then
        raise exception 'authentication required' using errcode = '28000';
    end if;

    if workouts_payload is null or pg_catalog.jsonb_typeof(workouts_payload) <> 'array' then
        raise exception 'workouts_payload must be a JSON array' using errcode = '22023';
    end if;

    if pg_catalog.octet_length(workouts_payload::text) > max_payload_bytes then
        raise exception 'workouts_payload exceeds maximum size of % bytes', max_payload_bytes
            using errcode = '22023';
    end if;

    workout_count := pg_catalog.jsonb_array_length(workouts_payload);
    if workout_count < 1 or workout_count > max_workouts_per_import then
        raise exception 'workouts_payload must contain between 1 and % workouts', max_workouts_per_import
            using errcode = '22023';
    end if;

    perform pg_catalog.pg_advisory_xact_lock(
        pg_catalog.hashtextextended('mcp_bulk_import:' || caller_id::text, 0)
    );

    perform public.consume_mcp_import_rate_limit(false);

    for workout_item in select value from pg_catalog.jsonb_array_elements(workouts_payload) loop
        if pg_catalog.jsonb_typeof(workout_item) <> 'object' then
            raise exception 'each workout must be a JSON object' using errcode = '22023';
        end if;

        trimmed_workout_name := pg_catalog.btrim(coalesce(workout_item ->> 'workout_name', ''));
        if pg_catalog.char_length(trimmed_workout_name) < min_name_length
           or pg_catalog.char_length(trimmed_workout_name) > max_name_length then
            raise exception 'workout_name must be between % and % characters', min_name_length, max_name_length
                using errcode = '22023';
        end if;

        if workout_item ? 'last_completed_at'
           and workout_item -> 'last_completed_at' <> 'null'::jsonb then
            if pg_catalog.jsonb_typeof(workout_item -> 'last_completed_at') <> 'string' then
                raise exception 'last_completed_at must be an ISO timestamp string or null for workout %', trimmed_workout_name
                    using errcode = '22023';
            end if;
            parsed_completed_at := (workout_item ->> 'last_completed_at')::timestamptz;
            if not pg_catalog.isfinite(parsed_completed_at) then
                raise exception 'last_completed_at must be a finite timestamp for workout %', trimmed_workout_name
                    using errcode = '22023';
            end if;
        else
            parsed_completed_at := null;
        end if;

        if not (workout_item ? 'exercises')
           or pg_catalog.jsonb_typeof(workout_item -> 'exercises') <> 'array' then
            raise exception 'exercises must be a JSON array for workout %', trimmed_workout_name
                using errcode = '22023';
        end if;

        exercise_count := pg_catalog.jsonb_array_length(workout_item -> 'exercises');
        if exercise_count > max_exercises_per_workout then
            raise exception 'workout % exceeds maximum of % exercises', trimmed_workout_name, max_exercises_per_workout
                using errcode = '22023';
        end if;

        total_exercises := total_exercises + exercise_count;
        if total_exercises > max_total_exercises_per_import then
            raise exception 'import exceeds maximum of % total exercises', max_total_exercises_per_import
                using errcode = '22023';
        end if;

        select w.workout_id, w.last_completed_at
        into existing_workout_id, existing_completed_at
        from public.workouts w
        where w.user_id = caller_id
          and pg_catalog.lower(pg_catalog.btrim(w.workout_name)) = pg_catalog.lower(trimmed_workout_name)
        order by w.created_at asc, w.workout_id asc
        limit 1;

        if existing_workout_id is null then
            insert into public.workouts (workout_name, last_completed_at)
            values (trimmed_workout_name, parsed_completed_at)
            returning workout_id into target_workout_id;

            workouts_created := workouts_created + 1;
            workout_action := 'created';
        else
            target_workout_id := existing_workout_id;
            if parsed_completed_at is not null
               and (existing_completed_at is null or parsed_completed_at > existing_completed_at) then
                update public.workouts
                set last_completed_at = parsed_completed_at
                where workout_id = target_workout_id;
            end if;

            workouts_merged := workouts_merged + 1;
            workout_action := 'merged';
        end if;

        workout_exercises_created := 0;
        workout_exercises_updated := 0;

        for exercise_item in select value from pg_catalog.jsonb_array_elements(workout_item -> 'exercises') loop
            if pg_catalog.jsonb_typeof(exercise_item) <> 'object' then
                raise exception 'each exercise must be a JSON object' using errcode = '22023';
            end if;

            trimmed_exercise_name := pg_catalog.btrim(coalesce(exercise_item ->> 'name', ''));
            if pg_catalog.char_length(trimmed_exercise_name) < min_name_length
               or pg_catalog.char_length(trimmed_exercise_name) > max_name_length then
                raise exception 'exercise name must be between % and % characters', min_name_length, max_name_length
                    using errcode = '22023';
            end if;

            if not (exercise_item ? 'sets') or pg_catalog.jsonb_typeof(exercise_item -> 'sets') <> 'number' then
                raise exception 'sets must be an integer for exercise %', trimmed_exercise_name
                    using errcode = '22023';
            end if;
            parsed_sets := (exercise_item ->> 'sets')::int;
            if parsed_sets < min_sets or parsed_sets > max_sets then
                raise exception 'sets must be between % and % for exercise %', min_sets, max_sets, trimmed_exercise_name
                    using errcode = '22023';
            end if;

            if not (exercise_item ? 'reps') or pg_catalog.jsonb_typeof(exercise_item -> 'reps') <> 'number' then
                raise exception 'reps must be an integer for exercise %', trimmed_exercise_name
                    using errcode = '22023';
            end if;
            parsed_reps := (exercise_item ->> 'reps')::int;
            if parsed_reps < min_reps or parsed_reps > max_reps then
                raise exception 'reps must be between % and % for exercise %', min_reps, max_reps, trimmed_exercise_name
                    using errcode = '22023';
            end if;

            if not (exercise_item ? 'weight') or exercise_item -> 'weight' = 'null'::jsonb then
                parsed_weight := null;
            elsif pg_catalog.jsonb_typeof(exercise_item -> 'weight') = 'number' then
                parsed_weight := (exercise_item ->> 'weight')::int;
                if parsed_weight < min_weight or parsed_weight > max_weight then
                    raise exception 'weight must be between % and % for exercise %', min_weight, max_weight, trimmed_exercise_name
                        using errcode = '22023';
                end if;
            else
                raise exception 'weight must be an integer or null for exercise %', trimmed_exercise_name
                    using errcode = '22023';
            end if;

            select e.exercise_id
            into existing_exercise_id
            from public.exercises e
            where e.workout_id = target_workout_id
              and pg_catalog.lower(pg_catalog.btrim(e.name)) = pg_catalog.lower(trimmed_exercise_name)
            order by e.created_at asc, e.exercise_id asc
            limit 1;

            if existing_exercise_id is null then
                insert into public.exercises (workout_id, name, sets, reps, weight)
                values (target_workout_id, trimmed_exercise_name, parsed_sets, parsed_reps, parsed_weight)
                returning exercise_id into inserted_exercise_id;

                created_exercises := created_exercises || pg_catalog.jsonb_build_array(
                    pg_catalog.jsonb_build_object(
                        'exercise_id', inserted_exercise_id,
                        'name', trimmed_exercise_name
                    )
                );

                exercises_created := exercises_created + 1;
                workout_exercises_created := workout_exercises_created + 1;
            else
                update public.exercises
                set sets = parsed_sets,
                    reps = parsed_reps,
                    weight = parsed_weight
                where exercise_id = existing_exercise_id;

                exercises_updated := exercises_updated + 1;
                workout_exercises_updated := workout_exercises_updated + 1;
            end if;
        end loop;

        workout_results := workout_results || pg_catalog.jsonb_build_array(
            pg_catalog.jsonb_build_object(
                'workout_id', target_workout_id,
                'workout_name', trimmed_workout_name,
                'action', workout_action,
                'exercises_created', workout_exercises_created,
                'exercises_updated', workout_exercises_updated
            )
        );
    end loop;

    return pg_catalog.jsonb_build_object(
        'workouts_created', workouts_created,
        'workouts_merged', workouts_merged,
        'exercises_created', exercises_created,
        'exercises_updated', exercises_updated,
        'workouts', workout_results,
        'created_exercises', created_exercises
    );
end;
$$;

revoke execute on function public.bulk_import_workouts(jsonb) from public, anon;
grant execute on function public.bulk_import_workouts(jsonb) to authenticated;
