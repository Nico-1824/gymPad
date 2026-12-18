drop policy "insert own exercise weight logs" on public.exercise_weight_logs;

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
        and (
            exercise_weight_logs.exercise_id is null
            or exists (
                select 1
                from public.exercises e
                where e.exercise_id = exercise_weight_logs.exercise_id
                  and e.workout_id = exercise_weight_logs.workout_id
            )
        )
    );
