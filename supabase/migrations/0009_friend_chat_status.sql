-- Private friend-to-friend chat and short-lived profile statuses.
create table if not exists public.friend_chats (
  id uuid primary key default gen_random_uuid(),
  user_one uuid not null references auth.users(id) on delete cascade,
  user_two uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (user_one < user_two),
  unique (user_one, user_two)
);
create index if not exists friend_chats_user_two_idx on public.friend_chats(user_two, updated_at desc);
alter table public.friend_chats enable row level security;
drop policy if exists "Friends can read their chats" on public.friend_chats;
create policy "Friends can read their chats" on public.friend_chats for select to authenticated
using ((user_one = (select auth.uid()) or user_two = (select auth.uid()))
  and public.elsewhere_are_friends(user_one, user_two));
drop policy if exists "Friends can create their chats" on public.friend_chats;
create policy "Friends can create their chats" on public.friend_chats for insert to authenticated
with check ((user_one = (select auth.uid()) or user_two = (select auth.uid()))
  and public.elsewhere_are_friends(user_one, user_two));
drop policy if exists "Chat members update their chats" on public.friend_chats;
create policy "Chat members update their chats" on public.friend_chats for update to authenticated
using ((user_one = (select auth.uid()) or user_two = (select auth.uid()))
  and public.elsewhere_are_friends(user_one, user_two))
with check ((user_one = (select auth.uid()) or user_two = (select auth.uid()))
  and public.elsewhere_are_friends(user_one, user_two));
grant select, insert, update on public.friend_chats to authenticated;

create table if not exists public.friend_chat_messages (
  id uuid primary key default gen_random_uuid(),
  chat_id uuid not null references public.friend_chats(id) on delete cascade,
  sender_id uuid not null references auth.users(id) on delete cascade,
  body text not null check (char_length(trim(body)) between 1 and 2000),
  created_at timestamptz not null default now()
);
create index if not exists friend_chat_messages_chat_created_idx on public.friend_chat_messages(chat_id, created_at asc);
alter table public.friend_chat_messages enable row level security;
drop policy if exists "Chat members read messages" on public.friend_chat_messages;
create policy "Chat members read messages" on public.friend_chat_messages for select to authenticated
using (exists (select 1 from public.friend_chats c where c.id = chat_id
  and (c.user_one = (select auth.uid()) or c.user_two = (select auth.uid()))
  and public.elsewhere_are_friends(c.user_one, c.user_two)));
drop policy if exists "Chat members send own messages" on public.friend_chat_messages;
create policy "Chat members send own messages" on public.friend_chat_messages for insert to authenticated
with check (sender_id = (select auth.uid()) and exists (
  select 1 from public.friend_chats c where c.id = chat_id
  and (c.user_one = (select auth.uid()) or c.user_two = (select auth.uid()))
  and public.elsewhere_are_friends(c.user_one, c.user_two)));
grant select, insert on public.friend_chat_messages to authenticated;

create table if not exists public.friend_statuses (
  user_id uuid primary key references auth.users(id) on delete cascade,
  status_text text not null check (char_length(trim(status_text)) between 1 and 100),
  updated_at timestamptz not null default now(),
  expires_at timestamptz not null default (now() + interval '24 hours')
);
alter table public.friend_statuses enable row level security;
drop policy if exists "Users manage own status" on public.friend_statuses;
create policy "Users manage own status" on public.friend_statuses for all to authenticated
using (user_id = (select auth.uid()))
with check (user_id = (select auth.uid()) and char_length(trim(status_text)) between 1 and 100);
drop policy if exists "Friends read active statuses" on public.friend_statuses;
create policy "Friends read active statuses" on public.friend_statuses for select to authenticated
using (expires_at > now() and exists (
  select 1 from public.friend_requests r
  where r.status = 'accepted'
  and ((r.sender_id = (select auth.uid()) and r.recipient_id = user_id)
    or (r.recipient_id = (select auth.uid()) and r.sender_id = user_id))
));
grant select, insert, update, delete on public.friend_statuses to authenticated;

create or replace function public.elsewhere_friend_statuses()
returns table(user_id uuid, full_name text, avatar_url text, status_text text, updated_at timestamptz, expires_at timestamptz)
language sql stable security definer set search_path = ''
as $$
  select s.user_id, coalesce(nullif(trim(p.full_name), ''), 'Usuario de Elsewhere'),
    p.avatar_url, s.status_text, s.updated_at, s.expires_at
  from public.friend_statuses s
  join public.profiles p on p.id = s.user_id
  where auth.uid() is not null and s.expires_at > now()
    and exists (select 1 from public.friend_requests r where r.status = 'accepted'
      and ((r.sender_id = auth.uid() and r.recipient_id = s.user_id)
        or (r.recipient_id = auth.uid() and r.sender_id = s.user_id)))
  order by s.updated_at desc limit 100;
$$;
grant execute on function public.elsewhere_friend_statuses() to authenticated;
notify pgrst, 'reload schema';

-- Enable realtime delivery for chat messages when the standard Supabase publication exists.
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
     and not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'friend_chat_messages') then
    alter publication supabase_realtime add table public.friend_chat_messages;
  end if;
end $$;
