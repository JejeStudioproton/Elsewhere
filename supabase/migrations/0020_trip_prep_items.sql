-- Cross-device preparation checklist for each trip.
create table if not exists public.trip_prep_items (
  trip_id text primary key references public.trips(id) on delete cascade,
  created_by_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  items jsonb not null default '[]'::jsonb,
  updated_at timestamptz not null default now()
);
alter table public.trip_prep_items enable row level security;
drop policy if exists "Users read own trip prep" on public.trip_prep_items;
create policy "Users read own trip prep" on public.trip_prep_items
  for select to authenticated
  using (created_by_id = (select auth.uid()) and exists (
    select 1 from public.trips t where t.id = trip_prep_items.trip_id and t.created_by_id = (select auth.uid())
  ));
drop policy if exists "Users insert own trip prep" on public.trip_prep_items;
create policy "Users insert own trip prep" on public.trip_prep_items
  for insert to authenticated
  with check (created_by_id = (select auth.uid()) and exists (
    select 1 from public.trips t where t.id = trip_prep_items.trip_id and t.created_by_id = (select auth.uid())
  ));
drop policy if exists "Users update own trip prep" on public.trip_prep_items;
create policy "Users update own trip prep" on public.trip_prep_items
  for update to authenticated
  using (created_by_id = (select auth.uid()) and exists (
    select 1 from public.trips t where t.id = trip_prep_items.trip_id and t.created_by_id = (select auth.uid())
  ))
  with check (created_by_id = (select auth.uid()) and exists (
    select 1 from public.trips t where t.id = trip_prep_items.trip_id and t.created_by_id = (select auth.uid())
  ));
grant select, insert, update on public.trip_prep_items to authenticated;
