import type { DogWalkRow, WalkMarker, WalkPoint } from '../../lib/database.types';
import { supabase } from '../../lib/supabase';

/** A walk without its route — what the history and the stats need. */
export type WalkSummary = Omit<DogWalkRow, 'route'>;

// The route is the one heavy column; the list never draws it.
const SUMMARY_COLUMNS =
  'id, household_id, walked_by, started_at, ended_at, distance_m, markers, note, created_at, updated_at';

/** Walks started since `sinceIso`, newest first — running ones included. */
export async function fetchWalks(householdId: string, sinceIso: string): Promise<WalkSummary[]> {
  const { data, error } = await supabase
    .from('dog_walks')
    .select(SUMMARY_COLUMNS)
    .eq('household_id', householdId)
    .gte('started_at', sinceIso)
    .order('started_at', { ascending: false });

  if (error) throw error;
  return (data ?? []) as WalkSummary[];
}

export async function fetchWalk(walkId: string): Promise<DogWalkRow | null> {
  const { data, error } = await supabase.from('dog_walks').select('*').eq('id', walkId).maybeSingle();
  if (error) throw error;
  return data;
}

/** The start row, so the other phone sees the walk running. `walked_by` defaults to the signed-in user. */
export async function insertWalkStart(input: { id: string; householdId: string; startedAt: string }) {
  const { error } = await supabase
    .from('dog_walks')
    .insert({ id: input.id, household_id: input.householdId, started_at: input.startedAt });
  if (error) throw error;
}

/**
 * The finished walk. An upsert, so it doesn't matter whether the start row
 * ever reached the server — see migration 0034.
 */
export async function saveFinishedWalk(input: {
  id: string;
  householdId: string;
  startedAt: string;
  endedAt: string;
  distanceM: number;
  route: WalkPoint[];
  markers: WalkMarker[];
}) {
  const { error } = await supabase.from('dog_walks').upsert(
    {
      id: input.id,
      household_id: input.householdId,
      started_at: input.startedAt,
      ended_at: input.endedAt,
      distance_m: input.distanceM,
      route: input.route,
      markers: input.markers,
    },
    { onConflict: 'id' },
  );
  if (error) throw error;
}

export async function updateWalkNote(walkId: string, note: string | null) {
  const { error } = await supabase
    .from('dog_walks')
    .update({ note: note?.trim() || null })
    .eq('id', walkId);
  if (error) throw error;
}

export async function deleteWalk(walkId: string) {
  const { error } = await supabase.from('dog_walks').delete().eq('id', walkId);
  if (error) throw error;
}
