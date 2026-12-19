create or replace function public.sync_send_rest_over_cron()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
    target_job_id bigint;
    is_currently_active boolean;
    has_pending_rows boolean;
begin
    perform pg_catalog.pg_advisory_xact_lock(
        pg_catalog.hashtextextended('public.sync_send_rest_over_cron', 0)
    );

    select exists (select 1 from public.rest_timers) into has_pending_rows;

    select jobid, active
    into target_job_id, is_currently_active
    from cron.job
    where jobname = 'send-rest-over';

    if target_job_id is not null and is_currently_active is distinct from has_pending_rows then
        perform cron.alter_job(target_job_id, active => has_pending_rows);
    end if;

    return null;
end;
$$;

comment on function public.sync_send_rest_over_cron() is 'enables send-rest-over pg_cron job while rest_timers has rows and pauses it when empty';

revoke all on function public.sync_send_rest_over_cron() from public, anon, authenticated;

create trigger rest_timers_sync_cron
    after insert or delete on public.rest_timers
    for each statement
    execute function public.sync_send_rest_over_cron();

create or replace function public.sync_flush_workout_snapshots_cron()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
    target_job_id bigint;
    is_currently_active boolean;
    has_pending_rows boolean;
begin
    perform pg_catalog.pg_advisory_xact_lock(
        pg_catalog.hashtextextended('public.sync_flush_workout_snapshots_cron', 0)
    );

    select exists (select 1 from public.pending_workout_snapshots) into has_pending_rows;

    select jobid, active
    into target_job_id, is_currently_active
    from cron.job
    where jobname = 'flush-workout-snapshots';

    if target_job_id is not null and is_currently_active is distinct from has_pending_rows then
        perform cron.alter_job(target_job_id, active => has_pending_rows);
    end if;

    return null;
end;
$$;

comment on function public.sync_flush_workout_snapshots_cron() is 'enables flush-workout-snapshots pg_cron job while pending_workout_snapshots has rows and pauses it when empty';

revoke all on function public.sync_flush_workout_snapshots_cron() from public, anon, authenticated;

create trigger pending_workout_snapshots_sync_cron
    after insert or delete on public.pending_workout_snapshots
    for each statement
    execute function public.sync_flush_workout_snapshots_cron();

do $$
declare
    rest_job_id bigint;
    snapshot_job_id bigint;
begin
    select jobid into rest_job_id from cron.job where jobname = 'send-rest-over';
    if rest_job_id is not null then
        perform cron.alter_job(
            rest_job_id,
            active => exists (select 1 from public.rest_timers)
        );
    end if;

    select jobid into snapshot_job_id from cron.job where jobname = 'flush-workout-snapshots';
    if snapshot_job_id is not null then
        perform cron.alter_job(
            snapshot_job_id,
            active => exists (select 1 from public.pending_workout_snapshots)
        );
    end if;
end;
$$;
