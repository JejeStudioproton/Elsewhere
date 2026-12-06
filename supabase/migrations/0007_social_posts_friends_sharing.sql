-- Elsewhere social features: friend requests, private friend feed and safe trip snapshots.
create extension if not exists pgcrypto;

create table if not exists public.friend_requests (
  id uuid primary key default gen_random_uuid(),
  sender_id uuid not null references auth.users(id) on delete cascade,
  recipient_id uuid not null references auth.users(id) on delete cascade,
  status text not null default 'pending' check (status in ('pending','accepted','declined')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (sender_id <> recipient_id)
);
create unique index if not exists friend_requests_pending_pair_idx
  on public.friend_requests (least(sender_id, recipient_id), greatest(sender_id, recipient_id))
  where status = 'pending';
create index if not exists friend_requests_recipient_idx on public.friend_requests(recipient_id, status);
create index if not exists friend_requests_sender_idx on public.friend_requests(sender_id, status);

create or replace function public.elsewhere_are_friends(a uuid, b uuid)
returns boolean language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.friend_requests r
    where r.status = 'accepted'
      and ((r.sender_id = a and r.recipient_id = b) or (r.sender_id = b and r.recipient_id = a))
  );
$$;

alter table public.friend_requests enable row level security;
drop policy if exists "Users read own friend requests" on public.friend_requests;
create policy "Users read own friend requests" on public.friend_requests
  for select to authenticated using (sender_id = (select auth.uid()) or recipient_id = (select auth.uid()));
drop policy if exists "Users send friend requests" on public.friend_requests;
create policy "Users send friend requests" on public.friend_requests
  for insert to authenticated with check (sender_id = (select auth.uid()) and recipient_id <> (select auth.uid()) and status = 'pending');
drop policy if exists "Recipients respond to friend requests" on public.friend_requests;
create policy "Recipients respond to friend requests" on public.friend_requests
  for update to authenticated using (recipient_id = (select auth.uid()) and status = 'pending')
  with check (recipient_id = (select auth.uid()) and status in ('accepted','declined'));
drop policy if exists "Senders cancel pending requests" on public.friend_requests;
create policy "Senders cancel pending requests" on public.friend_requests
  for delete to authenticated using (sender_id = (select auth.uid()) and status = 'pending');
grant select, insert, delete on public.friend_requests to authenticated;
revoke update on public.friend_requests from authenticated;
grant update (status, updated_at) on public.friend_requests to authenticated;
grant execute on function public.elsewhere_are_friends(uuid, uuid) to authenticated;

-- Search returns only public profile fields; email and other account data are never exposed.
create or replace function public.elsewhere_search_users(search_term text)
returns table(id uuid, full_name text, avatar_url text)
language sql stable security definer set search_path = ''
as $$
  select p.id, coalesce(nullif(trim(p.full_name), ''), 'Usuario de Elsewhere') as full_name, p.avatar_url
  from public.profiles p
  where auth.uid() is not null
    and p.id <> auth.uid()
    and length(trim(coalesce(search_term, ''))) >= 2
    and coalesce(p.full_name, '') ilike ('%' || left(trim(search_term), 60) || '%')
    and not exists (
      select 1 from public.friend_requests r
      where ((r.sender_id = auth.uid() and r.recipient_id = p.id)
          or (r.sender_id = p.id and r.recipient_id = auth.uid()))
        and r.status in ('pending','accepted')
    )
  order by p.full_name
  limit 20;
$$;
grant execute on function public.elsewhere_search_users(text) to authenticated;

create or replace function public.elsewhere_list_friend_requests()
returns table(id uuid, status text, direction text, other_user_id uuid, full_name text, avatar_url text, created_at timestamptz)
language sql stable security definer set search_path = ''
as $$
  select r.id, r.status,
    case when r.recipient_id = auth.uid() then 'incoming' else 'outgoing' end,
    case when r.recipient_id = auth.uid() then r.sender_id else r.recipient_id end,
    coalesce(nullif(trim(p.full_name), ''), 'Usuario de Elsewhere'),
    p.avatar_url, r.created_at
  from public.friend_requests r
  join public.profiles p on p.id = case when r.recipient_id = auth.uid() then r.sender_id else r.recipient_id end
  where auth.uid() is not null
    and (r.sender_id = auth.uid() or r.recipient_id = auth.uid())
    and (r.status = 'pending' or (r.status = 'accepted' and r.sender_id <> auth.uid()))
  order by r.created_at desc
  limit 100;
$$;
grant execute on function public.elsewhere_list_friend_requests() to authenticated;

create or replace function public.elsewhere_list_friends()
returns table(id uuid, full_name text, avatar_url text)
language sql stable security definer set search_path = ''
as $$
  select p.id, coalesce(nullif(trim(p.full_name), ''), 'Usuario de Elsewhere'), p.avatar_url
  from public.friend_requests r
  join public.profiles p on p.id = case when r.sender_id = auth.uid() then r.recipient_id else r.sender_id end
  where r.status = 'accepted' and (r.sender_id = auth.uid() or r.recipient_id = auth.uid())
  order by p.full_name;
$$;
grant execute on function public.elsewhere_list_friends() to authenticated;

create table if not exists public.social_posts (
  id uuid primary key default gen_random_uuid(),
  author_id uuid not null references auth.users(id) on delete cascade,
  caption text not null default '' check (char_length(caption) <= 2200),
  image_path text,
  created_at timestamptz not null default now(),
  check (char_length(caption) > 0 or image_path is not null)
);
create index if not exists social_posts_author_created_idx on public.social_posts(author_id, created_at desc);
alter table public.social_posts enable row level security;
drop policy if exists "Read own and friends posts" on public.social_posts;
create policy "Read own and friends posts" on public.social_posts for select to authenticated
  using (author_id = (select auth.uid()) or public.elsewhere_are_friends(author_id, (select auth.uid())));
drop policy if exists "Create own social posts" on public.social_posts;
create policy "Create own social posts" on public.social_posts for insert to authenticated
  with check (author_id = (select auth.uid()) and (image_path is null or (storage.foldername(image_path))[1] = (select auth.uid())::text));
drop policy if exists "Delete own social posts" on public.social_posts;
create policy "Delete own social posts" on public.social_posts for delete to authenticated
  using (author_id = (select auth.uid()));
grant select, insert, delete on public.social_posts to authenticated;

create or replace function public.elsewhere_social_feed()
returns table(id uuid, author_id uuid, author_name text, avatar_url text, caption text, image_path text, created_at timestamptz)
language sql stable security definer set search_path = ''
as $$
  select s.id, s.author_id, coalesce(nullif(trim(p.full_name), ''), 'Usuario de Elsewhere'),
    p.avatar_url, s.caption, s.image_path, s.created_at
  from public.social_posts s
  join public.profiles p on p.id = s.author_id
  where auth.uid() is not null
    and (s.author_id = auth.uid() or public.elsewhere_are_friends(s.author_id, auth.uid()))
  order by s.created_at desc
  limit 100;
$$;
grant execute on function public.elsewhere_social_feed() to authenticated;

-- Shared trips are deliberately a limited snapshot, not access to private reservations or live trip records.
create table if not exists public.shared_trips (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  friend_id uuid not null references auth.users(id) on delete cascade,
  trip_snapshot jsonb not null,
  created_at timestamptz not null default now(),
  check (owner_id <> friend_id)
);
create unique index if not exists shared_trips_source_trip_idx
  on public.shared_trips(owner_id, friend_id, (trip_snapshot->>'source_trip_id'));
create index if not exists shared_trips_friend_created_idx on public.shared_trips(friend_id, created_at desc);
alter table public.shared_trips enable row level security;
drop policy if exists "Owners and recipients read shared trip snapshots" on public.shared_trips;
create policy "Owners and recipients read shared trip snapshots" on public.shared_trips for select to authenticated
  using (owner_id = (select auth.uid()) or friend_id = (select auth.uid()));
drop policy if exists "Share trips with accepted friends" on public.shared_trips;
create policy "Share trips with accepted friends" on public.shared_trips for insert to authenticated
  with check (owner_id = (select auth.uid()) and public.elsewhere_are_friends(owner_id, friend_id));
drop policy if exists "Owners revoke shared trip snapshots" on public.shared_trips;
create policy "Owners revoke shared trip snapshots" on public.shared_trips for delete to authenticated
  using (owner_id = (select auth.uid()));
grant select, insert, delete on public.shared_trips to authenticated;

create or replace function public.elsewhere_shared_trip_feed()
returns table(id uuid, owner_id uuid, owner_name text, trip_snapshot jsonb, created_at timestamptz)
language sql stable security definer set search_path = ''
as $$
  select s.id, s.owner_id, coalesce(nullif(trim(p.full_name), ''), 'Usuario de Elsewhere'), s.trip_snapshot, s.created_at
  from public.shared_trips s join public.profiles p on p.id = s.owner_id
  where auth.uid() is not null and (s.owner_id = auth.uid() or s.friend_id = auth.uid())
  order by s.created_at desc limit 100;
$$;
grant execute on function public.elsewhere_shared_trip_feed() to authenticated;

-- Private bucket: a friend's feed can read only images belonging to posts the caller is allowed to see.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('social-posts', 'social-posts', false, 8388608, array['image/jpeg','image/png','image/webp','image/gif'])
on conflict (id) do update set public = false, file_size_limit = 8388608,
  allowed_mime_types = array['image/jpeg','image/png','image/webp','image/gif'];

drop policy if exists "Upload own social post images" on storage.objects;
create policy "Upload own social post images" on storage.objects for insert to authenticated
  with check (bucket_id = 'social-posts' and (storage.foldername(name))[1] = (select auth.uid())::text);
drop policy if exists "Read own or friends social post images" on storage.objects;
create policy "Read own or friends social post images" on storage.objects for select to authenticated
  using (
    bucket_id = 'social-posts' and (
      (storage.foldername(name))[1] = (select auth.uid())::text
      or exists (
        select 1 from public.social_posts s
        where s.image_path = name and public.elsewhere_are_friends(s.author_id, (select auth.uid()))
      )
    )
  );
drop policy if exists "Delete own social post images" on storage.objects;
create policy "Delete own social post images" on storage.objects for delete to authenticated
  using (bucket_id = 'social-posts' and (storage.foldername(name))[1] = (select auth.uid())::text);

notify pgrst, 'reload schema';
