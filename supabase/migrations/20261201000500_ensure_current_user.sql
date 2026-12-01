-- Issue #7 — first-use provisioning of the caller's users row.
--
-- Clients can't write public.users (rls.sql), and reviews_insert_own needs
-- private.current_user_id() to resolve, so a signed-in Explorer with no row
-- can't check in. The server calls this with the user's own Clerk token
-- (lib/auth/session.ts), so no secret key is needed.
--
--   * Identity is auth.jwt() ->> 'sub' only. A missing or empty sub raises
--     42501.
--   * An existing row is returned unchanged: p_display_name is ignored, so a
--     name is never overwritten.
--   * With no row and a null name, nothing is created and no row is
--     returned. The server then fetches the name from Clerk once and calls
--     again, so Clerk's API is only hit on first sign-in.
--   * role is never taken from the caller. New rows get the column default
--     'USER'; the returned role is users.role, never a token claim.
--   * The name is cleaned like users_display_name_check: control characters
--     and < > removed, trimmed, capped at 80, trimmed again, and 'Explorer'
--     if nothing is left.
--   * SECURITY DEFINER with an empty search_path; EXECUTE for authenticated
--     only.
create or replace function public.ensure_current_user(p_display_name text default null)
returns table (id uuid, display_name text, role public.app_role)
language plpgsql
security definer
set search_path = ''
as $$
#variable_conflict use_column
declare
  v_sub text := (select auth.jwt() ->> 'sub');
  v_name text;
begin
  if v_sub is null or v_sub = '' then
    raise exception 'a signed-in session is required'
      using errcode = '42501';
  end if;

  if not exists (select 1 from public.users u where u.auth_subject = v_sub) then
    if p_display_name is null then
      return;
    end if;

    v_name := btrim(left(btrim(
      regexp_replace(p_display_name, '[<>[:cntrl:]]', '', 'g')), 80));
    if v_name = '' then
      v_name := 'Explorer';
    end if;

    insert into public.users (auth_subject, display_name)
    values (v_sub, v_name)
    on conflict (auth_subject) do nothing;
  end if;

  return query
    select u.id, u.display_name, u.role
    from public.users u
    where u.auth_subject = v_sub;
end;
$$;

revoke all on function public.ensure_current_user(text) from public, anon, service_role;
grant execute on function public.ensure_current_user(text) to authenticated;
