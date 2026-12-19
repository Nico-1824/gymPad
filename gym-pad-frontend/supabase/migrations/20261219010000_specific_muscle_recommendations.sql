do $$
declare
    constraint_record record;
begin
    for constraint_record in
        select con.conname, rel.relname
        from pg_catalog.pg_constraint con
        join pg_catalog.pg_class rel on rel.oid = con.conrelid
        join pg_catalog.pg_namespace nsp on nsp.oid = rel.relnamespace
        where nsp.nspname = 'public'
          and rel.relname in ('exercises', 'exercise_weight_logs', 'exercise_muscle_catalog')
          and con.contype = 'c'
          and pg_catalog.pg_get_constraintdef(con.oid) ilike '%muscle_group%'
    loop
        execute pg_catalog.format(
            'alter table public.%I drop constraint %I',
            constraint_record.relname,
            constraint_record.conname
        );
    end loop;
end
$$;

alter table public.exercise_muscle_catalog
    add column if not exists is_suggestion boolean not null default true;

comment on column public.exercise_muscle_catalog.is_suggestion is 'true for clean baseline exercises shown as swap suggestions; false for abbreviations and aliases kept only for RAG classification';

update public.exercises
set muscle_group = null
where muscle_group is not null
  and muscle_group not in (
      'Chest',
      'Lats',
      'Upper Back',
      'Lower Back',
      'Delts',
      'Rear Delts',
      'Biceps',
      'Triceps',
      'Forearms',
      'Quads',
      'Hamstrings',
      'Glutes',
      'Calves',
      'Core'
  );

update public.exercise_weight_logs
set muscle_group = null
where muscle_group is not null
  and muscle_group not in (
      'Chest',
      'Lats',
      'Upper Back',
      'Lower Back',
      'Delts',
      'Rear Delts',
      'Biceps',
      'Triceps',
      'Forearms',
      'Quads',
      'Hamstrings',
      'Glutes',
      'Calves',
      'Core'
  );

insert into public.exercise_muscle_catalog (canonical_name, muscle_group, is_suggestion) values
    ('Bench Press', 'Chest', false),
    ('Barbell Bench Press', 'Chest', true),
    ('Dumbbell Bench Press', 'Chest', true),
    ('Incline Bench Press', 'Chest', true),
    ('Incline Dumbbell Press', 'Chest', true),
    ('Decline Bench Press', 'Chest', true),
    ('Chest Press Machine', 'Chest', true),
    ('Seated Chest Press', 'Chest', false),
    ('Chest Fly', 'Chest', false),
    ('Dumbbell Fly', 'Chest', true),
    ('Cable Fly', 'Chest', true),
    ('Cable Crossover', 'Chest', false),
    ('Pec Deck', 'Chest', false),
    ('Pec Deck Fly', 'Chest', true),
    ('Push Up', 'Chest', true),
    ('Weighted Push Up', 'Chest', false),
    ('Chest Dip', 'Chest', true),
    ('Smith Machine Bench Press', 'Chest', true),
    ('Landmine Chest Press', 'Chest', true),
    ('Dumbbell Pullover', 'Chest', true),
    ('Floor Press', 'Chest', true),

    ('Pull Up', 'Lats', true),
    ('Chin Up', 'Lats', true),
    ('Lat Pulldown', 'Lats', true),
    ('Cable Pulldown', 'Lats', false),
    ('Cable Pull Down', 'Lats', false),
    ('Single Arm Cable Pull Down', 'Lats', true),
    ('Wide Grip Lat Pulldown', 'Lats', true),
    ('Close Grip Lat Pulldown', 'Lats', true),
    ('Single Arm Dumbbell Row', 'Lats', true),
    ('Straight Arm Pulldown', 'Lats', true),
    ('Cable Pullover', 'Lats', true),
    ('Meadows Row', 'Lats', true),

    ('Seated Cable Row', 'Upper Back', true),
    ('Barbell Row', 'Upper Back', true),
    ('Bent Over Row', 'Upper Back', false),
    ('Pendlay Row', 'Upper Back', true),
    ('Dumbbell Row', 'Upper Back', true),
    ('T-Bar Row', 'Upper Back', true),
    ('Chest Supported Row', 'Upper Back', true),
    ('Machine Row', 'Upper Back', true),
    ('Inverted Row', 'Upper Back', true),
    ('Barbell Shrug', 'Upper Back', true),
    ('Dumbbell Shrug', 'Upper Back', true),
    ('Seal Row', 'Upper Back', true),

    ('Deadlift', 'Lower Back', false),
    ('Conventional Deadlift', 'Lower Back', true),
    ('Rack Pull', 'Lower Back', true),
    ('Back Extension', 'Lower Back', true),
    ('Hyperextension', 'Lower Back', false),
    ('45 Degree Back Extension', 'Lower Back', true),
    ('Good Morning', 'Lower Back', true),
    ('Barbell Good Morning', 'Lower Back', false),
    ('Reverse Hyperextension', 'Lower Back', true),
    ('Superman', 'Lower Back', true),
    ('Jefferson Curl', 'Lower Back', true),

    ('Overhead Press', 'Delts', false),
    ('OHP', 'Delts', false),
    ('Barbell Overhead Press', 'Delts', true),
    ('Military Press', 'Delts', false),
    ('Shoulder Press', 'Delts', false),
    ('Dumbbell Shoulder Press', 'Delts', true),
    ('Seated Dumbbell Shoulder Press', 'Delts', true),
    ('Machine Shoulder Press', 'Delts', true),
    ('Arnold Press', 'Delts', true),
    ('Push Press', 'Delts', true),
    ('Lateral Raise', 'Delts', false),
    ('Dumbbell Lateral Raise', 'Delts', true),
    ('Cable Lateral Raise', 'Delts', true),
    ('Machine Lateral Raise', 'Delts', true),
    ('Front Raise', 'Delts', true),
    ('Upright Row', 'Delts', true),
    ('Landmine Press', 'Delts', true),
    ('Lu Raise', 'Delts', true),

    ('Face Pull', 'Rear Delts', true),
    ('Rear Delt Fly', 'Rear Delts', false),
    ('Reverse Pec Deck', 'Rear Delts', true),
    ('Bent Over Rear Delt Fly', 'Rear Delts', true),
    ('Cable Rear Delt Fly', 'Rear Delts', true),
    ('Chest Supported Rear Delt Fly', 'Rear Delts', true),
    ('Band Pull Apart', 'Rear Delts', true),
    ('Cable Reverse Fly', 'Rear Delts', true),
    ('Rear Delt Row', 'Rear Delts', true),

    ('Bicep Curl', 'Biceps', false),
    ('Barbell Curl', 'Biceps', true),
    ('Dumbbell Curl', 'Biceps', true),
    ('EZ Bar Curl', 'Biceps', true),
    ('Hammer Curl', 'Biceps', true),
    ('Incline Dumbbell Curl', 'Biceps', true),
    ('Preacher Curl', 'Biceps', true),
    ('Cable Curl', 'Biceps', true),
    ('Concentration Curl', 'Biceps', true),
    ('Spider Curl', 'Biceps', true),
    ('Bayesian Cable Curl', 'Biceps', true),

    ('Tricep Pushdown', 'Triceps', false),
    ('Cable Tricep Pushdown', 'Triceps', true),
    ('Rope Pushdown', 'Triceps', true),
    ('Tricep Extension', 'Triceps', false),
    ('Overhead Tricep Extension', 'Triceps', true),
    ('Cable Overhead Tricep Extension', 'Triceps', true),
    ('Single Arm Tricep Pushdown', 'Triceps', true),
    ('Skull Crusher', 'Triceps', true),
    ('Lying Tricep Extension', 'Triceps', false),
    ('Close Grip Bench Press', 'Triceps', true),
    ('Tricep Dip', 'Triceps', true),
    ('Bench Dip', 'Triceps', true),
    ('Tricep Kickback', 'Triceps', true),
    ('JM Press', 'Triceps', true),

    ('Reverse Curl', 'Forearms', true),
    ('Wrist Curl', 'Forearms', true),
    ('Forearm Curl', 'Forearms', false),
    ('Dumbbell Wrist Curl', 'Forearms', false),
    ('Barbell Wrist Curl', 'Forearms', false),
    ('Reverse Wrist Curl', 'Forearms', true),
    ('Zottman Curl', 'Forearms', true),
    ('Dead Hang', 'Forearms', true),
    ('Wrist Roller', 'Forearms', true),
    ('Plate Pinch', 'Forearms', true),
    ('Behind The Back Wrist Curl', 'Forearms', true),

    ('Squat', 'Quads', false),
    ('Barbell Back Squat', 'Quads', true),
    ('Front Squat', 'Quads', true),
    ('Goblet Squat', 'Quads', true),
    ('Hack Squat', 'Quads', true),
    ('Smith Machine Squat', 'Quads', true),
    ('Pendulum Squat', 'Quads', true),
    ('Box Squat', 'Quads', true),
    ('Leg Press', 'Quads', true),
    ('Leg Extension', 'Quads', true),
    ('Lunge', 'Quads', false),
    ('Walking Lunge', 'Quads', true),
    ('Reverse Lunge', 'Quads', true),
    ('Bulgarian Split Squat', 'Quads', true),
    ('Split Squat', 'Quads', false),
    ('Step Up', 'Quads', true),
    ('Sissy Squat', 'Quads', true),
    ('Hip Adduction Machine', 'Quads', true),

    ('Leg Curl', 'Hamstrings', false),
    ('Lying Leg Curl', 'Hamstrings', true),
    ('Seated Leg Curl', 'Hamstrings', true),
    ('Hamstring Curl', 'Hamstrings', false),
    ('Romanian Deadlift', 'Hamstrings', true),
    ('RDL', 'Hamstrings', false),
    ('Dumbbell Romanian Deadlift', 'Hamstrings', true),
    ('Single Leg Romanian Deadlift', 'Hamstrings', true),
    ('Stiff Leg Deadlift', 'Hamstrings', true),
    ('Sumo Deadlift', 'Hamstrings', true),
    ('Trap Bar Deadlift', 'Hamstrings', true),
    ('Nordic Hamstring Curl', 'Hamstrings', true),
    ('Glute Ham Raise', 'Hamstrings', true),
    ('Standing Leg Curl', 'Hamstrings', true),
    ('Stability Ball Leg Curl', 'Hamstrings', true),

    ('Hip Thrust', 'Glutes', false),
    ('Barbell Hip Thrust', 'Glutes', true),
    ('Machine Hip Thrust', 'Glutes', true),
    ('Glute Bridge', 'Glutes', true),
    ('Single Leg Glute Bridge', 'Glutes', true),
    ('Glute Kickback', 'Glutes', false),
    ('Cable Glute Kickback', 'Glutes', true),
    ('Cable Pull Through', 'Glutes', true),
    ('Hip Abduction Machine', 'Glutes', true),
    ('Seated Hip Abduction', 'Glutes', false),
    ('Frog Pump', 'Glutes', true),
    ('Curtsy Lunge', 'Glutes', true),
    ('Donkey Kick', 'Glutes', true),
    ('Clamshell', 'Glutes', true),
    ('Kettlebell Swing', 'Glutes', true),

    ('Calf Raise', 'Calves', false),
    ('Standing Calf Raise', 'Calves', true),
    ('Seated Calf Raise', 'Calves', true),
    ('Leg Press Calf Raise', 'Calves', true),
    ('Single Leg Calf Raise', 'Calves', true),
    ('Smith Machine Calf Raise', 'Calves', true),
    ('Donkey Calf Raise', 'Calves', true),
    ('Dumbbell Calf Raise', 'Calves', true),
    ('Tibialis Raise', 'Calves', true),

    ('Plank', 'Core', true),
    ('Side Plank', 'Core', true),
    ('Crunch', 'Core', false),
    ('Cable Crunch', 'Core', true),
    ('Ab Crunch Machine', 'Core', true),
    ('Bicycle Crunch', 'Core', true),
    ('Reverse Crunch', 'Core', true),
    ('Sit Up', 'Core', false),
    ('Decline Sit Up', 'Core', true),
    ('Leg Raise', 'Core', false),
    ('Hanging Leg Raise', 'Core', true),
    ('Hanging Knee Raise', 'Core', true),
    ('Captain Chair Leg Raise', 'Core', true),
    ('Ab Wheel Rollout', 'Core', true),
    ('Ab Rollout', 'Core', false),
    ('Russian Twist', 'Core', true),
    ('Woodchopper', 'Core', false),
    ('Cable Woodchop', 'Core', true),
    ('Pallof Press', 'Core', true),
    ('Dead Bug', 'Core', true),
    ('Bird Dog', 'Core', true),
    ('Mountain Climber', 'Core', true),
    ('V-Up', 'Core', true),
    ('Toe Touch', 'Core', false),
    ('Hollow Body Hold', 'Core', true),
    ('Dragon Flag', 'Core', true),
    ('Farmers Carry', 'Core', true),
    ('Suitcase Carry', 'Core', true)
on conflict (canonical_name) do update
    set muscle_group = excluded.muscle_group,
        is_suggestion = excluded.is_suggestion;

alter table public.exercises
    add constraint exercises_muscle_group_check
    check (
        muscle_group is null
        or muscle_group in (
            'Chest',
            'Lats',
            'Upper Back',
            'Lower Back',
            'Delts',
            'Rear Delts',
            'Biceps',
            'Triceps',
            'Forearms',
            'Quads',
            'Hamstrings',
            'Glutes',
            'Calves',
            'Core'
        )
    );

alter table public.exercise_weight_logs
    add constraint exercise_weight_logs_muscle_group_check
    check (
        muscle_group is null
        or muscle_group in (
            'Chest',
            'Lats',
            'Upper Back',
            'Lower Back',
            'Delts',
            'Rear Delts',
            'Biceps',
            'Triceps',
            'Forearms',
            'Quads',
            'Hamstrings',
            'Glutes',
            'Calves',
            'Core'
        )
    );

alter table public.exercise_muscle_catalog
    add constraint exercise_muscle_catalog_muscle_group_check
    check (
        muscle_group in (
            'Chest',
            'Lats',
            'Upper Back',
            'Lower Back',
            'Delts',
            'Rear Delts',
            'Biceps',
            'Triceps',
            'Forearms',
            'Quads',
            'Hamstrings',
            'Glutes',
            'Calves',
            'Core'
        )
    );

create index if not exists exercise_muscle_catalog_suggestions_idx
    on public.exercise_muscle_catalog (muscle_group, canonical_name)
    where is_suggestion = true;
