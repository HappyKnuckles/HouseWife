import { shiftDays, todayIso } from '../../lib/format';
import type { WalkSummary } from './api';
import { walkDay, walkSeconds } from './format';

export interface DayStat {
  day: string;
  count: number;
  seconds: number;
}

export interface WalkStats {
  /** Oldest first, ending today — what the bar chart draws. */
  days: DayStat[];
  today: { count: number; seconds: number; distance: number };
  /** Walks per day over `days`, today included. */
  averagePerDay: number;
  averageSeconds: number;
  /** walker id (or '' for a walker who left) → walks in the period */
  byWalker: Record<string, number>;
}

/**
 * Numbers for the "how often" card, over the last `dayCount` days.
 *
 * Only finished walks count: one still running has no duration yet, and
 * counting it would make "heute 3×" drop back to 2 if it is discarded.
 */
export function walkStats(walks: WalkSummary[], dayCount = 7, today = todayIso()): WalkStats {
  const days: DayStat[] = Array.from({ length: dayCount }, (_, i) => ({
    day: shiftDays(today, i - (dayCount - 1)),
    count: 0,
    seconds: 0,
  }));
  const byDay = new Map(days.map((d) => [d.day, d]));
  const byWalker: Record<string, number> = {};
  const todayStats = { count: 0, seconds: 0, distance: 0 };
  let total = 0;
  let totalSeconds = 0;

  for (const walk of walks) {
    if (!walk.ended_at) continue;
    const day = byDay.get(walkDay(walk.started_at));
    if (!day) continue;

    const seconds = walkSeconds(walk.started_at, walk.ended_at);
    day.count += 1;
    day.seconds += seconds;
    total += 1;
    totalSeconds += seconds;
    byWalker[walk.walked_by ?? ''] = (byWalker[walk.walked_by ?? ''] ?? 0) + 1;

    if (day.day === today) {
      todayStats.count += 1;
      todayStats.seconds += seconds;
      todayStats.distance += walk.distance_m ?? 0;
    }
  }

  return {
    days,
    today: todayStats,
    averagePerDay: total / dayCount,
    averageSeconds: total ? totalSeconds / total : 0,
    byWalker,
  };
}

/** Finished walks grouped by the day they started, newest day first. */
export function groupByDay(walks: WalkSummary[]): { day: string; walks: WalkSummary[] }[] {
  const groups = new Map<string, WalkSummary[]>();
  for (const walk of walks) {
    if (!walk.ended_at) continue;
    const day = walkDay(walk.started_at);
    groups.set(day, [...(groups.get(day) ?? []), walk]);
  }
  return [...groups.entries()]
    .sort(([a], [b]) => (a < b ? 1 : -1))
    .map(([day, list]) => ({ day, walks: list.sort((a, b) => (a.started_at < b.started_at ? 1 : -1)) }));
}
