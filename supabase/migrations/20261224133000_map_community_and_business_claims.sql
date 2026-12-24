create table if not exists public.place_review_photos (
 id uuid primary key default gen_random_uuid(), place_id text not null, place_name text not null,
 user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
 reviewer_name text not null default 'Viajero de Elsewhere', dish_name text not null default '', caption text not null default '',
 rating smallint not null default 5 check (rating between 1 and 5), storage_path text not null unique, public_url text not null,
 moderation_status text not null default 'pending' check (moderation_status in ('pending','approved','rejected')),
 created_at timestamptz not null default now(), reviewed_at timestamptz
);
create index if not exists place_review_photos_place_status_created_idx on public.place_review_photos(place_id, moderation_status, created_at desc);
alter table public.place_review_photos enable row level security;
drop policy if exists "Approved community photos are public" on public.place_review_photos;
create policy "Approved community photos are public" on public.place_review_photos for select to anon, authenticated using (moderation_status='approved');
drop policy if exists "Users can view own community photos" on public.place_review_photos;
create policy "Users can view own community photos" on public.place_review_photos for select to authenticated using (user_id=auth.uid());
drop policy if exists "Authenticated users can upload own community photos" on public.place_review_photos;
create policy "Authenticated users can upload own community photos" on public.place_review_photos for insert to authenticated with check (user_id=auth.uid() and moderation_status='pending');
grant select,insert on public.place_review_photos to anon,authenticated;

create table if not exists public.business_claims (
 id uuid primary key default gen_random_uuid(), place_id text not null, place_name text not null, address text not null default '',
 claimant_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
 business_name text not null, business_email text not null, phone text not null default '', website text not null default '',
 claimant_role text not null default 'owner', message text not null default '', logo_url text, facade_url text,
 dish_photo_urls text[] not null default '{}', status text not null default 'pending' check (status in ('pending','approved','rejected')),
 created_at timestamptz not null default now(), updated_at timestamptz not null default now(), reviewed_at timestamptz
);
create index if not exists business_claims_place_status_idx on public.business_claims(place_id,status);
create unique index if not exists business_claims_one_active_per_place_idx on public.business_claims(place_id) where status in ('pending','approved');
alter table public.business_claims enable row level security;
drop policy if exists "Users can submit business claims for themselves" on public.business_claims;
create policy "Users can submit business claims for themselves" on public.business_claims for insert to authenticated with check (claimant_id=auth.uid() and status='pending');
drop policy if exists "Claimants can view their own business claims" on public.business_claims;
create policy "Claimants can view their own business claims" on public.business_claims for select to authenticated using (claimant_id=auth.uid());
drop policy if exists "Approved business media is public" on public.business_claims;
create policy "Approved business media is public" on public.business_claims for select to anon,authenticated using (status='approved');
grant select,insert on public.business_claims to anon,authenticated;

create table if not exists public.community_rewards (
 user_id uuid primary key references auth.users(id) on delete cascade, points integer not null default 0 check(points>=0),
 approved_photo_count integer not null default 0 check(approved_photo_count>=0), badge text not null default 'Explorador', updated_at timestamptz not null default now()
);
alter table public.community_rewards enable row level security;
drop policy if exists "Users can read own community rewards" on public.community_rewards;
create policy "Users can read own community rewards" on public.community_rewards for select to authenticated using(user_id=auth.uid());
grant select on public.community_rewards to authenticated;

create or replace function public.reward_approved_place_photo() returns trigger language plpgsql security definer set search_path=public as $$
begin
 if new.moderation_status='approved' and (tg_op='INSERT' or old.moderation_status is distinct from 'approved') then
  insert into public.community_rewards(user_id,points,approved_photo_count,badge,updated_at) values(new.user_id,25,1,'Fotógrafo viajero',now())
  on conflict(user_id) do update set points=public.community_rewards.points+25,
   approved_photo_count=public.community_rewards.approved_photo_count+1,
   badge=case when public.community_rewards.approved_photo_count+1>=10 then 'Guía visual' when public.community_rewards.approved_photo_count+1>=5 then 'Ojo viajero' else 'Fotógrafo viajero' end,
   updated_at=now();
 end if;
 return new;
end; $$;
drop trigger if exists place_photo_approved_reward on public.place_review_photos;
create trigger place_photo_approved_reward after insert or update of moderation_status on public.place_review_photos for each row execute function public.reward_approved_place_photo();

insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('map-community-images','map-community-images',true,8388608,array['image/jpeg','image/png','image/webp'])
on conflict(id) do update set public=true,file_size_limit=8388608,allowed_mime_types=array['image/jpeg','image/png','image/webp'];
drop policy if exists "Community image files are publicly readable" on storage.objects;
create policy "Community image files are publicly readable" on storage.objects for select to anon,authenticated using(bucket_id='map-community-images');
drop policy if exists "Users upload community images to own folder" on storage.objects;
create policy "Users upload community images to own folder" on storage.objects for insert to authenticated with check(bucket_id='map-community-images' and (storage.foldername(name))[1]=auth.uid()::text);
drop policy if exists "Users delete their own community images" on storage.objects;
create policy "Users delete their own community images" on storage.objects for delete to authenticated using(bucket_id='map-community-images' and (storage.foldername(name))[1]=auth.uid()::text);
