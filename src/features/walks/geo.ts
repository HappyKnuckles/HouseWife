import type { WalkPoint } from '../../lib/database.types';

/**
 * Pure geometry for walk routes: no expo-location, no storage, so all of it is
 * testable and shared by the background task, the live card and the history.
 */

const EARTH_RADIUS_M = 6_371_000;

/** What a location fix looks like by the time it gets here — expo-location's, flattened. */
export interface Fix {
  latitude: number;
  longitude: number;
  /** metres, null on web when the browser doesn't say */
  accuracy: number | null;
  /** ms since epoch */
  timestamp: number;
}

const toRad = (deg: number) => (deg * Math.PI) / 180;

/** Great-circle distance in metres. */
export function distanceBetween(a: readonly number[], b: readonly number[]): number {
  const dLat = toRad(b[0] - a[0]);
  const dLng = toRad(b[1] - a[1]);
  const h =
    Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a[0])) * Math.cos(toRad(b[0])) * Math.sin(dLng / 2) ** 2;
  return 2 * EARTH_RADIUS_M * Math.asin(Math.min(1, Math.sqrt(h)));
}

/**
 * A fix vaguer than this is worse than no fix: indoors, or the first seconds
 * after the GPS wakes up, the phone reports positions 100 m off with an
 * honest accuracy to match — drawing them would put a spike into every route.
 */
const MAX_ACCURACY_M = 40;
/**
 * Faster than a sprinting dog: anything implying more between two fixes is a
 * GPS jump, not movement.
 */
const MAX_SPEED_MS = 10;
/** Closer than this to the last kept point is standing still, not walking. */
const MIN_STEP_M = 3;

/**
 * Adds new fixes to a route, dropping the ones that would only add noise.
 *
 * Points are stored as [lat, lng, seconds since start] — six decimals is about
 * 10 cm, far below what a phone can tell anyway, and keeps the upload small.
 */
export function appendFixes(points: WalkPoint[], fixes: Fix[], startedAtMs: number): WalkPoint[] {
  const out = points.slice();
  const sorted = fixes.slice().sort((a, b) => a.timestamp - b.timestamp);

  for (const fix of sorted) {
    if (fix.accuracy != null && fix.accuracy > MAX_ACCURACY_M) continue;
    // A fix from before the walk started is the phone's cached last position.
    if (fix.timestamp < startedAtMs - 5_000) continue;

    const seconds = Math.max(0, Math.round((fix.timestamp - startedAtMs) / 1000));
    const next: WalkPoint = [round6(fix.latitude), round6(fix.longitude), seconds];
    const last = out[out.length - 1];

    if (last) {
      if (seconds < last[2]) continue;
      const step = distanceBetween(last, next);
      if (step < MIN_STEP_M) continue;
      const dt = seconds - last[2];
      if (dt > 0 && step / dt > MAX_SPEED_MS) continue;
    }
    out.push(next);
  }
  return out;
}

const round6 = (value: number) => Math.round(value * 1e6) / 1e6;

/** Total length of a route in whole metres. */
export function routeDistance(points: readonly WalkPoint[]): number {
  let total = 0;
  for (let i = 1; i < points.length; i++) total += distanceBetween(points[i - 1], points[i]);
  return Math.round(total);
}

/**
 * Douglas–Peucker, measured in metres on a local flat projection (fine at the
 * scale of a walk). Keeps the shape and drops the points in between straight
 * stretches, so an hour's walk uploads as a few hundred points, not thousands.
 * The tolerance doubles until the route fits under `maxPoints`.
 */
export function simplifyRoute(points: WalkPoint[], toleranceM = 3, maxPoints = 1500): WalkPoint[] {
  if (points.length <= 2) return points.slice();

  const lat0 = toRad(points[0][0]);
  const project = (p: WalkPoint) => [
    toRad(p[1]) * Math.cos(lat0) * EARTH_RADIUS_M,
    toRad(p[0]) * EARTH_RADIUS_M,
  ];
  const xy = points.map(project);

  let tolerance = toleranceM;
  for (;;) {
    const keep = new Uint8Array(points.length);
    keep[0] = 1;
    keep[points.length - 1] = 1;
    const stack: [number, number][] = [[0, points.length - 1]];

    while (stack.length) {
      const [first, last] = stack.pop()!;
      let maxDistance = 0;
      let index = -1;
      for (let i = first + 1; i < last; i++) {
        const d = segmentDistance(xy[i], xy[first], xy[last]);
        if (d > maxDistance) {
          maxDistance = d;
          index = i;
        }
      }
      if (index !== -1 && maxDistance > tolerance) {
        keep[index] = 1;
        stack.push([first, index], [index, last]);
      }
    }

    const result = points.filter((_, i) => keep[i]);
    if (result.length <= maxPoints) return result;
    tolerance *= 2;
  }
}

function segmentDistance(p: number[], a: number[], b: number[]): number {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const lengthSq = dx * dx + dy * dy;
  const t = lengthSq === 0 ? 0 : Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / lengthSq));
  return Math.hypot(p[0] - (a[0] + t * dx), p[1] - (a[1] + t * dy));
}
