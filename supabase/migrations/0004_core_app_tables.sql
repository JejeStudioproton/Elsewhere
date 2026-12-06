-- Core tables required by the Elsewhere frontend after moving data access to Supabase.
-- Safe to apply when preferences already exists: all tables and policies are idempotent.
create extension if not exists pgcrypto;

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text,
  full_name text,
  avatar_url text,
  role text not null default 'user' check (role in ('admin','user')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.places (
  id text primary key default gen_random_uuid()::text,
  name text not null,
  destination text not null,
  description text,
  category text,
  image text,
  address text,
  latitude double precision,
  longitude double precision,
  estimated_duration text,
  price_level numeric,
  created_by_id uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.trips (
  id text primary key default gen_random_uuid()::text,
  created_by_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  name text not null,
  destination text not null,
  destination_type text,
  destination_country text,
  destination_lat double precision,
  destination_lng double precision,
  destination_bbox jsonb,
  destination_place_id text,
  start_date date not null,
  end_date date not null,
  adults numeric default 2,
  children numeric default 0,
  children_ages jsonb not null default '[]'::jsonb,
  budget text,
  currency text default 'EUR',
  interests jsonb not null default '[]'::jsonb,
  pace text,
  transportation text,
  walking text,
  daily_start text default '09:00',
  daily_end text default '22:00',
  food_preferences jsonb not null default '[]'::jsonb,
  accommodation_preference text,
  must_see_places jsonb not null default '[]'::jsonb,
  special_requirements text,
  cover_image text,
  overview text,
  status text default 'planning',
  total_budget numeric default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (end_date >= start_date)
);

create table if not exists public.trip_days (
  id text primary key default gen_random_uuid()::text,
  created_by_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  trip_id text not null references public.trips(id) on delete cascade,
  date date not null,
  day_number numeric default 1,
  title text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.activities (
  id text primary key default gen_random_uuid()::text,
  created_by_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  trip_day_id text not null references public.trip_days(id) on delete cascade,
  trip_id text references public.trips(id) on delete cascade,
  title text not null,
  place_id text,
  place_name text,
  place_image text,
  place_lat double precision,
  place_lng double precision,
  start_time text,
  end_time text,
  duration text,
  notes text,
  "order" numeric,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.accommodations (
  id text primary key default gen_random_uuid()::text,
  created_by_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  trip_id text not null references public.trips(id) on delete cascade,
  name text not null,
  address text,
  type text,
  check_in date,
  check_out date,
  confirmation text,
  room text,
  cost numeric,
  currency text,
  latitude double precision,
  longitude double precision,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.flights (
  id text primary key default gen_random_uuid()::text,
  created_by_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  trip_id text not null references public.trips(id) on delete cascade,
  type text,
  airline text,
  flight_number text,
  departure_airport text,
  arrival_airport text,
  departure_time text,
  arrival_time text,
  terminal text,
  gate text,
  confirmation text,
  cost numeric,
  currency text,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.reservations (
  id text primary key default gen_random_uuid()::text,
  created_by_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  trip_id text not null references public.trips(id) on delete cascade,
  type text,
  name text not null,
  date date,
  time text,
  location text,
  party_size numeric,
  confirmation text,
  cost numeric,
  currency text,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.expenses (
  id text primary key default gen_random_uuid()::text,
  created_by_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  trip_id text not null references public.trips(id) on delete cascade,
  category text not null,
  amount numeric not null,
  currency text,
  description text,
  date date,
  paid_by text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.collections (
  id text primary key default gen_random_uuid()::text,
  created_by_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  name text not null,
  description text,
  cover_image text,
  type text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.collection_items (
  id text primary key default gen_random_uuid()::text,
  created_by_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  collection_id text not null references public.collections(id) on delete cascade,
  place_id text,
  place_name text not null,
  place_image text,
  place_destination text,
  place_category text,
  place_address text,
  place_lat double precision,
  place_lng double precision,
  external_place boolean default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.saved_places (
  id text primary key default gen_random_uuid()::text,
  created_by_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  place_id text not null,
  place_name text,
  place_image text,
  place_destination text,
  place_category text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- preferences is created by the onboarding migration; these columns keep this
-- migration compatible with projects where onboarding was set up first.
alter table public.preferences add column if not exists photo text;
alter table public.preferences add column if not exists notify_trip_reminders boolean;
alter table public.preferences add column if not exists notify_recommendations boolean;
alter table public.preferences add column if not exists notify_reservations boolean;
alter table public.preferences add column if not exists notify_offers boolean;
alter table public.preferences add column if not exists created_at timestamptz not null default now();
alter table public.preferences add column if not exists updated_at timestamptz not null default now();

create index if not exists trips_created_by_id_idx on public.trips(created_by_id);
create index if not exists trip_days_trip_id_idx on public.trip_days(trip_id);
create index if not exists activities_trip_id_idx on public.activities(trip_id);
create index if not exists activities_trip_day_id_idx on public.activities(trip_day_id);
create index if not exists accommodations_trip_id_idx on public.accommodations(trip_id);
create index if not exists flights_trip_id_idx on public.flights(trip_id);
create index if not exists reservations_trip_id_idx on public.reservations(trip_id);
create index if not exists expenses_trip_id_idx on public.expenses(trip_id);
create index if not exists collection_items_collection_id_idx on public.collection_items(collection_id);
create index if not exists places_destination_idx on public.places(destination);
create index if not exists preferences_created_by_id_idx on public.preferences(created_by_id);

alter table public.profiles enable row level security;
alter table public.places enable row level security;
alter table public.trips enable row level security;
alter table public.trip_days enable row level security;
alter table public.activities enable row level security;
alter table public.accommodations enable row level security;
alter table public.flights enable row level security;
alter table public.reservations enable row level security;
alter table public.expenses enable row level security;
alter table public.collections enable row level security;
alter table public.collection_items enable row level security;
alter table public.saved_places enable row level security;
alter table public.preferences enable row level security;

drop policy if exists "Users can read own profile" on public.profiles;
create policy "Users can read own profile" on public.profiles
  for select to authenticated using (id = (select auth.uid()));
drop policy if exists "Users can update own profile" on public.profiles;
create policy "Users can update own profile" on public.profiles
  for update to authenticated using (id = (select auth.uid())) with check (id = (select auth.uid()));

drop policy if exists "Public can read places" on public.places;
create policy "Public can read places" on public.places for select to anon, authenticated using (true);
drop policy if exists "Admins can manage places" on public.places;
create policy "Admins can manage places" on public.places for all to authenticated
  using (exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = 'admin'))
  with check (exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = 'admin'));

do $$
declare t text;
begin
  foreach t in array array['trips','trip_days','activities','accommodations','flights','reservations','expenses','collections','collection_items','saved_places','preferences']
  loop
    execute format('drop policy if exists %I on public.%I', 'Users read own ' || t, t);
    execute format('create policy %I on public.%I for select to authenticated using (created_by_id = (select auth.uid()))', 'Users read own ' || t, t);
    execute format('drop policy if exists %I on public.%I', 'Users insert own ' || t, t);
    execute format('create policy %I on public.%I for insert to authenticated with check (created_by_id = (select auth.uid()))', 'Users insert own ' || t, t);
    execute format('drop policy if exists %I on public.%I', 'Users update own ' || t, t);
    execute format('create policy %I on public.%I for update to authenticated using (created_by_id = (select auth.uid())) with check (created_by_id = (select auth.uid()))', 'Users update own ' || t, t);
    execute format('drop policy if exists %I on public.%I', 'Users delete own ' || t, t);
    execute format('create policy %I on public.%I for delete to authenticated using (created_by_id = (select auth.uid()))', 'Users delete own ' || t, t);
  end loop;
end $$;

grant usage on schema public to anon, authenticated;
grant select on public.places to anon, authenticated;
grant select, update on public.profiles to authenticated;
grant select, insert, update, delete on public.trips, public.trip_days, public.activities,
  public.accommodations, public.flights, public.reservations, public.expenses,
  public.collections, public.collection_items, public.saved_places, public.preferences
  to authenticated;

-- Public object URLs are used for profile photos; only signed-in users may upload
-- and each user is restricted to their own folder.
insert into storage.buckets (id, name, public)
values ('uploads', 'uploads', true)
on conflict (id) do update set public = true;

drop policy if exists "Users upload own Elsewhere files" on storage.objects;
create policy "Users upload own Elsewhere files"
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'uploads'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

drop policy if exists "Users update own Elsewhere files" on storage.objects;
create policy "Users update own Elsewhere files"
  on storage.objects for update to authenticated
  using (
    bucket_id = 'uploads'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  )
  with check (
    bucket_id = 'uploads'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );
