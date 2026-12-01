-- Issue #7 — public.ensure_current_user(): first-use provisioning of the
-- caller's users row from the Clerk token `sub`, without the secret key.
-- AC 5.1 (signed-in check-in), AC 5.3 (review insert needs a users row).
begin;
create extension if not exists pgtap with schema extensions;
select no_plan();

-- Fixtures (as postgres) -------------------------------------------------------
-- a1 admin (existing), a2 alice (existing USER); "test-new-*" subjects have no row.
update public.seasons set status = 'ARCHIVED' where status = 'ACTIVE';

insert into public.users (id, auth_subject, display_name, role)
values
  ('00000000-0000-0000-0000-0000000000a1', 'test-admin', 'Test Admin', 'ADMIN'),
  ('00000000-0000-0000-0000-0000000000a2', 'test-alice', 'Alice', 'USER');

insert into public.seasons (id, name, status, min_checkins, winner_count, public_seed)
values ('00000000-0000-0000-0000-0000000000b1', 'Active Season', 'ACTIVE', 3, 2, 'ACTIVE-2026');

insert into public.cafes (id, season_id, name, address, latitude, longitude, tags, sort_order)
values ('00000000-0000-0000-0000-0000000000c1', '00000000-0000-0000-0000-0000000000b1',
        'Live Cafe', '1 St', 42.3, -71.1, array['quiet'], 0);

select has_function('public', 'ensure_current_user', array['text'],
  'public.ensure_current_user(text) exists');

select ok(
  (select prosecdef from pg_proc where oid = 'public.ensure_current_user(text)'::regprocedure),
  'ensure_current_user is SECURITY DEFINER');

select ok(
  (select 'search_path=""' = any(proconfig) from pg_proc
   where oid = 'public.ensure_current_user(text)'::regprocedure),
  'ensure_current_user pins an empty search_path');

-- =============================================================================
-- Grants: authenticated only
-- =============================================================================
select ok(
  not has_function_privilege('anon', 'public.ensure_current_user(text)', 'execute'),
  'anon cannot execute ensure_current_user');

select ok(
  has_function_privilege('authenticated', 'public.ensure_current_user(text)', 'execute'),
  'authenticated can execute ensure_current_user');

set local role anon;
select set_config('request.jwt.claims', '{"role":"anon"}', true);
select throws_ok($$ select * from public.ensure_current_user('Mallory') $$, '42501', null,
  'anon calling ensure_current_user is denied');
reset role;

-- =============================================================================
-- authenticated without a usable sub
-- =============================================================================
set local role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated"}', true);
select throws_ok($$ select * from public.ensure_current_user('Nobody') $$, '42501', null,
  'a token with no sub is rejected');

select set_config('request.jwt.claims', '{"sub":"","role":"authenticated"}', true);
select throws_ok($$ select * from public.ensure_current_user('Nobody') $$, '42501', null,
  'a token with an empty sub is rejected');
reset role;

-- =============================================================================
-- Existing users: returned as-is, never renamed, role read from the table
-- =============================================================================
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"test-alice","role":"authenticated"}', true);

select is(
  (select row(id, display_name, role)::text from public.ensure_current_user(null)),
  row('00000000-0000-0000-0000-0000000000a2'::uuid, 'Alice', 'USER'::public.app_role)::text,
  'an existing user is returned with a null name');

select is(
  (select display_name from public.ensure_current_user('Renamed')),
  'Alice', 'an existing user is never renamed');

select set_config('request.jwt.claims', '{"sub":"test-admin","role":"authenticated"}', true);
select is(
  (select role from public.ensure_current_user(null)),
  'ADMIN'::public.app_role, 'the role comes from users.role (ADMIN)');
reset role;

select is(
  (select display_name from public.users where id = '00000000-0000-0000-0000-0000000000a2'),
  'Alice', 'the stored name is unchanged');

-- =============================================================================
-- New users: created once from the token sub
-- =============================================================================
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"test-new-wren","role":"authenticated"}', true);

select is(
  (select count(*)::int from public.ensure_current_user(null)),
  0, 'a new user with a null name gets no row (the server fetches the name, then calls again)');
reset role;

select is(
  (select count(*)::int from public.users where auth_subject = 'test-new-wren'),
  0, 'a null name creates nothing');

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"test-new-wren","role":"authenticated"}', true);

select is(
  (select row(display_name, role)::text from public.ensure_current_user('Wren')),
  row('Wren', 'USER'::public.app_role)::text,
  'the first call with a name creates a USER row');

select is(
  (select count(*)::int from public.ensure_current_user('Someone Else')),
  1, 'a second call returns the same single row');
reset role;

select is(
  (select count(*)::int from public.users where auth_subject = 'test-new-wren'),
  1, 'exactly one users row exists for the subject');

select is(
  (select display_name from public.users where auth_subject = 'test-new-wren'),
  'Wren', 'the second call did not rename the new user');

-- A forged role claim does not make the new row an ADMIN.
set local role authenticated;
select set_config('request.jwt.claims',
  '{"sub":"test-new-forger","role":"authenticated","app_role":"ADMIN","user_role":"ADMIN"}', true);
select is(
  (select role from public.ensure_current_user('Forger')),
  'USER'::public.app_role, 'forged role claims are ignored: new rows are USER');
reset role;

-- =============================================================================
-- Display name cleaning (matches users_display_name_check)
-- =============================================================================
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"test-new-xss","role":"authenticated"}', true);
select is(
  (select display_name from public.ensure_current_user('  <b>Mallory</b>  ')),
  'bMallory/b', '< and > are stripped and the name is trimmed');

select set_config('request.jwt.claims', '{"sub":"test-new-blank","role":"authenticated"}', true);
select is(
  (select display_name from public.ensure_current_user(' <> ')),
  'Explorer', 'a name that is empty after cleaning falls back to Explorer');

select set_config('request.jwt.claims', '{"sub":"test-new-long","role":"authenticated"}', true);
select is(
  (select char_length(display_name) from public.ensure_current_user(repeat('é', 100))),
  80, 'long names are capped at 80 characters');

select set_config('request.jwt.claims', '{"sub":"test-new-pad","role":"authenticated"}', true);
select is(
  (select display_name from public.ensure_current_user(repeat('a', 79) || '   b')),
  repeat('a', 79), 'the cap is applied before the final trim, so no trailing space is stored');
reset role;

-- =============================================================================
-- After provisioning, the caller can check in under reviews_insert_own (AC 5.3)
-- =============================================================================
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"test-new-checkin","role":"authenticated"}', true);

select throws_ok($$
  insert into public.reviews (cafe_id, season_id, coffee_quality, ambiance, workspace_friendliness, note)
  values ('00000000-0000-0000-0000-0000000000c1', '00000000-0000-0000-0000-0000000000b1', 4, 4, 4, 'Before provisioning.')
$$, '42501', null, 'without a users row the review insert is rejected');

select lives_ok($$ select * from public.ensure_current_user('Checker') $$,
  'provisioning the caller succeeds');

select lives_ok($$
  insert into public.reviews (cafe_id, season_id, coffee_quality, ambiance, workspace_friendliness, note)
  values ('00000000-0000-0000-0000-0000000000c1', '00000000-0000-0000-0000-0000000000b1', 4, 4, 4, 'After provisioning.')
$$, 'AC 5.3: after provisioning the review insert succeeds');
reset role;

select is(
  (select u.auth_subject from public.reviews r join public.users u on u.id = r.user_id
   where r.note = 'After provisioning.'),
  'test-new-checkin', 'the review belongs to the provisioned caller');

select * from finish();
rollback;
