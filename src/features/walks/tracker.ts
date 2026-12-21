import * as Crypto from 'expo-crypto';
import * as Location from 'expo-location';
import { Platform } from 'react-native';

import type { WalkMarkerKind } from '../../lib/database.types';
import * as api from './api';
import type { Fix } from './geo';
import { routeDistance, simplifyRoute } from './geo';
import {
  beginActiveWalk,
  clearActiveWalk,
  getActiveWalk,
  getMarkers,
  getPoints,
  recordFixes,
  recordMarker,
  setMode,
  type ActiveWalk,
} from './store';
import { WALK_ACTIONS, WALK_LOCATION_TASK } from './constants';
import { hideLiveStatus, showLiveStatus } from './liveStatus';

/**
 * Starting, recording and finishing a walk on this phone.
 *
 * Two ways to get positions, picked once per walk:
 *
 *   * background — the OS delivers fixes to the location task (task.ts) with
 *     the screen off and the app in the background. Native only, and only
 *     with location access "Immer"; Android shows a notification for as long
 *     as it runs, which is the price of not being killed.
 *   * foreground — the app watches the position itself while it is open. The
 *     web always works this way; a phone falls back to it when "Immer" was
 *     declined, and says so on the live card.
 */

const isWeb = Platform.OS === 'web';

let watcher: Location.LocationSubscription | null = null;

const toFix = (location: Location.LocationObject): Fix => ({
  latitude: location.coords.latitude,
  longitude: location.coords.longitude,
  accuracy: location.coords.accuracy,
  timestamp: location.timestamp,
});

async function startForegroundWatch() {
  if (watcher) return;
  watcher = await Location.watchPositionAsync(
    { accuracy: Location.Accuracy.High, distanceInterval: 5, timeInterval: 5_000 },
    (location) => void recordFixes([toFix(location)]).then(() => refreshLiveStatus()),
  );
}

function stopForegroundWatch() {
  watcher?.remove();
  watcher = null;
}

async function startBackgroundUpdates() {
  await Location.startLocationUpdatesAsync(WALK_LOCATION_TASK, {
    accuracy: Location.Accuracy.High,
    distanceInterval: 5,
    timeInterval: 5_000,
    activityType: Location.ActivityType.Fitness,
    // iOS would otherwise pause the updates when the dog sniffs one tree for
    // a minute, and not always resume them.
    pausesUpdatesAutomatically: false,
    showsBackgroundLocationIndicator: true,
    foregroundService: {
      notificationTitle: 'Spaziergang läuft',
      notificationBody: 'Die Route wird aufgezeichnet, bis du ihn beendest.',
      killServiceOnDestroy: false,
    },
  });
}

async function stopBackgroundUpdates() {
  if (isWeb) return;
  try {
    if (await Location.hasStartedLocationUpdatesAsync(WALK_LOCATION_TASK)) {
      await Location.stopLocationUpdatesAsync(WALK_LOCATION_TASK);
    }
  } catch {
    // Not registered — nothing to stop.
  }
}

export class LocationDeniedError extends Error {
  constructor() {
    super('Ohne Standortfreigabe kann die Route nicht aufgezeichnet werden. Du kannst sie in den Einstellungen des Telefons erlauben.');
  }
}

export interface StartResult {
  walk: ActiveWalk;
  /** false when the start row couldn't be written — the walk still records and is saved at the end */
  synced: boolean;
}

export async function startWalk(householdId: string): Promise<StartResult> {
  const existing = await getActiveWalk();
  if (existing) return { walk: existing, synced: true };

  const foreground = await Location.requestForegroundPermissionsAsync();
  if (!foreground.granted) throw new LocationDeniedError();

  let mode: ActiveWalk['mode'] = 'foreground';
  if (!isWeb) {
    // On Android 11+ this opens the system settings page for "Immer zulassen";
    // declining there is fine, the walk just records in the foreground.
    const background = await Location.requestBackgroundPermissionsAsync().catch(() => null);
    if (background?.granted) mode = 'background';
  }

  const walk: ActiveWalk = {
    id: Crypto.randomUUID(),
    householdId,
    startedAt: new Date().toISOString(),
    mode,
  };
  await beginActiveWalk(walk);

  if (mode === 'background') {
    try {
      await startBackgroundUpdates();
    } catch {
      await setMode('foreground');
      await startForegroundWatch();
    }
  } else {
    await startForegroundWatch();
  }

  await refreshLiveStatus({ first: true });

  let synced = true;
  try {
    await api.insertWalkStart({ id: walk.id, householdId, startedAt: walk.startedAt });
  } catch {
    synced = false;
  }
  return { walk: (await getActiveWalk()) ?? walk, synced };
}

/**
 * Picks a walk back up after the app was closed and reopened. The background
 * registration survives on its own (TaskManager keeps it), a foreground
 * watcher does not — and a phone that rebooted mid-walk lost both.
 */
export async function resumeWalk(): Promise<void> {
  const walk = await getActiveWalk();
  if (!walk) return;
  void refreshLiveStatus({ force: true });

  if (walk.mode === 'background' && !isWeb) {
    const running = await Location.hasStartedLocationUpdatesAsync(WALK_LOCATION_TASK).catch(() => false);
    if (running) return;
    try {
      await startBackgroundUpdates();
      return;
    } catch {
      await setMode('foreground');
    }
  }
  const permission = await Location.getForegroundPermissionsAsync();
  if (permission.granted) await startForegroundWatch();
}

/**
 * Drops a pee or poop pin where the phone is now. Falls back to the last
 * point of the route when no fresh fix comes within a few seconds — better a
 * pin a few metres off than a tap that does nothing.
 */
export async function addMarker(kind: WalkMarkerKind): Promise<void> {
  let position: { lat: number; lng: number } | null = null;
  try {
    const location = await Promise.race([
      Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High }),
      new Promise<null>((resolve) => setTimeout(() => resolve(null), 6_000)),
    ]);
    if (location) position = { lat: location.coords.latitude, lng: location.coords.longitude };
  } catch {
    // fall through to the route
  }
  if (!position) {
    const points = await getPoints();
    const last = points[points.length - 1];
    if (last) position = { lat: last[0], lng: last[1] };
  }
  if (!position) throw new Error('Noch kein Standort — warte einen Moment, bis die Route anfängt.');

  await recordMarker({ kind, ...position, at: new Date().toISOString() });
  await refreshLiveStatus({ force: true });
}

/** Ends the walk and uploads it. The local copy is only cleared once the server has it. */
export async function finishWalk(): Promise<string | null> {
  const walk = await getActiveWalk();
  if (!walk) return null;

  stopForegroundWatch();
  await stopBackgroundUpdates();

  const points = await getPoints();
  const markers = await getMarkers();

  try {
    await api.saveFinishedWalk({
      id: walk.id,
      householdId: walk.householdId,
      startedAt: walk.startedAt,
      endedAt: new Date().toISOString(),
      distanceM: routeDistance(points),
      route: simplifyRoute(points),
      markers,
    });
  } catch (error) {
    // Keep recording: nothing is lost, and "Beenden" can simply be tapped again.
    await resumeWalk();
    throw error;
  }

  await clearActiveWalk();
  await hideLiveStatus();
  return walk.id;
}

/** Throws the walk away, here and on the server. */
export async function discardWalk(): Promise<void> {
  const walk = await getActiveWalk();
  stopForegroundWatch();
  await stopBackgroundUpdates();
  if (walk) await api.deleteWalk(walk.id).catch(() => undefined);
  await clearActiveWalk();
  await hideLiveStatus();
}

let lastLiveUpdate = 0;

/**
 * Puts the current numbers on the lock screen / watch (liveStatus.*). At most
 * once a minute from the stream of positions — the stopwatch on iOS ticks by
 * itself, and a minute is plenty for the distance — but at once for a start,
 * a pin or a relaunch.
 */
export async function refreshLiveStatus(options: { first?: boolean; force?: boolean } = {}): Promise<void> {
  const walk = await getActiveWalk();
  if (!walk) return;
  const now = Date.now();
  if (!options.first && !options.force && now - lastLiveUpdate < 60_000) return;
  lastLiveUpdate = now;

  const [points, markers] = await Promise.all([getPoints(), getMarkers()]);
  const pees = markers.filter((m) => m.kind === 'pee').length;
  try {
    await showLiveStatus(
      { startedAt: walk.startedAt, distance: routeDistance(points), pees, poops: markers.length - pees },
      !!options.first,
    );
  } catch {
    // The walk records whether or not the lock screen shows it.
  }
}

let lastAction = { id: '', at: 0 };

/**
 * A button on the walk notification — on the phone or, mirrored, on the
 * watch. Reaches here from the background task (app in the background) or
 * the response listener (app open); a second delivery of the same tap within
 * a moment is ignored, so one tap is never two pins.
 */
export async function handleWalkAction(actionIdentifier: string): Promise<void> {
  const now = Date.now();
  if (lastAction.id === actionIdentifier && now - lastAction.at < 1_500) return;
  lastAction = { id: actionIdentifier, at: now };

  if (actionIdentifier === WALK_ACTIONS.pee) await addMarker('pee');
  else if (actionIdentifier === WALK_ACTIONS.poop) await addMarker('poop');
  else if (actionIdentifier === WALK_ACTIONS.finish) await finishWalk();
}
