import AsyncStorage from '@react-native-async-storage/async-storage';

import type { WalkMarker, WalkPoint } from '../../lib/database.types';
import { appendFixes, type Fix } from './geo';

/**
 * The walk being recorded on *this* phone, kept on the device until it ends.
 *
 * AsyncStorage rather than memory because the background location task can
 * run with the app's UI long gone — after the OS has killed the screen, or on
 * a relaunch into the background — and the route has to survive that. The
 * live card reads the same keys, so there is one source of truth for both.
 */
export interface ActiveWalk {
  id: string;
  householdId: string;
  startedAt: string;
  /**
   * 'background': the OS delivers fixes to the location task, screen off or
   * not. 'foreground': the app watches the position itself, so only while it
   * is open — the web, or a phone where "Immer" was not granted.
   */
  mode: 'background' | 'foreground';
}

const KEY_ACTIVE = 'walk:active';
const KEY_POINTS = 'walk:points';
const KEY_MARKERS = 'walk:markers';

/**
 * Writes run one after another. The background task and a tap on "Pipi" can
 * land in the same moment, and two read-modify-writes of the same key would
 * lose one of them.
 */
let queue: Promise<unknown> = Promise.resolve();
function serial<T>(work: () => Promise<T>): Promise<T> {
  const next = queue.then(work, work);
  queue = next.catch(() => undefined);
  return next;
}

const listeners = new Set<() => void>();
/** Called after every change, so an open live card updates without waiting for its next poll. */
export function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}
const notify = () => listeners.forEach((listener) => listener());

async function readJson<T>(key: string, fallback: T): Promise<T> {
  try {
    const raw = await AsyncStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

export const getActiveWalk = () => readJson<ActiveWalk | null>(KEY_ACTIVE, null);
export const getPoints = () => readJson<WalkPoint[]>(KEY_POINTS, []);
export const getMarkers = () => readJson<WalkMarker[]>(KEY_MARKERS, []);

export function beginActiveWalk(walk: ActiveWalk) {
  return serial(async () => {
    await AsyncStorage.multiSet([
      [KEY_ACTIVE, JSON.stringify(walk)],
      [KEY_POINTS, '[]'],
      [KEY_MARKERS, '[]'],
    ]);
    notify();
  });
}

export function setMode(mode: ActiveWalk['mode']) {
  return serial(async () => {
    const walk = await getActiveWalk();
    if (!walk) return;
    await AsyncStorage.setItem(KEY_ACTIVE, JSON.stringify({ ...walk, mode }));
    notify();
  });
}

/** Fixes from the location task or the foreground watcher. Ignored when no walk is running. */
export function recordFixes(fixes: Fix[]) {
  return serial(async () => {
    const walk = await getActiveWalk();
    if (!walk || fixes.length === 0) return;
    const points = await getPoints();
    const next = appendFixes(points, fixes, new Date(walk.startedAt).getTime());
    if (next.length === points.length) return;
    await AsyncStorage.setItem(KEY_POINTS, JSON.stringify(next));
    notify();
  });
}

export function recordMarker(marker: WalkMarker) {
  return serial(async () => {
    if (!(await getActiveWalk())) return;
    const markers = await getMarkers();
    await AsyncStorage.setItem(KEY_MARKERS, JSON.stringify([...markers, marker]));
    notify();
  });
}

export function clearActiveWalk() {
  return serial(async () => {
    await AsyncStorage.multiRemove([KEY_ACTIVE, KEY_POINTS, KEY_MARKERS]);
    notify();
  });
}
