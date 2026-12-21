import type { DogTrainingRow, TrainingExercise } from '../../lib/database.types';
import { supabase } from '../../lib/supabase';

export interface TrainingInput {
  trainedAt: string;
  durationMin: number | null;
  exercises: TrainingExercise[];
  note: string;
}

/** Sessions since `sinceIso`, newest first. */
export async function fetchTrainings(householdId: string, sinceIso: string): Promise<DogTrainingRow[]> {
  const { data, error } = await supabase
    .from('dog_trainings')
    .select('*')
    .eq('household_id', householdId)
    .gte('trained_at', sinceIso)
    .order('trained_at', { ascending: false });

  if (error) throw error;
  return data ?? [];
}

export async function fetchTraining(trainingId: string): Promise<DogTrainingRow | null> {
  const { data, error } = await supabase.from('dog_trainings').select('*').eq('id', trainingId).maybeSingle();
  if (error) throw error;
  return data;
}

const toColumns = (input: TrainingInput) => ({
  trained_at: input.trainedAt,
  duration_min: input.durationMin,
  exercises: input.exercises,
  note: input.note.trim() || null,
});

/** `trained_by` defaults to the signed-in user — see migration 0035. */
export async function addTraining(householdId: string, input: TrainingInput): Promise<DogTrainingRow> {
  const { data, error } = await supabase
    .from('dog_trainings')
    .insert({ household_id: householdId, ...toColumns(input) })
    .select()
    .single();

  if (error) throw error;
  return data;
}

export async function updateTraining(trainingId: string, input: TrainingInput): Promise<void> {
  const { error } = await supabase.from('dog_trainings').update(toColumns(input)).eq('id', trainingId);
  if (error) throw error;
}

export async function deleteTraining(trainingId: string): Promise<void> {
  const { error } = await supabase.from('dog_trainings').delete().eq('id', trainingId);
  if (error) throw error;
}
