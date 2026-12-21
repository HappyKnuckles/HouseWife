import type { LocationObject } from 'expo-location';
import * as Notifications from 'expo-notifications';
import * as TaskManager from 'expo-task-manager';
import { Platform } from 'react-native';

import { WALK_LOCATION_TASK, WALK_NOTIFICATION_TASK } from './constants';
import { recordFixes } from './store';
import { listenForLiveActivityActions } from './liveActions';
import { handleWalkAction, refreshLiveStatus } from './tracker';

/**
 * The walk's background tasks. Imported for its side effect at the top of the
 * root layout: TaskManager needs tasks defined in the global scope, because
 * when the OS wakes the app in the background — to hand over positions, or
 * because Pipi was tapped on the watch — no screen is mounted and nothing else
 * runs (see the TaskManager docs).
 *
 * web gets task.web.ts instead — there is no background there.
 */
export { WALK_LOCATION_TASK };

async function deliverPositions({ data, error }: TaskManager.TaskManagerTaskBody<{ locations: LocationObject[] }>) {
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
  await refreshLiveStatus();
}

/**
 * A button on the walk notification, tapped while the app is in the
 * background or closed — on the phone, or mirrored on a Galaxy Watch. Android
 * only: on iOS the buttons are on the Live Activity (see below).
 */
async function deliverNotificationAction({ data }: TaskManager.TaskManagerTaskBody<Notifications.NotificationTaskPayload>) {
  if (!data || !('actionIdentifier' in data)) return;
  try {
    await handleWalkAction(data.actionIdentifier);
  } catch {
    // e.g. "Beenden" without signal: the walk keeps recording, and the
    // notification still offers the button for another try.
  }
}

// The same buttons on iOS, on the Live Activity. Registered here for the same
// reason as the tasks: a tap can arrive with no screen mounted.
listenForLiveActivityActions((actionIdentifier) => {
  void handleWalkAction(actionIdentifier).catch(() => undefined);
});

// Guarded: where TaskManager has no native side (Expo Go on Android) the app
// still has to start — walks then simply record in the foreground.
try {
  TaskManager.defineTask(WALK_LOCATION_TASK, deliverPositions);
  TaskManager.defineTask(WALK_NOTIFICATION_TASK, deliverNotificationAction);
  if (Platform.OS === 'android') void Notifications.registerTaskAsync(WALK_NOTIFICATION_TASK).catch(() => undefined);
} catch {
  // see above
}
