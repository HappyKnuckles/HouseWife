/**
 * What a running walk shows outside the app — on the lock screen and, from
 * there, on the watch:
 *
 *   * Android (liveStatus.android.ts): a silent notification with Pipi, Kacka
 *     and Beenden buttons. Wear OS mirrors phone notifications, so a Galaxy
 *     Watch shows it and its buttons without an app of its own.
 *   * iOS (liveStatus.ios.ts): a Live Activity, which the Apple Watch shows in
 *     its Smart Stack.
 *
 * This file is the web, which has neither.
 */
export interface LiveStatus {
  startedAt: string;
  distance: number;
  pees: number;
  poops: number;
}

/** Notification action identifiers — shared so the handlers can tell them apart. */
export const WALK_ACTIONS = { pee: 'walk_pee', poop: 'walk_poop', finish: 'walk_finish' } as const;

export async function showLiveStatus(_status: LiveStatus, _first: boolean): Promise<void> {}

export async function hideLiveStatus(): Promise<void> {}
