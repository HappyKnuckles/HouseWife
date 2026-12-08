/**
 * No background on the web: a browser only reports positions while the page
 * is open, so tracker.ts watches them itself there. The name exists so the
 * shared code can import it on every platform.
 */
export const WALK_LOCATION_TASK = 'dog-walk-location';
