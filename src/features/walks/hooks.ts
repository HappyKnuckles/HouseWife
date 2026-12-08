import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';

import type { WalkMarker, WalkMarkerKind } from '../../lib/database.types';
import { shiftDays, todayIso } from '../../lib/format';
import { useHouseholdId } from '../auth/AuthProvider';
import * as api from './api';
import { routeDistance } from './geo';
import { getActiveWalk, getMarkers, getPoints, subscribe, type ActiveWalk } from './store';
import * as tracker from './tracker';

/** How far back the history and the stats reach. */
const HISTORY_DAYS = 60;

export function useWalks() {
  const householdId = useHouseholdId();
  return useQuery({
    queryKey: ['dog-walks', 'list', householdId],
    queryFn: () => {
      const since = new Date(`${shiftDays(todayIso(), -HISTORY_DAYS)}T00:00:00`).toISOString();
      return api.fetchWalks(householdId, since);
    },
  });
}

export function useWalk(walkId: string) {
  return useQuery({
    queryKey: ['dog-walks', 'detail', walkId],
    queryFn: () => api.fetchWalk(walkId),
  });
}

export interface LiveWalk {
  walk: ActiveWalk;
  distance: number;
  points: number;
  markers: WalkMarker[];
}

/**
 * The walk recording on this phone, read from the device — not from the
 * server, which only learns the route at the end. Refreshes on every write
 * (store.subscribe) and on a slow poll as well, because fixes delivered to
 * the background task while the screen was off arrive without anyone here
 * listening.
 */
export function useLiveWalk(): { live: LiveWalk | null; loaded: boolean } {
  const [state, setState] = useState<{ live: LiveWalk | null; loaded: boolean }>({ live: null, loaded: false });

  useEffect(() => {
    let cancelled = false;

    async function load() {
      const walk = await getActiveWalk();
      if (cancelled) return;
      if (!walk) {
        setState({ live: null, loaded: true });
        return;
      }
      const [points, markers] = await Promise.all([getPoints(), getMarkers()]);
      if (cancelled) return;
      setState({
        live: { walk, distance: routeDistance(points), points: points.length, markers },
        loaded: true,
      });
    }

    void load();
    const unsubscribe = subscribe(() => void load());
    const timer = setInterval(() => void load(), 5_000);
    return () => {
      cancelled = true;
      unsubscribe();
      clearInterval(timer);
    };
  }, []);

  return state;
}

/** A clock that ticks once a second while `active` — for the running walk's stopwatch. */
export function useNow(active: boolean): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!active) return;
    setNow(Date.now());
    const timer = setInterval(() => setNow(Date.now()), 1_000);
    return () => clearInterval(timer);
  }, [active]);
  return now;
}

const invalidate = (queryClient: ReturnType<typeof useQueryClient>) =>
  queryClient.invalidateQueries({ queryKey: ['dog-walks'] });

export function useStartWalk() {
  const householdId = useHouseholdId();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => tracker.startWalk(householdId),
    onSettled: () => invalidate(queryClient),
  });
}

export function useFinishWalk() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => tracker.finishWalk(),
    onSettled: () => invalidate(queryClient),
  });
}

export function useDiscardWalk() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => tracker.discardWalk(),
    onSettled: () => invalidate(queryClient),
  });
}

export function useAddWalkMarker() {
  return useMutation({ mutationFn: (kind: WalkMarkerKind) => tracker.addMarker(kind) });
}

export function useUpdateWalkNote() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, note }: { id: string; note: string | null }) => api.updateWalkNote(id, note),
    onSettled: () => invalidate(queryClient),
  });
}

export function useDeleteWalk() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api.deleteWalk(id),
    onSettled: () => invalidate(queryClient),
  });
}

/** Re-attaches the recorder after a relaunch; mounted once at the root. */
export function useResumeWalk(enabled: boolean) {
  useEffect(() => {
    if (enabled) void tracker.resumeWalk();
  }, [enabled]);
}
