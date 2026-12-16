alter table public.push_subscriptions
    add constraint push_subscriptions_endpoint_length_check
        check (char_length(endpoint) between 1 and 2048),
    add constraint push_subscriptions_endpoint_allowed_host_check
        check (
            endpoint ~* '^https://(fcm\.googleapis\.com|android\.googleapis\.com|(updates\.)?push\.services\.mozilla\.com|([a-z0-9]([a-z0-9-]*[a-z0-9])?\.)*push\.apple\.com|([a-z0-9]([a-z0-9-]*[a-z0-9])?\.)+notify\.windows\.com)/[^[:space:][:cntrl:]]+$'
        ),
    add constraint push_subscriptions_p256dh_check
        check (char_length(p256dh) between 16 and 256 and p256dh ~ '^[A-Za-z0-9+/_-]+={0,2}$'),
    add constraint push_subscriptions_auth_check
        check (char_length(auth) between 8 and 128 and auth ~ '^[A-Za-z0-9+/_-]+={0,2}$');

create or replace function public.save_push_subscription(device_endpoint text, device_p256dh text, device_auth text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
    max_subscriptions_per_user constant int := 5;
    caller_id uuid := auth.uid();
begin
    if caller_id is null then
        raise exception 'authentication required' using errcode = '28000';
    end if;

    perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(caller_id::text, 0));

    insert into public.push_subscriptions (endpoint, user_id, p256dh, auth, created_at)
    values (device_endpoint, caller_id, device_p256dh, device_auth, pg_catalog.now())
    on conflict (endpoint) do update
        set user_id = excluded.user_id,
            p256dh = excluded.p256dh,
            auth = excluded.auth,
            created_at = pg_catalog.now();

    delete from public.push_subscriptions
    where user_id = caller_id
      and endpoint not in (
          select endpoint
          from public.push_subscriptions
          where user_id = caller_id
          order by created_at desc, endpoint asc
          limit max_subscriptions_per_user
      );
end;
$$;

revoke execute on function public.save_push_subscription(text, text, text) from public, anon;
grant execute on function public.save_push_subscription(text, text, text) to authenticated;

revoke truncate, trigger, references on public.push_subscriptions, public.rest_timers from authenticated;
