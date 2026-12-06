import * as Notifications from 'expo-notifications';

// Sets the foreground notification handler; without it Android would swallow
// this notification while the app is open (see lib/notifications.ts).
import '../../lib/notifications';

import { formatDistance, formatDuration, walkSeconds } from './format';
import type { LiveStatus } from './liveStatus';

export type { LiveStatus } from './liveStatus';
export { WALK_ACTIONS } from './liveStatus';

/**
 * The running walk as a notification — and so, mirrored, on a Galaxy Watch.
 *
 * Deliberately *not* ongoing (sticky): Wear OS does not bridge ongoing
 * notifications to the watch, and the watch is the point. It can be swiped
 * away; the next update (or the next pin) puts it back.
 *
 * Silent: its own low-importance channel without sound or vibration, so an
 * update every minute doesn't buzz the phone or the watch.
 */
const CHANNEL = 'spaziergang';
const CATEGORY = 'walk';
const IDENTIFIER = 'walk_live';

let prepared: Promise<boolean> | null = null;

function prepare(askPermission: boolean): Promise<boolean> {
  if (prepared) return prepared;
  prepared = (async () => {
    let { granted } = await Notifications.getPermissionsAsync();
    if (!granted && askPermission) granted = (await Notifications.requestPermissionsAsync()).granted;
    if (!granted) {
      prepared = null; // ask again next walk
      return false;
    }
    await Notifications.setNotificationChannelAsync(CHANNEL, {
      name: 'Spaziergang',
      description: 'Der laufende Spaziergang mit Pipi-, Kacka- und Beenden-Knopf, auch auf der Uhr.',
      importance: Notifications.AndroidImportance.LOW,
      sound: null,
      vibrationPattern: null,
      enableVibrate: false,
      showBadge: false,
    });
    // opensAppToForeground false: the tap is handled in the background
    // (walks/task.ts) — tapping Pipi on the watch should not light up the phone.
    await Notifications.setNotificationCategoryAsync(CATEGORY, [
      { identifier: 'walk_pee', buttonTitle: 'Pipi', options: { opensAppToForeground: false } },
      { identifier: 'walk_poop', buttonTitle: 'Kacka', options: { opensAppToForeground: false } },
      { identifier: 'walk_finish', buttonTitle: 'Beenden', options: { opensAppToForeground: false } },
    ]);
    return true;
  })();
  return prepared;
}

export async function showLiveStatus(status: LiveStatus, first: boolean): Promise<void> {
  if (!(await prepare(first))) return;

  const minutes = formatDuration(walkSeconds(status.startedAt, null));
  const pins = [status.pees ? `Pipi ${status.pees}×` : null, status.poops ? `Kacka ${status.poops}×` : null]
    .filter(Boolean)
    .join(' · ');

  // Same identifier every time: Android replaces the notification instead of
  // stacking a new one per update.
  await Notifications.scheduleNotificationAsync({
    identifier: IDENTIFIER,
    content: {
      title: `Spaziergang · ${minutes}`,
      body: [formatDistance(status.distance), pins].filter(Boolean).join(' · '),
      categoryIdentifier: CATEGORY,
      data: { type: 'walk' },
      sound: false,
      autoDismiss: false,
      priority: Notifications.AndroidNotificationPriority.LOW,
    },
    trigger: { channelId: CHANNEL },
  });
}

export async function hideLiveStatus(): Promise<void> {
  await Notifications.dismissNotificationAsync(IDENTIFIER).catch(() => undefined);
}
