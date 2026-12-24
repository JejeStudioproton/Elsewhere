create table if not exists public.destination_experiences (
  id uuid primary key default gen_random_uuid(),
  trip_id text not null unique references public.trips(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade default auth.uid(),
  destination text not null,
  status text not null default 'queued' check (status in ('queued','researching','generating','ready','failed')),
  stage text not null default 'queued',
  progress integer not null default 0 check (progress between 0 and 100),
  content jsonb not null default '{}'::jsonb,
  asset_manifest jsonb not null default '[]'::jsonb,
  source_manifest jsonb not null default '[]'::jsonb,
  error_message text,
  generated_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists destination_experiences_user_id_idx on public.destination_experiences(user_id);
create index if not exists destination_experiences_status_idx on public.destination_experiences(status, updated_at);
alter table public.destination_experiences enable row level security;
drop policy if exists "Users can read their own destination experiences" on public.destination_experiences;
create policy "Users can read their own destination experiences" on public.destination_experiences
  for select to authenticated using ((select auth.uid()) = user_id);
drop policy if exists "Users can insert their own destination experiences" on public.destination_experiences;
create policy "Users can insert their own destination experiences" on public.destination_experiences
  for insert to authenticated with check ((select auth.uid()) = user_id);
drop policy if exists "Users can update their own destination experiences" on public.destination_experiences;
create policy "Users can update their own destination experiences" on public.destination_experiences
  for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
grant select, insert, update on public.destination_experiences to authenticated;
