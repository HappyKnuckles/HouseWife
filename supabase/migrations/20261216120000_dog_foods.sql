-- ============================================================================
-- 0037 · Mehrere Futter (several foods, each with its own portions)
-- ============================================================================
-- 0036 gave the dog one food: a name, grams per day and meals per day. Real
-- feeding is rarely one bag — Trockenfutter morning and evening, Nassfutter at
-- noon, a Kauartikel once a day. So the profile now carries a list, and each
-- food says how often it is given and how much each time:
--
--   foods  [{"name": "Wolfsblut Puppy", "meals_per_day": 2, "grams_per_meal": 120}, …]
--
-- `grams_per_meal` may be null — "1 Kauknochen am Tag" has no gram amount.
-- A jsonb array rather than a child table, like a training's exercises (0035):
-- it is only ever read and written whole, together with the profile, so one
-- upsert saves it atomically and Realtime sends it in one row change.
--
-- Grams per day are not stored: meals_per_day × grams_per_meal, per food.
-- ============================================================================

alter table public.dogs
  add column foods jsonb not null default '[]'::jsonb,
  add constraint dogs_foods_is_array check (jsonb_typeof(foods) = 'array'),
  add constraint dogs_foods_size check (jsonb_array_length(foods) <= 20),
  -- Every food has a non-blank name of at most 100 characters, is given 1–10
  -- times a day, and weighs 1–5000 g per portion or says nothing (null).
  add constraint dogs_foods_shape check (
    not jsonb_path_exists(
      foods,
      '$[*] ? (!(
          exists(@.name ? (@.type() == "string" && @ like_regex "\\S" && !(@ like_regex "^.{101}" flag "s")))
          && exists(@.meals_per_day ? (@.type() == "number" && @ >= 1 && @ <= 10 && @.floor() == @))
          && (@.grams_per_meal == null
              || exists(@.grams_per_meal ? (@.type() == "number" && @ >= 1 && @ <= 5000 && @.floor() == @)))
        ))'
    )
  );

-- Carry the one food 0036 stored over into the list, split into portions.
update public.dogs
set foods = jsonb_build_array(jsonb_build_object(
  'name',           coalesce(nullif(btrim(food), ''), 'Futter'),
  'meals_per_day',  coalesce(meals_per_day, 1),
  'grams_per_meal', case
                      when food_grams_per_day is null then null
                      else greatest(1, round(food_grams_per_day::numeric / coalesce(meals_per_day, 1)))::int
                    end
))
where nullif(btrim(food), '') is not null or food_grams_per_day is not null;

alter table public.dogs
  drop column food,
  drop column food_grams_per_day,
  drop column meals_per_day;

comment on column public.dogs.foods is
  'What he eats: [{name, meals_per_day, grams_per_meal | null}], each food with its own portions.';
