import type { DogRow, DogWeightRow } from '../../lib/database.types';
import { supabase } from '../../lib/supabase';

export interface DogInput {
  name: string;
  breed: string | null;
  bornOn: string | null;
  heightCm: number | null;
  food: string | null;
  foodGramsPerDay: number | null;
  mealsPerDay: number | null;
}

/** The household's dog, or null before anyone set up the profile. */
export async function fetchDog(householdId: string): Promise<DogRow | null> {
  const { data, error } = await supabase.from('dogs').select('*').eq('household_id', householdId).maybeSingle();
  if (error) throw error;
  // numeric comes back as a string from some PostgREST setups; the app wants a number.
  return data && { ...data, height_cm: data.height_cm == null ? null : Number(data.height_cm) };
}

/** Creates the profile the first time, updates it after — one dog per household (migration 0036). */
export async function saveDog(householdId: string, input: DogInput): Promise<void> {
  const { error } = await supabase.from('dogs').upsert(
    {
      household_id: householdId,
      name: input.name.trim(),
      breed: input.breed?.trim() || null,
      born_on: input.bornOn,
      height_cm: input.heightCm,
      food: input.food?.trim() || null,
      food_grams_per_day: input.foodGramsPerDay,
      meals_per_day: input.mealsPerDay,
    },
    { onConflict: 'household_id' },
  );
  if (error) throw error;
}

/** Every weighing, oldest first — the order the chart draws them in. */
export async function fetchWeights(householdId: string): Promise<DogWeightRow[]> {
  const { data, error } = await supabase
    .from('dog_weights')
    .select('*')
    .eq('household_id', householdId)
    .order('weighed_on', { ascending: true });
  if (error) throw error;
  return (data ?? []).map((w) => ({ ...w, weight_kg: Number(w.weight_kg) }));
}

/**
 * One weight per day: saving a day that already has one replaces it. Moving an
 * entry to another day deletes the old row first, so the old day doesn't keep it.
 */
export async function saveWeight(
  householdId: string,
  input: { weighedOn: string; weightKg: number },
  replacing?: DogWeightRow,
): Promise<void> {
  if (replacing && replacing.weighed_on !== input.weighedOn) await deleteWeight(replacing.id);
  const { error } = await supabase
    .from('dog_weights')
    .upsert(
      { household_id: householdId, weighed_on: input.weighedOn, weight_kg: input.weightKg },
      { onConflict: 'household_id,weighed_on' },
    );
  if (error) throw error;
}

export async function deleteWeight(id: string): Promise<void> {
  const { error } = await supabase.from('dog_weights').delete().eq('id', id);
  if (error) throw error;
}
