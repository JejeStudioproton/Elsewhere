-- Run in the Supabase SQL Editor AFTER applying migrations/0004_complete_supabase_data_layer.sql and 0005_profile_storage.sql.
-- This is a read-only smoke test: it raises an error if required tables or RLS are missing.
do $$
declare
  t text;
  required_tables text[] := array[
    'profiles','places','trips','trip_days','activities','accommodations',
    'flights','reservations','expenses','collections','collection_items',
    'saved_places','preferences'
  ];
begin
  foreach t in array required_tables loop
    if to_regclass(format('public.%I', t)) is null then
      raise exception 'Missing required table: public.%', t;
    end if;
    if not exists (
      select 1
      from pg_class c
      join pg_namespace n on n.oid = c.relnamespace
      where n.nspname = 'public'
        and c.relname = t
        and c.relrowsecurity
    ) then
      raise exception 'RLS is not enabled on public.%', t;
    end if;
  end loop;

  if not exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'profiles' and column_name = 'full_name'
  ) then
    raise exception 'Missing profiles.full_name required for user profile compatibility';
  end if;

  if not exists (
    select 1 from pg_policies
    where schemaname = 'public'
      and tablename = 'places'
      and policyname = 'Public can read places'
      and cmd = 'SELECT'
  ) then
    raise exception 'Missing public read policy for places';
  end if;

  if not exists (
    select 1 from pg_policies
    where schemaname = 'public'
      and tablename = 'trips'
      and cmd = 'SELECT'
  ) then
    raise exception 'Missing user read policy for trips';
  end if;

  if not has_table_privilege('authenticated', 'public.trips', 'SELECT')
     or not has_table_privilege('authenticated', 'public.trips', 'INSERT')
     or not has_table_privilege('authenticated', 'public.trips', 'UPDATE')
     or not has_table_privilege('authenticated', 'public.trips', 'DELETE') then
    raise exception 'Missing authenticated SQL privileges for trips';
  end if;

  if not exists (
    select 1 from storage.buckets where id = 'avatars' and public = true
  ) then
    raise exception 'Missing public avatars storage bucket';
  end if;

  if not exists (
    select 1 from pg_trigger
    where tgname = 'friend_request_identity_guard'
      and tgrelid = 'public.friend_requests'::regclass
      and not tgisinternal
  ) then
    raise exception 'Missing friend request identity guard trigger';
  end if;

  if not exists (
    select 1 from pg_trigger
    where tgname = 'friend_chat_identity_guard'
      and tgrelid = 'public.friend_chats'::regclass
      and not tgisinternal
  ) then
    raise exception 'Missing friend chat identity guard trigger';
  end if;

  if not exists (
    select 1 from pg_trigger
    where tgname = 'prevent_profile_role_escalation'
      and tgrelid = 'public.profiles'::regclass
      and not tgisinternal
  ) then
    raise exception 'Missing profile role escalation guard trigger';
  end if;

  raise notice 'Elsewhere schema smoke test passed: required tables, RLS, grants, profile-role guard and social identity guards are present.';
end $$;

-- Review the policy inventory manually after the smoke test:
select tablename, policyname, cmd, roles
from pg_policies
where schemaname = 'public'
order by tablename, policyname;
