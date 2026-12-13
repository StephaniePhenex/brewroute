-- Issue #31 — per-user rate limits that hold across serverless instances.
--
-- planRouteAction (app/concierge) can trigger paid Claude calls, so each
-- signed-in user gets a fixed-window budget stored here instead of in
-- process memory. The server calls public.consume_rate_limit(bucket) with
-- the user's own Clerk token before any tool query or Claude call.
--
--   * Identity is private.current_user_id() (token `sub` → users.id) only.
--     The function takes no user id, so a caller can't spend someone else's
--     budget or reset their own by naming another id.
--   * Limits live in private.rate_limit_buckets, not in the call, so a
--     client calling the RPC directly can't raise its own limit. Unknown or
--     malformed bucket names raise 22023.
--   * One INSERT … ON CONFLICT DO UPDATE per call: concurrent calls for the
--     same (user, bucket) serialize on the row lock and each sees the
--     previous increment, so the count is exact. A window that has expired
--     is reset in the same statement.
--   * Denied calls stop counting at max_hits + 1, so a loop can't overflow
--     the counter, and they don't extend the window.
--   * Both tables are in the non-exposed `private` schema, have RLS on with
--     no policies, and grant nothing to anon, authenticated or service_role.
--   * SECURITY DEFINER with an empty search_path; EXECUTE for authenticated
--     only. Errors: 42501 without a users row (or anon), 22023 bad bucket.

create table private.rate_limit_buckets (
  bucket text primary key
    constraint rate_limit_buckets_bucket_format check (bucket ~ '^[a-z][a-z_]{0,63}$'),
  max_hits integer not null
    constraint rate_limit_buckets_max_hits check (max_hits between 1 and 10000),
  window_seconds integer not null
    constraint rate_limit_buckets_window check (window_seconds between 1 and 86400)
);

insert into private.rate_limit_buckets (bucket, max_hits, window_seconds)
values ('concierge_plan', 10, 600);

create table private.rate_limits (
  user_id uuid not null references public.users (id) on delete restrict,
  bucket text not null references private.rate_limit_buckets (bucket) on delete restrict,
  window_start timestamptz not null,
  hits integer not null constraint rate_limits_hits_positive check (hits >= 1),
  primary key (user_id, bucket)
);

alter table private.rate_limit_buckets enable row level security;
alter table private.rate_limits enable row level security;

revoke all on table private.rate_limit_buckets, private.rate_limits
  from public, anon, authenticated, service_role;

create function public.consume_rate_limit(p_bucket text)
returns table (allowed boolean, remaining integer, retry_after_seconds integer)
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_user uuid := private.current_user_id();
  v_max integer;
  v_window interval;
  v_now timestamptz := now();
  v_start timestamptz;
  v_hits integer;
begin
  if v_user is null then
    raise exception 'a signed-in user is required'
      using errcode = '42501';
  end if;

  if p_bucket is null or p_bucket !~ '^[a-z][a-z_]{0,63}$' then
    raise exception 'invalid rate-limit bucket'
      using errcode = '22023';
  end if;

  select b.max_hits, make_interval(secs => b.window_seconds)
  into v_max, v_window
  from private.rate_limit_buckets b
  where b.bucket = p_bucket;

  if v_max is null then
    raise exception 'unknown rate-limit bucket'
      using errcode = '22023';
  end if;

  insert into private.rate_limits as rl (user_id, bucket, window_start, hits)
  values (v_user, p_bucket, v_now, 1)
  on conflict (user_id, bucket) do update
    set window_start = case
          when rl.window_start + v_window <= v_now then v_now
          else rl.window_start
        end,
        hits = case
          when rl.window_start + v_window <= v_now then 1
          else least(rl.hits + 1, v_max + 1)
        end
  returning rl.window_start, rl.hits into v_start, v_hits;

  allowed := v_hits <= v_max;
  remaining := greatest(v_max - v_hits, 0);
  retry_after_seconds := case
    when allowed then 0
    else greatest(ceil(extract(epoch from (v_start + v_window - v_now)))::integer, 1)
  end;
  return next;
end;
$$;

revoke all on function public.consume_rate_limit(text) from public, anon, service_role;
grant execute on function public.consume_rate_limit(text) to authenticated;
