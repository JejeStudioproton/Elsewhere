-- Tighten parent ownership checks for trip-related rows.
-- The initial policies checked only created_by_id. A client could therefore
-- attach a row to another user's trip if it knew that trip's identifier.
-- These policies require ownership of the parent trip (and matching day).

begin;

-- trip_days must belong to a trip owned by the current user.
drop policy if exists "Users read own trip_days" on public.trip_days;
drop policy if exists "Users insert own trip_days" on public.trip_days;
drop policy if exists "Users update own trip_days" on public.trip_days;
drop policy if exists "Users delete own trip_days" on public.trip_days;

create policy "Users read own trip days" on public.trip_days
for select to authenticated
using (
  created_by_id = (select auth.uid())
  and exists (
    select 1 from public.trips t
    where t.id = trip_days.trip_id and t.created_by_id = (select auth.uid())
  )
);
create policy "Users insert own trip days" on public.trip_days
for insert to authenticated
with check (
  created_by_id = (select auth.uid())
  and exists (
    select 1 from public.trips t
    where t.id = trip_days.trip_id and t.created_by_id = (select auth.uid())
  )
);
create policy "Users update own trip days" on public.trip_days
for update to authenticated
using (
  created_by_id = (select auth.uid())
  and exists (
    select 1 from public.trips t
    where t.id = trip_days.trip_id and t.created_by_id = (select auth.uid())
  )
)
with check (
  created_by_id = (select auth.uid())
  and exists (
    select 1 from public.trips t
    where t.id = trip_days.trip_id and t.created_by_id = (select auth.uid())
  )
);
create policy "Users delete own trip days" on public.trip_days
for delete to authenticated
using (
  created_by_id = (select auth.uid())
  and exists (
    select 1 from public.trips t
    where t.id = trip_days.trip_id and t.created_by_id = (select auth.uid())
  )
);

-- Activities must belong to a trip and a day that both belong to the user.
drop policy if exists "Users read own activities" on public.activities;
drop policy if exists "Users insert own activities" on public.activities;
drop policy if exists "Users update own activities" on public.activities;
drop policy if exists "Users delete own activities" on public.activities;

create policy "Users read own activities" on public.activities
for select to authenticated
using (
  created_by_id = (select auth.uid())
  and exists (
    select 1 from public.trips t
    where t.id = activities.trip_id and t.created_by_id = (select auth.uid())
  )
  and exists (
    select 1 from public.trip_days d
    where d.id = activities.trip_day_id
      and d.trip_id = activities.trip_id
      and d.created_by_id = (select auth.uid())
  )
);
create policy "Users insert own activities" on public.activities
for insert to authenticated
with check (
  created_by_id = (select auth.uid())
  and exists (
    select 1 from public.trips t
    where t.id = activities.trip_id and t.created_by_id = (select auth.uid())
  )
  and exists (
    select 1 from public.trip_days d
    where d.id = activities.trip_day_id
      and d.trip_id = activities.trip_id
      and d.created_by_id = (select auth.uid())
  )
);
create policy "Users update own activities" on public.activities
for update to authenticated
using (
  created_by_id = (select auth.uid())
  and exists (
    select 1 from public.trips t
    where t.id = activities.trip_id and t.created_by_id = (select auth.uid())
  )
  and exists (
    select 1 from public.trip_days d
    where d.id = activities.trip_day_id
      and d.trip_id = activities.trip_id
      and d.created_by_id = (select auth.uid())
  )
)
with check (
  created_by_id = (select auth.uid())
  and exists (
    select 1 from public.trips t
    where t.id = activities.trip_id and t.created_by_id = (select auth.uid())
  )
  and exists (
    select 1 from public.trip_days d
    where d.id = activities.trip_day_id
      and d.trip_id = activities.trip_id
      and d.created_by_id = (select auth.uid())
  )
);
create policy "Users delete own activities" on public.activities
for delete to authenticated
using (
  created_by_id = (select auth.uid())
  and exists (
    select 1 from public.trips t
    where t.id = activities.trip_id and t.created_by_id = (select auth.uid())
  )
  and exists (
    select 1 from public.trip_days d
    where d.id = activities.trip_day_id
      and d.trip_id = activities.trip_id
      and d.created_by_id = (select auth.uid())
  )
);

-- Other trip-owned tables must reference a trip owned by the current user.
do $migration$
declare
  table_name text;
begin
  foreach table_name in array array['accommodations','flights','reservations','expenses']
  loop
    execute format('drop policy if exists %I on public.%I', 'Users read own ' || table_name, table_name);
    execute format('drop policy if exists %I on public.%I', 'Users insert own ' || table_name, table_name);
    execute format('drop policy if exists %I on public.%I', 'Users update own ' || table_name, table_name);
    execute format('drop policy if exists %I on public.%I', 'Users delete own ' || table_name, table_name);

    execute format(
      'create policy %I on public.%I for select to authenticated using (created_by_id = (select auth.uid()) and exists (select 1 from public.trips t where t.id = %I.trip_id and t.created_by_id = (select auth.uid())))',
      'Users read own ' || table_name, table_name, table_name
    );
    execute format(
      'create policy %I on public.%I for insert to authenticated with check (created_by_id = (select auth.uid()) and exists (select 1 from public.trips t where t.id = %I.trip_id and t.created_by_id = (select auth.uid())))',
      'Users insert own ' || table_name, table_name, table_name
    );
    execute format(
      'create policy %I on public.%I for update to authenticated using (created_by_id = (select auth.uid()) and exists (select 1 from public.trips t where t.id = %I.trip_id and t.created_by_id = (select auth.uid()))) with check (created_by_id = (select auth.uid()) and exists (select 1 from public.trips t where t.id = %I.trip_id and t.created_by_id = (select auth.uid())))',
      'Users update own ' || table_name, table_name, table_name, table_name
    );
    execute format(
      'create policy %I on public.%I for delete to authenticated using (created_by_id = (select auth.uid()) and exists (select 1 from public.trips t where t.id = %I.trip_id and t.created_by_id = (select auth.uid())) )',
      'Users delete own ' || table_name, table_name, table_name
    );
  end loop;
end
$migration$;

-- Collection items must belong to a collection owned by the current user.
drop policy if exists "Users read own collection_items" on public.collection_items;
drop policy if exists "Users insert own collection_items" on public.collection_items;
drop policy if exists "Users update own collection_items" on public.collection_items;
drop policy if exists "Users delete own collection_items" on public.collection_items;

create policy "Users read own collection items" on public.collection_items
for select to authenticated
using (
  created_by_id = (select auth.uid())
  and exists (
    select 1 from public.collections c
    where c.id = collection_items.collection_id
      and c.created_by_id = (select auth.uid())
  )
);
create policy "Users insert own collection items" on public.collection_items
for insert to authenticated
with check (
  created_by_id = (select auth.uid())
  and exists (
    select 1 from public.collections c
    where c.id = collection_items.collection_id
      and c.created_by_id = (select auth.uid())
  )
);
create policy "Users update own collection items" on public.collection_items
for update to authenticated
using (
  created_by_id = (select auth.uid())
  and exists (
    select 1 from public.collections c
    where c.id = collection_items.collection_id
      and c.created_by_id = (select auth.uid())
  )
)
with check (
  created_by_id = (select auth.uid())
  and exists (
    select 1 from public.collections c
    where c.id = collection_items.collection_id
      and c.created_by_id = (select auth.uid())
  )
);
create policy "Users delete own collection items" on public.collection_items
for delete to authenticated
using (
  created_by_id = (select auth.uid())
  and exists (
    select 1 from public.collections c
    where c.id = collection_items.collection_id
      and c.created_by_id = (select auth.uid())
  )
);

commit;
