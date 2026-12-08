import type { LocationObject } from 'expo-location';
import * as TaskManager from 'expo-task-manager';

import { recordFixes } from './store';

/**
 * The background location task. Imported for its side effect at the top of
 * the root layout: TaskManager needs the task defined in the global scope,
 * because when the OS wakes the app in the background to hand over fixes, no
 * screen is mounted and nothing else runs (see the TaskManager docs).
 *
 * web gets task.web.ts instead — there is no background there.
 */
export const WALK_LOCATION_TASK = 'dog-walk-location';

async function deliver({ data, error }: TaskManager.TaskManagerTaskBody<{ locations: LocationObject[] }>) {
  // A failed delivery is not worth crashing the background JS for; the next
  // one carries fresh fixes anyway.
  if (error || !data?.locations) return;

  await recordFixes(
    data.locations.map((location) => ({
      latitude: location.coords.latitude,
      longitude: location.coords.longitude,
      accuracy: location.coords.accuracy,
      timestamp: location.timestamp,
    })),
  );
}

// Guarded: where TaskManager has no native side (Expo Go on Android) the app
// still has to start — walks then simply record in the foreground.
try {
  TaskManager.defineTask(WALK_LOCATION_TASK, deliver);
} catch {
  // see above
}
