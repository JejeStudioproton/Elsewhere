-- Restrict friendship checks to relationships involving the caller.
-- The original SECURITY DEFINER function could be called with two arbitrary
-- user IDs and disclose whether those users were friends.
create or replace function public.elsewhere_are_friends(a uuid, b uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select auth.uid() is not null
    and (auth.uid() = a or auth.uid() = b)
    and exists (
      select 1
      from public.friend_requests r
      where r.status = 'accepted'
        and (
          (r.sender_id = a and r.recipient_id = b)
          or (r.sender_id = b and r.recipient_id = a)
        )
    );
$$;

-- PostgreSQL grants EXECUTE on new functions to PUBLIC by default.
-- Explicitly remove anonymous/public execution and grant it only to signed-in
-- users. Internal SECURITY DEFINER RPCs and RLS checks continue to work when
-- one of the checked IDs is the authenticated caller.
revoke all on function public.elsewhere_are_friends(uuid, uuid) from public, anon;
grant execute on function public.elsewhere_are_friends(uuid, uuid) to authenticated;

notify pgrst, 'reload schema';
