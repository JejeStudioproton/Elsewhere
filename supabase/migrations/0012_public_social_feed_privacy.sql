-- Public/private social profiles and a ranked discovery feed.
-- Existing accounts remain private by default; users explicitly opt into public discovery.
alter table public.profiles add column if not exists is_private boolean not null default true;

create or replace function public.elsewhere_can_view_social_post(post_uuid uuid, viewer_uuid uuid default auth.uid())
returns boolean language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.social_posts s join public.profiles p on p.id = s.author_id
    where s.id = post_uuid and viewer_uuid is not null
      and (s.author_id = viewer_uuid or not coalesce(p.is_private, true) or public.elsewhere_are_friends(s.author_id, viewer_uuid))
  );
$$;
grant execute on function public.elsewhere_can_view_social_post(uuid, uuid) to authenticated;

drop policy if exists "Read own and friends posts" on public.social_posts;
drop policy if exists "Read visible social posts" on public.social_posts;
create policy "Read visible social posts" on public.social_posts for select to authenticated
using (author_id = (select auth.uid()) or not coalesce((select p.is_private from public.profiles p where p.id = author_id), true) or public.elsewhere_are_friends(author_id, (select auth.uid())));

create or replace function public.elsewhere_social_feed()
returns table(id uuid, author_id uuid, author_name text, avatar_url text, caption text, image_path text, created_at timestamptz)
language sql stable security definer set search_path = ''
as $$
  select s.id, s.author_id, coalesce(nullif(trim(p.full_name), ''), 'Usuario de Elsewhere'),
    p.avatar_url, s.caption, s.image_path, s.created_at
  from public.social_posts s join public.profiles p on p.id = s.author_id
  where auth.uid() is not null
    and (s.author_id = auth.uid() or not coalesce(p.is_private, true) or public.elsewhere_are_friends(s.author_id, auth.uid()))
  order by (
    (select count(*) from public.social_post_likes l where l.post_id = s.id) * 2.0
    + (select count(*) from public.social_post_comments c where c.post_id = s.id) * 3.0
    + greatest(0, 72 - extract(epoch from (now() - s.created_at)) / 3600) * 0.18
    + case when public.elsewhere_are_friends(s.author_id, auth.uid()) then 2.0 else 0 end
  ) desc, s.created_at desc
  limit 100;
$$;
grant execute on function public.elsewhere_social_feed() to authenticated;

create or replace function public.elsewhere_social_comments()
returns table(id uuid, post_id uuid, author_id uuid, author_name text, body text, created_at timestamptz)
language sql stable security definer set search_path = ''
as $$
  select c.id, c.post_id, c.author_id,
    coalesce(nullif(trim(p.full_name), ''), 'Usuario de Elsewhere'),
    c.body, c.created_at
  from public.social_post_comments c
  join public.profiles p on p.id = c.author_id
  where auth.uid() is not null and public.elsewhere_can_view_social_post(c.post_id, auth.uid())
  order by c.created_at asc
  limit 500;
$$;
grant execute on function public.elsewhere_social_comments() to authenticated;

drop policy if exists "Read likes on visible posts" on public.social_post_likes;
create policy "Read likes on visible posts" on public.social_post_likes for select to authenticated using (public.elsewhere_can_view_social_post(post_id, (select auth.uid())));
drop policy if exists "Like visible posts as self" on public.social_post_likes;
create policy "Like visible posts as self" on public.social_post_likes for insert to authenticated with check (user_id = (select auth.uid()) and public.elsewhere_can_view_social_post(post_id, (select auth.uid())));

drop policy if exists "Read comments on visible posts" on public.social_post_comments;
create policy "Read comments on visible posts" on public.social_post_comments for select to authenticated using (public.elsewhere_can_view_social_post(post_id, (select auth.uid())));
drop policy if exists "Comment on visible posts as self" on public.social_post_comments;
create policy "Comment on visible posts as self" on public.social_post_comments for insert to authenticated with check (author_id = (select auth.uid()) and char_length(trim(body)) between 1 and 1000 and public.elsewhere_can_view_social_post(post_id, (select auth.uid())));

drop policy if exists "Read own or friends social post images" on storage.objects;
create policy "Read visible social post images" on storage.objects for select to authenticated using (
  bucket_id = 'social-posts' and (
    (storage.foldername(name))[1] = (select auth.uid())::text
    or exists (
      select 1 from public.social_posts s join public.profiles p on p.id = s.author_id
      where s.image_path = name and (not coalesce(p.is_private, true) or public.elsewhere_are_friends(s.author_id, (select auth.uid())))
    )
  )
);
notify pgrst, 'reload schema';
