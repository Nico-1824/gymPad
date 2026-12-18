create table public.mcp_import_requests (
    request_id bigint generated always as identity primary key,
    user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
    dry_run boolean not null default true,
    created_at timestamptz not null default pg_catalog.now()
);

comment on table public.mcp_import_requests is 'recent MCP import calls per user for sliding-window rate limiting';

create index mcp_import_requests_user_created_idx
    on public.mcp_import_requests (user_id, created_at desc);

alter table public.mcp_import_requests enable row level security;

revoke all on public.mcp_import_requests from public, anon, authenticated;
grant select on public.mcp_import_requests to authenticated;

create policy "own mcp import requests"
    on public.mcp_import_requests
    for select
    to authenticated
    using (user_id = (select auth.uid()));

create or replace function public.consume_mcp_import_rate_limit(is_dry_run boolean default true)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
    max_requests_per_window constant int := 20;
    window_interval constant interval := interval '10 minutes';
    window_seconds constant int := 600;
    caller_id uuid := auth.uid();
    recent_count int;
    oldest_in_window timestamptz;
    retry_after_seconds int;
begin
    if caller_id is null then
        raise exception 'authentication required' using errcode = '28000';
    end if;

    perform pg_catalog.pg_advisory_xact_lock(
        pg_catalog.hashtextextended('mcp_import_rate_limit:' || caller_id::text, 0)
    );

    delete from public.mcp_import_requests
    where user_id = caller_id
      and created_at < pg_catalog.now() - window_interval;

    select count(*), min(created_at)
    into recent_count, oldest_in_window
    from public.mcp_import_requests
    where user_id = caller_id;

    if recent_count >= max_requests_per_window then
        retry_after_seconds := pg_catalog.greatest(
            1,
            pg_catalog.ceil(
                extract(epoch from (oldest_in_window + window_interval - pg_catalog.now()))
            )::int
        );
        raise exception 'mcp_rate_limit_exceeded:%', retry_after_seconds
            using errcode = 'P0001';
    end if;

    insert into public.mcp_import_requests (user_id, dry_run, created_at)
    values (caller_id, coalesce(is_dry_run, true), pg_catalog.now());

    return pg_catalog.jsonb_build_object(
        'limit', max_requests_per_window,
        'remaining', max_requests_per_window - recent_count - 1,
        'window_seconds', window_seconds
    );
end;
$$;

revoke execute on function public.consume_mcp_import_rate_limit(boolean) from public, anon;
grant execute on function public.consume_mcp_import_rate_limit(boolean) to authenticated;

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

    workouts_created int := 0;
    workouts_merged int := 0;
    exercises_created int := 0;
    exercises_updated int := 0;
    workout_exercises_created int;
    workout_exercises_updated int;
    workout_results jsonb := '[]'::jsonb;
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
                values (target_workout_id, trimmed_exercise_name, parsed_sets, parsed_reps, parsed_weight);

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
        'workouts', workout_results
    );
end;
$$;

revoke execute on function public.bulk_import_workouts(jsonb) from public, anon;
grant execute on function public.bulk_import_workouts(jsonb) to authenticated;
