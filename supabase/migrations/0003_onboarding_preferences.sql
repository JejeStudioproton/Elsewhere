-- Ensure the onboarding questionnaire can persist preferences in Supabase,
-- even if the original initial schema migration was not applied to this project.
create table if not exists public.preferences (
  id text primary key default gen_random_uuid()::text,
  created_by_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  name text,
  photo text,
  interests jsonb not null default '[]'::jsonb,
  pace text,
  budget text,
  transportation text,
  walking text,
  daily_start text,
  daily_end text,
  language text,
  currency text,
  notify_trip_reminders boolean,
  notify_recommendations boolean,
  notify_reservations boolean,
  notify_offers boolean,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.preferences enable row level security;

drop policy if exists "Users read own preferences" on public.preferences;
create policy "Users read own preferences"
  on public.preferences for select to authenticated
  using (created_by_id = (select auth.uid()));

drop policy if exists "Users insert own preferences" on public.preferences;
create policy "Users insert own preferences"
  on public.preferences for insert to authenticated
  with check (created_by_id = (select auth.uid()));

drop policy if exists "Users update own preferences" on public.preferences;
create policy "Users update own preferences"
  on public.preferences for update to authenticated
  using (created_by_id = (select auth.uid()))
  with check (created_by_id = (select auth.uid()));

drop policy if exists "Users delete own preferences" on public.preferences;
create policy "Users delete own preferences"
  on public.preferences for delete to authenticated
  using (created_by_id = (select auth.uid()));

create index if not exists preferences_created_by_id_idx
  on public.preferences(created_by_id);
