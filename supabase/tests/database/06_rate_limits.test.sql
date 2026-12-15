-- Issue #31 — public.consume_rate_limit(): per-user fixed-window limits
-- stored in Postgres, so they hold across serverless instances.
-- Identity comes only from the token `sub` (private.current_user_id()).
begin;
create extension if not exists pgtap with schema extensions;
select no_plan();

-- Fixtures (as postgres) -------------------------------------------------------
insert into public.users (id, auth_subject, display_name, role)
values
  ('00000000-0000-0000-0000-0000000031a1', 'user_rl_alice', 'Alice', 'USER'),
  ('00000000-0000-0000-0000-0000000031a2', 'user_rl_bob', 'Bob', 'USER');

-- =============================================================================
-- Shape and security configuration
-- =============================================================================
select has_table('private', 'rate_limits', 'private.rate_limits exists');
select has_table('private', 'rate_limit_buckets', 'private.rate_limit_buckets exists');

select ok(
  (select relrowsecurity from pg_class where oid = 'private.rate_limits'::regclass),
  'RLS is enabled on private.rate_limits');
select ok(
  (select relrowsecurity from pg_class where oid = 'private.rate_limit_buckets'::regclass),
  'RLS is enabled on private.rate_limit_buckets');

select has_function('public', 'consume_rate_limit', array['text'],
  'public.consume_rate_limit(text) exists');
-- No overload takes a user id: identity can't be supplied by the caller.
select is(
  (select count(*)::int from pg_proc p join pg_namespace n on n.oid = p.pronamespace
   where n.nspname = 'public' and p.proname = 'consume_rate_limit'),
  1, 'consume_rate_limit has exactly one signature');

select ok(
  (select prosecdef from pg_proc where oid = 'public.consume_rate_limit(text)'::regprocedure),
  'consume_rate_limit is SECURITY DEFINER');
select ok(
  (select 'search_path=""' = any(proconfig) from pg_proc
   where oid = 'public.consume_rate_limit(text)'::regprocedure),
  'consume_rate_limit pins an empty search_path');

select ok(
  not has_function_privilege('anon', 'public.consume_rate_limit(text)', 'execute'),
  'anon cannot execute consume_rate_limit');
select ok(
  has_function_privilege('authenticated', 'public.consume_rate_limit(text)', 'execute'),
  'authenticated can execute consume_rate_limit');
select ok(
  not has_function_privilege('service_role', 'public.consume_rate_limit(text)', 'execute'),
  'service_role cannot execute consume_rate_limit (it has no token sub)');

-- No direct table privileges for any API role.
select ok(
  not has_table_privilege(r, 'private.rate_limits', p),
  format('%s has no %s on private.rate_limits', r, p))
from unnest(array['anon', 'authenticated', 'service_role']) as r,
     unnest(array['select', 'insert', 'update', 'delete', 'truncate']) as p;
select ok(
  not has_table_privilege(r, 'private.rate_limit_buckets', p),
  format('%s has no %s on private.rate_limit_buckets', r, p))
from unnest(array['anon', 'authenticated', 'service_role']) as r,
     unnest(array['select', 'insert', 'update', 'delete', 'truncate']) as p;

select is(
  (select (max_hits, window_seconds)::text from private.rate_limit_buckets
   where bucket = 'concierge_plan'),
  '(10,600)', 'concierge_plan allows 10 plans per 10 minutes');

-- =============================================================================
-- Callers without a usable identity
-- =============================================================================
set local role anon;
select set_config('request.jwt.claims', '{"role":"anon"}', true);
select throws_ok($$ select * from public.consume_rate_limit('concierge_plan') $$,
  '42501', null, 'anon is denied');
reset role;

set local role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated"}', true);
select throws_ok($$ select * from public.consume_rate_limit('concierge_plan') $$,
  '42501', null, 'a token with no sub is denied');

select set_config('request.jwt.claims',
  '{"sub":"user_rl_nobody","role":"authenticated"}', true);
select throws_ok($$ select * from public.consume_rate_limit('concierge_plan') $$,
  '42501', null, 'a signed-in caller with no users row is denied');

-- =============================================================================
-- Bucket allowlist and input bounds
-- =============================================================================
select set_config('request.jwt.claims',
  '{"sub":"user_rl_alice","role":"authenticated"}', true);
select throws_ok($$ select * from public.consume_rate_limit('unknown_bucket') $$,
  '22023', null, 'an unknown bucket is rejected');
select throws_ok($$ select * from public.consume_rate_limit(null) $$,
  '22023', null, 'a null bucket is rejected');
select throws_ok($$ select * from public.consume_rate_limit('concierge_plan; drop table x') $$,
  '22023', null, 'a malformed bucket name is rejected');
select throws_ok($$ select * from public.consume_rate_limit(repeat('a', 65)) $$,
  '22023', null, 'an over-long bucket name is rejected');

-- =============================================================================
-- Fixed window: first call, exhaustion, isolation
-- =============================================================================
select is(
  (select (allowed, remaining)::text from public.consume_rate_limit('concierge_plan')),
  '(t,9)', 'the first call is allowed with 9 remaining');

select is(
  (select count(*)::int from (
     select (public.consume_rate_limit('concierge_plan')).allowed as allowed
     from generate_series(2, 10)) calls where allowed),
  9, 'calls 2 to 10 are allowed');

select is(
  (select (allowed, remaining)::text from public.consume_rate_limit('concierge_plan')),
  '(f,0)', 'the 11th call in the window is denied');

select ok(
  (select retry_after_seconds between 1 and 600
   from public.consume_rate_limit('concierge_plan')),
  'a denied call reports a retry-after within the window');

-- Bob has his own counter.
select set_config('request.jwt.claims',
  '{"sub":"user_rl_bob","role":"authenticated"}', true);
select is(
  (select (allowed, remaining)::text from public.consume_rate_limit('concierge_plan')),
  '(t,9)', 'another user is not affected by Alice''s limit');

-- Direct table access is refused even for a signed-in user.
select throws_ok($$ select * from private.rate_limits $$, '42501', null,
  'authenticated cannot read private.rate_limits');
select throws_ok(
  $$ update private.rate_limits set hits = 0 $$, '42501', null,
  'authenticated cannot reset its counter');
select throws_ok(
  $$ delete from private.rate_limits $$, '42501', null,
  'authenticated cannot delete its counter');
select throws_ok(
  $$ insert into private.rate_limit_buckets values ('concierge_plan', 1000000, 1) $$,
  '42501', null, 'authenticated cannot change the limits');
reset role;

-- =============================================================================
-- Counter bookkeeping (as postgres)
-- =============================================================================
select is(
  (select hits from private.rate_limits
   where user_id = '00000000-0000-0000-0000-0000000031a1' and bucket = 'concierge_plan'),
  11, 'denied calls stop counting one past the limit (no overflow)');

-- Window reset: move Alice's window start back past 10 minutes.
update private.rate_limits
set window_start = now() - interval '601 seconds'
where user_id = '00000000-0000-0000-0000-0000000031a1';

set local role authenticated;
select set_config('request.jwt.claims',
  '{"sub":"user_rl_alice","role":"authenticated"}', true);
select is(
  (select (allowed, remaining)::text from public.consume_rate_limit('concierge_plan')),
  '(t,9)', 'after the window passes the counter starts again');
reset role;

select is(
  (select count(*)::int from private.rate_limits),
  2, 'one row per user and bucket');

-- Concurrency: the increment is a single INSERT … ON CONFLICT DO UPDATE on
-- the (user_id, bucket) primary key, so concurrent calls serialize on the
-- row lock. pgTAP runs in one session and can't race two transactions; this
-- is checked statically, not here.

select * from finish();
rollback;
