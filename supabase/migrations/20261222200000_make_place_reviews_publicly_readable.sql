drop policy if exists "Authenticated users can read place reviews" on public.place_reviews;
drop policy if exists "Anyone can read place reviews" on public.place_reviews;
create policy "Anyone can read place reviews"
  on public.place_reviews for select
  to anon, authenticated
  using (true);
grant select on public.place_reviews to anon, authenticated;
