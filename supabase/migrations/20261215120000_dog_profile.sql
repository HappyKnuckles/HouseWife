-- ============================================================================
-- 0036 · Hundeprofil (dog profile) and Gewicht (weight over time)
-- ============================================================================
-- One dog per household — the same assumption as walks (0034) and trainings
-- (0035), which are household-scoped rather than per dog. `dogs` holds what is
-- true about him right now: name, breed, birthday, height, food and how much of
-- it. Weight is the one thing that is tracked over time, so it gets its own
-- table: one row per day it was measured, which is what draws the chart.
--
-- Age is not stored: it is worked out from `born_on`, so it can't go stale.
-- Grams per meal aren't either: food_grams_per_day / meals_per_day.
-- ============================================================================

create table public.dogs (
  id                 uuid primary key default gen_random_uuid(),
  -- unique: one profile per household. A second insert is a bug, not a second dog.
  household_id       uuid        not null unique references public.households (id) on delete cascade,
  name               text        not null check (length(btrim(name)) between 1 and 60),
  breed              text        check (breed is null or length(breed) <= 60),
  born_on            date        check (born_on is null or born_on >= date '1990-01-01'),
  height_cm          numeric(4,1) check (height_cm is null or height_cm between 5 and 120),
  food               text        check (food is null or length(food) <= 100),
  food_grams_per_day integer     check (food_grams_per_day is null or food_grams_per_day between 1 and 5000),
  meals_per_day      smallint    check (meals_per_day is null or meals_per_day between 1 and 10),
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now()
);

create trigger dogs_set_updated_at
  before update on public.dogs
  for each row execute function public.set_updated_at();

select public.apply_household_rls('dogs');

create table public.dog_weights (
  id           uuid primary key default gen_random_uuid(),
  household_id uuid         not null references public.households (id) on delete cascade,
  weighed_on   date         not null default current_date,
  weight_kg    numeric(5,2) not null check (weight_kg > 0 and weight_kg <= 150),
  weighed_by   uuid         default auth.uid(),
  created_at   timestamptz  not null default now(),
  updated_at   timestamptz  not null default now(),

  -- Same shape as dog_walks.walked_by: a member of this household, and a member
  -- who leaves keeps their entries, just unattributed.
  constraint dog_weights_weighed_by_fkey foreign key (weighed_by, household_id)
    references public.profiles (id, household_id) on delete set null (weighed_by),
  -- One weight per day. Weighing twice on a day means the first was wrong; the
  -- app upserts on this, so the chart never gets two points on one date.
  constraint dog_weights_one_per_day unique (household_id, weighed_on)
);

create trigger dog_weights_set_updated_at
  before update on public.dog_weights
  for each row execute function public.set_updated_at();

select public.apply_household_rls('dog_weights');

-- ----------------------------------------------------------------------------
-- Realtime — REPLICA IDENTITY FULL for the same reason as every other table:
-- without it a deleted weight would stay on the other phone. See migration 0013.
-- ----------------------------------------------------------------------------
do $$
declare
  t text;
begin
  foreach t in array array['dogs', 'dog_weights'] loop
    if not exists (
      select 1 from pg_publication_tables
      where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t
    ) then
      execute format('alter publication supabase_realtime add table public.%I', t);
    end if;
  end loop;
end
$$;

alter table public.dogs replica identity full;
alter table public.dog_weights replica identity full;

comment on table public.dogs is
  'The household''s dog: name, breed, birthday, height and food. One per household.';
comment on table public.dog_weights is
  'The dog''s weight, one row per day it was measured — the weight chart.';
