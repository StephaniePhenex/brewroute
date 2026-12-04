-- Issue #7 — public.ensure_current_user(): first-use provisioning of the
-- caller's users row from the Clerk token `sub`, without the secret key.
-- AC 5.1 (signed-in check-in), AC 5.3 (review insert needs a users row).
begin;
create extension if not exists pgtap with schema extensions;
select no_plan();

-- Fixtures (as postgres) -------------------------------------------------------
-- a1 admin (existing), a2 alice (existing USER); "user_test_new_*" subjects have no row.
update public.seasons set status = 'ARCHIVED' where status = 'ACTIVE';

insert into public.users (id, auth_subject, display_name, role)
values
  ('00000000-0000-0000-0000-0000000000a1', 'user_test_admin', 'Test Admin', 'ADMIN'),
  ('00000000-0000-0000-0000-0000000000a2', 'user_test_alice', 'Alice', 'USER');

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

-- Supabase-native auth (email sign-up) issues uuid subjects. Only Clerk
-- user ids (user_…) may provision a row, so a Supabase-signed token can't
-- mint raffle entrants even if native sign-up is left on somewhere.
select set_config('request.jwt.claims',
  '{"sub":"6f1c2d3e-4b5a-4c6d-8e7f-9a0b1c2d3e4f","role":"authenticated"}', true);
select throws_ok($$ select * from public.ensure_current_user('Throwaway') $$, '42501', null,
  'a Supabase-native (non-Clerk) subject is rejected');

select set_config('request.jwt.claims', '{"sub":"usertest","role":"authenticated"}', true);
select throws_ok($$ select * from public.ensure_current_user('Almost') $$, '42501', null,
  'a subject without the exact user_ prefix is rejected');
reset role;

select is(
  (select count(*)::int from public.users
   where auth_subject in ('6f1c2d3e-4b5a-4c6d-8e7f-9a0b1c2d3e4f', 'usertest')),
  0, 'rejected subjects create no users row');

-- =============================================================================
-- Existing users: returned as-is, never renamed, role read from the table
-- =============================================================================
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"user_test_alice","role":"authenticated"}', true);

select is(
  (select row(id, display_name, role)::text from public.ensure_current_user(null)),
  row('00000000-0000-0000-0000-0000000000a2'::uuid, 'Alice', 'USER'::public.app_role)::text,
  'an existing user is returned with a null name');

select is(
  (select display_name from public.ensure_current_user('Renamed')),
  'Alice', 'an existing user is never renamed');

select set_config('request.jwt.claims', '{"sub":"user_test_admin","role":"authenticated"}', true);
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
select set_config('request.jwt.claims', '{"sub":"user_test_new_wren","role":"authenticated"}', true);

select is(
  (select count(*)::int from public.ensure_current_user(null)),
  0, 'a new user with a null name gets no row (the server fetches the name, then calls again)');
reset role;

select is(
  (select count(*)::int from public.users where auth_subject = 'user_test_new_wren'),
  0, 'a null name creates nothing');

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"user_test_new_wren","role":"authenticated"}', true);

select is(
  (select row(display_name, role)::text from public.ensure_current_user('Wren')),
  row('Wren', 'USER'::public.app_role)::text,
  'the first call with a name creates a USER row');

select is(
  (select count(*)::int from public.ensure_current_user('Someone Else')),
  1, 'a second call returns the same single row');
reset role;

select is(
  (select count(*)::int from public.users where auth_subject = 'user_test_new_wren'),
  1, 'exactly one users row exists for the subject');

select is(
  (select display_name from public.users where auth_subject = 'user_test_new_wren'),
  'Wren', 'the second call did not rename the new user');

-- A forged role claim does not make the new row an ADMIN.
set local role authenticated;
select set_config('request.jwt.claims',
  '{"sub":"user_test_new_forger","role":"authenticated","app_role":"ADMIN","user_role":"ADMIN"}', true);
select is(
  (select role from public.ensure_current_user('Forger')),
  'USER'::public.app_role, 'forged role claims are ignored: new rows are USER');
reset role;

-- =============================================================================
-- Display name cleaning (matches users_display_name_check)
-- =============================================================================
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"user_test_new_xss","role":"authenticated"}', true);
select is(
  (select display_name from public.ensure_current_user('  <b>Mallory</b>  ')),
  'bMallory/b', '< and > are stripped and the name is trimmed');

select set_config('request.jwt.claims', '{"sub":"user_test_new_blank","role":"authenticated"}', true);
select is(
  (select display_name from public.ensure_current_user(' <> ')),
  'Explorer', 'a name that is empty after cleaning falls back to Explorer');

select set_config('request.jwt.claims', '{"sub":"user_test_new_long","role":"authenticated"}', true);
select is(
  (select char_length(display_name) from public.ensure_current_user(repeat('é', 100))),
  80, 'long names are capped at 80 characters');

select set_config('request.jwt.claims', '{"sub":"user_test_new_pad","role":"authenticated"}', true);
select is(
  (select display_name from public.ensure_current_user(repeat('a', 79) || '   b')),
  repeat('a', 79), 'the cap is applied before the final trim, so no trailing space is stored');

select set_config('request.jwt.claims', '{"sub":"user_test_new_bidi","role":"authenticated"}', true);
select is(
  (select display_name from public.ensure_current_user(
    'Wr' || chr(8203) || 'en' || chr(8238) || chr(8294) || chr(65279))),
  'Wren', 'zero-width, bidi-override and BOM characters are stripped from names');
reset role;

-- =============================================================================
-- After provisioning, the caller can check in under reviews_insert_own (AC 5.3)
-- =============================================================================
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"user_test_new_checkin","role":"authenticated"}', true);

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
  'user_test_new_checkin', 'the review belongs to the provisioned caller');

select * from finish();
rollback;
