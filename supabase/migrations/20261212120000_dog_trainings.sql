-- ============================================================================
-- 0035 · Hundetraining (dog training sessions)
-- ============================================================================
-- Who trained with the dog, when, for how long, which commands — and how well
-- each one went. Logged after the session rather than timed live like a walk:
-- training is ten minutes with treats in one hand, not a phone in the pocket.
--
-- The commands come from the household's glossary (dog_commands, 0026), so
-- both of you practise — and rate — the same words. `exercises` is a jsonb
-- array rather than a child table, for the same reason as a walk's markers:
-- it is only ever read and written whole, with its session.
--
--   exercises  [{"command_id": uuid | null, "command": "Sitz", "rating": "good" | "shaky" | "bad"}, …]
--
-- `command_id` points at dog_commands without a foreign key — a jsonb element
-- cannot carry one. The app shows the command's current name while it exists,
-- so renaming "Hier" to "Komm" renames it in every old session too. `command`
-- is the name at the time of the session, the fallback once the command is
-- deleted: an old session then still says what was practised.
-- ============================================================================

create table public.dog_trainings (
  id           uuid primary key default gen_random_uuid(),
  household_id uuid        not null references public.households (id) on delete cascade,
  trained_by   uuid        default auth.uid(),
  trained_at   timestamptz not null default now(),
  duration_min integer     check (duration_min is null or duration_min between 1 and 600),
  exercises    jsonb       not null default '[]'::jsonb,
  note         text        check (note is null or length(note) <= 1000),
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),

  -- Same shape as dog_walks.walked_by: the trainer belongs to this household,
  -- and a member who leaves keeps their sessions, just unattributed.
  constraint dog_trainings_trained_by_fkey foreign key (trained_by, household_id)
    references public.profiles (id, household_id) on delete set null (trained_by),
  constraint dog_trainings_exercises_is_array check (jsonb_typeof(exercises) = 'array'),
  constraint dog_trainings_exercises_size check (jsonb_array_length(exercises) <= 100),
  -- Every exercise names a command and carries one of the three ratings. The
  -- stats count on it: an unknown rating would be a session nobody can read.
  constraint dog_trainings_exercises_shape check (
    not jsonb_path_exists(
      exercises,
      '$[*] ? (!(exists(@.command ? (@.type() == "string")) && (@.rating == "good" || @.rating == "shaky" || @.rating == "bad")))'
    )
  )
);

-- History and "diese Woche" both read newest first.
create index dog_trainings_household_trained_idx on public.dog_trainings (household_id, trained_at desc);

create trigger dog_trainings_set_updated_at
  before update on public.dog_trainings
  for each row execute function public.set_updated_at();

select public.apply_household_rls('dog_trainings');

-- ----------------------------------------------------------------------------
-- Realtime — REPLICA IDENTITY FULL for the same reason as every other table:
-- without it a deleted session would stay on the other phone. See migration 0013.
-- ----------------------------------------------------------------------------
do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'dog_trainings'
  ) then
    alter publication supabase_realtime add table public.dog_trainings;
  end if;
end
$$;

alter table public.dog_trainings replica identity full;

comment on table public.dog_trainings is
  'One training session with the dog: who, when, how long, which commands from dog_commands and how well each went.';
