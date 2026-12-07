-- Instagram-style stories: image/video media and optional text overlay.
alter table public.friend_statuses add column if not exists media_path text;
alter table public.friend_statuses add column if not exists media_type text;
alter table public.friend_statuses add column if not exists overlay_text text not null default '';
alter table public.friend_statuses drop constraint if exists friend_statuses_status_text_check;
alter table public.friend_statuses add constraint friend_statuses_status_text_check
  check ((char_length(trim(status_text)) between 1 and 100)
    or (media_path is not null and char_length(trim(status_text)) = 0));

-- The original policy required non-empty text, which would reject photo-only stories.
drop policy if exists "Users manage own status" on public.friend_statuses;
create policy "Users manage own status" on public.friend_statuses for all to authenticated
using (user_id = (select auth.uid()))
with check (user_id = (select auth.uid()) and (
  char_length(trim(status_text)) between 1 and 100
  or (media_path is not null and char_length(trim(status_text)) = 0)
));
alter table public.friend_statuses drop constraint if exists friend_statuses_media_type_check;
alter table public.friend_statuses add constraint friend_statuses_media_type_check
  check (media_type is null or media_type in ('image', 'video'));

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('friend-status-media', 'friend-status-media', false, 31457280,
  array['image/jpeg','image/png','image/webp','image/gif','image/heic','image/heif','video/mp4','video/quicktime','video/webm'])
on conflict (id) do update set public = false, file_size_limit = 31457280,
  allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "Story owners upload their media" on storage.objects;
create policy "Story owners upload their media" on storage.objects for insert to authenticated
with check (bucket_id = 'friend-status-media' and (storage.foldername(name))[1] = (select auth.uid())::text);
drop policy if exists "Story owners update their media" on storage.objects;
create policy "Story owners update their media" on storage.objects for update to authenticated
using (bucket_id = 'friend-status-media' and (storage.foldername(name))[1] = (select auth.uid())::text)
with check (bucket_id = 'friend-status-media' and (storage.foldername(name))[1] = (select auth.uid())::text);
drop policy if exists "Story owners delete their media" on storage.objects;
create policy "Story owners delete their media" on storage.objects for delete to authenticated
using (bucket_id = 'friend-status-media' and (storage.foldername(name))[1] = (select auth.uid())::text);
drop policy if exists "Friends read active story media" on storage.objects;
create policy "Friends read active story media" on storage.objects for select to authenticated
using (bucket_id = 'friend-status-media' and exists (
  select 1 from public.friend_statuses s
  where s.media_path = name and s.expires_at > now()
    and (s.user_id = (select auth.uid()) or public.elsewhere_are_friends(s.user_id, (select auth.uid())))
));

drop function if exists public.elsewhere_friend_statuses();
create function public.elsewhere_friend_statuses()
returns table(user_id uuid, full_name text, avatar_url text, status_text text,
  updated_at timestamptz, expires_at timestamptz, media_path text, media_type text, overlay_text text)
language sql stable security definer set search_path = ''
as $$
  select s.user_id, coalesce(nullif(trim(p.full_name), ''), 'Usuario de Elsewhere'),
    p.avatar_url, s.status_text, s.updated_at, s.expires_at, s.media_path, s.media_type, s.overlay_text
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
