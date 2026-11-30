create extension if not exists pg_cron;
create extension if not exists pg_net with schema extensions;

create table public.push_subscriptions (
    endpoint text primary key,
    user_id uuid not null default auth.uid() references auth.users on delete cascade,
    p256dh text not null,
    auth text not null,
    created_at timestamptz not null default now()
);
comment on table public.push_subscriptions is 'one web push subscription per device';
create index push_subscriptions_user_id_idx on public.push_subscriptions (user_id);

alter table public.push_subscriptions enable row level security;

create policy "read own push subscriptions" on public.push_subscriptions
    for select to authenticated using (user_id = (select auth.uid()));
create policy "delete own push subscriptions" on public.push_subscriptions
    for delete to authenticated using (user_id = (select auth.uid()));

create function public.save_push_subscription(device_endpoint text, device_p256dh text, device_auth text)
returns void
language sql
security definer
set search_path = ''
as $$
    insert into public.push_subscriptions (endpoint, user_id, p256dh, auth)
    values (device_endpoint, auth.uid(), device_p256dh, device_auth)
    on conflict (endpoint) do update
        set user_id = excluded.user_id, p256dh = excluded.p256dh, auth = excluded.auth;
$$;
revoke execute on function public.save_push_subscription(text, text, text) from public, anon;
grant execute on function public.save_push_subscription(text, text, text) to authenticated;

create table public.rest_timers (
    user_id uuid primary key default auth.uid() references auth.users on delete cascade,
    ends_at timestamptz not null,
    label text not null default '' check (char_length(label) <= 200)
);
comment on table public.rest_timers is 'the running rest per user, deleted once its push is sent';
create index rest_timers_ends_at_idx on public.rest_timers (ends_at);

alter table public.rest_timers enable row level security;

create policy "manage own rest timer" on public.rest_timers
    for all to authenticated
    using (user_id = (select auth.uid()))
    with check (user_id = (select auth.uid()));

select cron.schedule(
    'send-rest-over',
    '1 seconds',
    $$
    select net.http_post(
        url := 'https://eeajcyezmhtkmegrspnh.supabase.co/functions/v1/send-rest-over',
        headers := jsonb_build_object(
            'Content-Type', 'application/json',
            'x-cron-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'rest_over_cron_secret')
        ),
        body := '{}'::jsonb
    )
    where exists (select 1 from public.rest_timers where ends_at <= now());
    $$
);

select cron.schedule(
    'purge-cron-run-log',
    '0 3 * * *',
    $$ delete from cron.job_run_details where end_time < now() - interval '1 day'; $$
);

revoke all on public.rest_timers, public.push_subscriptions from anon;

grant select, insert, update, delete on public.rest_timers to authenticated;
grant select, delete on public.push_subscriptions to authenticated;

grant select, delete on public.rest_timers, public.push_subscriptions to service_role;
