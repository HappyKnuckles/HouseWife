import { addUserInteractionListener } from 'expo-widgets';

import { WALK_ACTIONS } from './constants';

/**
 * Pipi, Kacka and Beenden on the Live Activity — lock screen and Dynamic
 * Island (WalkActivity.tsx). Each button carries one of WALK_ACTIONS as its
 * target, the same identifiers as the Android notification's buttons, so both
 * end up in tracker.handleWalkAction.
 *
 * iOS runs the tap in the app's process and hands it to JS as an event. While
 * a walk records in the background the app is alive for its location updates,
 * so the event arrives; if iOS has killed the app, there is no JS to receive
 * it and the tap is lost.
 */
const actions: readonly string[] = Object.values(WALK_ACTIONS);

export function listenForLiveActivityActions(handle: (actionIdentifier: string) => void): void {
  try {
    addUserInteractionListener((event) => {
      if (actions.includes(event.target)) handle(event.target);
    });
  } catch {
    // No widget extension in this build (Expo Go): there are no buttons to listen to.
  }
}
