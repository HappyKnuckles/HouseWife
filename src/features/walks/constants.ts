/** The background location task that receives a walk's positions — see task.ts. */
export const WALK_LOCATION_TASK = 'dog-walk-location';

/**
 * The buttons of a running walk: on the Android notification (and so the
 * watch), and on the iOS Live Activity, whose layout repeats these strings.
 *
 * Here rather than in liveStatus.ts: liveStatus.ios.ts and .android.ts
 * re-exporting from './liveStatus' resolve back to themselves on their own
 * platform, which left this undefined there.
 */
export const WALK_ACTIONS = { pee: 'walk_pee', poop: 'walk_poop', finish: 'walk_finish' } as const;

/** Receives taps on the walk notification's buttons while the app is in the background (Android). */
export const WALK_NOTIFICATION_TASK = 'dog-walk-notification';
