/**
 * Taps on the buttons of the running walk's Live Activity — iOS only, see
 * liveActions.ios.ts. Android's buttons live on the notification instead
 * (task.ts), and the web has neither, so this is a no-op.
 */
export function listenForLiveActivityActions(_handle: (actionIdentifier: string) => void): void {}
