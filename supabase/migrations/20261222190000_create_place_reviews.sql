create table if not exists public.place_reviews (
  id uuid primary key default gen_random_uuid(),
  place_id text not null,
  place_name text not null,
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  reviewer_name text not null default 'Viajero',
  rating integer not null check (rating between 1 and 5),
  title text not null default '' check (char_length(title) <= 100),
  body text not null check (char_length(trim(body)) between 10 and 1500),
  visit_date date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint place_reviews_one_per_user unique (place_id, user_id)
);

create index if not exists place_reviews_place_created_idx
  on public.place_reviews (place_id, created_at desc);
create index if not exists place_reviews_place_rating_idx
  on public.place_reviews (place_id, rating);

alter table public.place_reviews enable row level security;

drop policy if exists "Authenticated users can read place reviews" on public.place_reviews;
create policy "Authenticated users can read place reviews"
  on public.place_reviews for select to authenticated using (true);

drop policy if exists "Users can create their own place reviews" on public.place_reviews;
create policy "Users can create their own place reviews"
  on public.place_reviews for insert to authenticated with check (auth.uid() = user_id);

drop policy if exists "Users can update their own place reviews" on public.place_reviews;
create policy "Users can update their own place reviews"
  on public.place_reviews for update to authenticated
  using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists "Users can delete their own place reviews" on public.place_reviews;
create policy "Users can delete their own place reviews"
  on public.place_reviews for delete to authenticated using (auth.uid() = user_id);

grant select, insert, update, delete on public.place_reviews to authenticated;
