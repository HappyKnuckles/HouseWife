import { formatDistance } from './format';
import type { LiveStatus } from './liveStatus';
import WalkActivity from './WalkActivity';

export type { LiveStatus } from './liveStatus';
export { WALK_ACTIONS } from './liveStatus';

/**
 * The running walk as a Live Activity — see WalkActivity.tsx. The Apple Watch
 * shows it in the Smart Stack while it runs; tapping it opens the Hund tab on
 * the phone.
 *
 * Started only on the first call, which comes from tapping "Spaziergang
 * starten" — iOS only lets an app in the foreground start one. Later updates
 * come from the background location task, which iOS allows.
 */
export async function showLiveStatus(status: LiveStatus, first: boolean): Promise<void> {
  const props = {
    startedAtMs: new Date(status.startedAt).getTime(),
    distance: formatDistance(status.distance),
    pees: status.pees,
    poops: status.poops,
  };

  try {
    const running = WalkActivity.getInstances()[0];
    if (running) await running.update(props);
    else if (first) WalkActivity.start(props, 'housewife://hunde');
  } catch {
    // Live Activities switched off in Settings, or an older iOS: the walk
    // records all the same.
  }
}

export async function hideLiveStatus(): Promise<void> {
  try {
    await Promise.all(WalkActivity.getInstances().map((activity) => activity.end('immediate')));
  } catch {
    // nothing running
  }
}
