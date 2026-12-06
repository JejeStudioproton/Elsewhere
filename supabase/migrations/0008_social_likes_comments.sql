-- Persisted likes and comments for Elsewhere social posts, respecting the existing friends-only feed.
create table if not exists public.social_post_likes (
  post_id uuid not null references public.social_posts(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (post_id, user_id)
);
create index if not exists social_post_likes_post_idx on public.social_post_likes(post_id);

alter table public.social_post_likes enable row level security;
drop policy if exists "Read likes on visible posts" on public.social_post_likes;
create policy "Read likes on visible posts" on public.social_post_likes for select to authenticated
using (exists (
  select 1 from public.social_posts s
  where s.id = post_id and (s.author_id = (select auth.uid()) or public.elsewhere_are_friends(s.author_id, (select auth.uid())))
));
drop policy if exists "Like visible posts as self" on public.social_post_likes;
create policy "Like visible posts as self" on public.social_post_likes for insert to authenticated
with check (user_id = (select auth.uid()) and exists (
  select 1 from public.social_posts s
  where s.id = post_id and (s.author_id = (select auth.uid()) or public.elsewhere_are_friends(s.author_id, (select auth.uid())))
));
drop policy if exists "Remove own likes" on public.social_post_likes;
create policy "Remove own likes" on public.social_post_likes for delete to authenticated
using (user_id = (select auth.uid()));
grant select, insert, delete on public.social_post_likes to authenticated;

create table if not exists public.social_post_comments (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references public.social_posts(id) on delete cascade,
  author_id uuid not null references auth.users(id) on delete cascade,
  body text not null check (char_length(trim(body)) between 1 and 1000),
  created_at timestamptz not null default now()
);
create index if not exists social_post_comments_post_created_idx on public.social_post_comments(post_id, created_at asc);
alter table public.social_post_comments enable row level security;
drop policy if exists "Read comments on visible posts" on public.social_post_comments;
create policy "Read comments on visible posts" on public.social_post_comments for select to authenticated
using (exists (
  select 1 from public.social_posts s
  where s.id = post_id and (s.author_id = (select auth.uid()) or public.elsewhere_are_friends(s.author_id, (select auth.uid())))
));
drop policy if exists "Comment on visible posts as self" on public.social_post_comments;
create policy "Comment on visible posts as self" on public.social_post_comments for insert to authenticated
with check (author_id = (select auth.uid()) and char_length(trim(body)) between 1 and 1000 and exists (
  select 1 from public.social_posts s
  where s.id = post_id and (s.author_id = (select auth.uid()) or public.elsewhere_are_friends(s.author_id, (select auth.uid())))
));
drop policy if exists "Delete own comments" on public.social_post_comments;
create policy "Delete own comments" on public.social_post_comments for delete to authenticated
using (author_id = (select auth.uid()));
grant select, insert, delete on public.social_post_comments to authenticated;

create or replace function public.elsewhere_social_comments()
returns table(id uuid, post_id uuid, author_id uuid, author_name text, body text, created_at timestamptz)
language sql stable security definer set search_path = ''
as $$
  select c.id, c.post_id, c.author_id,
    coalesce(nullif(trim(p.full_name), ''), 'Usuario de Elsewhere'),
    c.body, c.created_at
  from public.social_post_comments c
  join public.profiles p on p.id = c.author_id
  join public.social_posts s on s.id = c.post_id
  where auth.uid() is not null
    and (s.author_id = auth.uid() or public.elsewhere_are_friends(s.author_id, auth.uid()))
  order by c.created_at asc
  limit 1000;
$$;
grant execute on function public.elsewhere_social_comments() to authenticated;
notify pgrst, 'reload schema';
