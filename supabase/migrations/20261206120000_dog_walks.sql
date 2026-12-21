-- ============================================================================
-- 0034 · Spaziergänge (dog walks)
-- ============================================================================
-- Who went out with the dog, when, for how long, where — and, while the dog is
-- still being house-trained, where it did its business. One row per walk.
--
-- A walk is written twice:
--
--   * at the start, with `ended_at` null, so the other phone sees "Nico ist
--     gerade unterwegs" straight away;
--   * at the end, with the route, the distance and the markers.
--
-- The phone records the route locally while the walk runs (a background
-- location task on native, the browser's geolocation on web) and uploads it
-- once. Writing every GPS fix to the table would mean a realtime event — and
-- a refetch on the other phone — every few seconds for the whole walk.
--
-- The id is generated on the phone, so a walk started without signal still
-- has an identity: the final write is an upsert, and the start row simply
-- never existed if the first insert didn't get through.
--
-- `route` and `markers` are jsonb arrays rather than child tables. They are
-- only ever read and written whole, together with their walk, and never
-- queried into — a `walk_points` table would be thousands of rows a month that
-- nothing joins on.
--
--   route    [[lat, lng, seconds since start], …]   simplified on the phone
--   markers  [{"kind": "pee" | "poop", "lat": …, "lng": …, "at": iso}, …]
-- ============================================================================

create table public.dog_walks (
  id           uuid primary key default gen_random_uuid(),
  household_id uuid        not null references public.households (id) on delete cascade,
  walked_by    uuid        default auth.uid(),
  started_at   timestamptz not null default now(),
  -- null while the walk is running
  ended_at     timestamptz,
  distance_m   integer     check (distance_m is null or distance_m >= 0),
  route        jsonb       not null default '[]'::jsonb,
  markers      jsonb       not null default '[]'::jsonb,
  note         text        check (note is null or length(note) <= 1000),
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),

  -- Same shape as expenses.paid_by: the walker has to belong to this
  -- household, and a member who leaves keeps their walks, just unattributed.
  constraint dog_walks_walked_by_fkey foreign key (walked_by, household_id)
    references public.profiles (id, household_id) on delete set null (walked_by),
  constraint dog_walks_ends_after_start check (ended_at is null or ended_at >= started_at),
  constraint dog_walks_route_is_array check (jsonb_typeof(route) = 'array'),
  constraint dog_walks_markers_is_array check (jsonb_typeof(markers) = 'array'),
  -- A route simplified on the phone is a few hundred points; this only stops
  -- a runaway client from writing megabytes into one row.
  constraint dog_walks_route_size check (jsonb_array_length(route) <= 5000),
  constraint dog_walks_markers_size check (jsonb_array_length(markers) <= 200)
);

-- The history and the "how often per day" numbers both read newest first.
create index dog_walks_household_started_idx on public.dog_walks (household_id, started_at desc);

create trigger dog_walks_set_updated_at
  before update on public.dog_walks
  for each row execute function public.set_updated_at();

select public.apply_household_rls('dog_walks');

-- ----------------------------------------------------------------------------
-- Realtime — REPLICA IDENTITY FULL for the same reason as every other table:
-- without it a deleted walk would stay on the other phone. See migration 0013.
-- ----------------------------------------------------------------------------
do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'dog_walks'
  ) then
    alter publication supabase_realtime add table public.dog_walks;
  end if;
end
$$;

alter table public.dog_walks replica identity full;

comment on table public.dog_walks is
  'One walk with the dog: who, when, how long, the route and where the dog did its business. Running while ended_at is null.';
