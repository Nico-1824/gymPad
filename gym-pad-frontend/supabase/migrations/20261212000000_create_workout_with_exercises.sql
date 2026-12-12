create function public.create_workout_with_exercises(new_workout_name text, new_exercises jsonb)
returns bigint
language plpgsql
security invoker
set search_path = ''
as $$
declare
    max_imported_exercises constant int := 10;
    created_workout_id bigint;
begin
    if jsonb_typeof(new_exercises) is distinct from 'array'
        or jsonb_array_length(new_exercises) not between 1 and max_imported_exercises then
        raise exception 'new_exercises must be an array of 1 to % exercises', max_imported_exercises
            using errcode = '22023';
    end if;

    insert into public.workouts (workout_name)
    values (new_workout_name)
    returning workout_id into created_workout_id;

    insert into public.exercises (workout_id, name, sets, reps, weight)
    select created_workout_id, exercise.name, exercise.sets, exercise.reps, exercise.weight
    from jsonb_to_recordset(new_exercises) with ordinality
        as exercise(name text, sets smallint, reps smallint, weight smallint, position bigint)
    order by exercise.position;

    return created_workout_id;
end;
$$;

comment on function public.create_workout_with_exercises(text, jsonb) is
    'creates a workout and its exercises in one transaction for the bulk import; runs as the caller so RLS applies';

revoke execute on function public.create_workout_with_exercises(text, jsonb) from public, anon;
grant execute on function public.create_workout_with_exercises(text, jsonb) to authenticated;
