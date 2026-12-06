import { dateIso, shiftDays, todayIso } from '../../lib/format';

/** "8 min", "1 h 05 min" — a walk is never long enough to need days. */
export function formatDuration(seconds: number): string {
  const minutes = Math.max(0, Math.round(seconds / 60));
  if (minutes < 60) return `${minutes} min`;
  return `${Math.floor(minutes / 60)} h ${String(minutes % 60).padStart(2, '0')} min`;
}

/** The running clock on the live card: "12:07", "1:02:45". */
export function formatStopwatch(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const rest = String(s % 60).padStart(2, '0');
  return h > 0 ? `${h}:${String(m).padStart(2, '0')}:${rest}` : `${m}:${rest}`;
}

/** "850 m", "2,4 km". */
export function formatDistance(metres: number | null | undefined): string {
  if (metres == null) return '–';
  if (metres < 1000) return `${Math.round(metres / 10) * 10} m`;
  return `${(metres / 1000).toLocaleString('de-DE', { maximumFractionDigits: 1, minimumFractionDigits: 1 })} km`;
}

/** "07:42" in the phone's time zone. */
export function formatClock(iso: string): string {
  return new Intl.DateTimeFormat('de-DE', { hour: '2-digit', minute: '2-digit' }).format(new Date(iso));
}

/** Section title for a day in the history: "Heute", "Gestern", "Mo, 30.11.". */
export function dayLabel(dayIso: string): string {
  if (dayIso === todayIso()) return 'Heute';
  if (dayIso === shiftDays(todayIso(), -1)) return 'Gestern';
  const [y, m, d] = dayIso.split('-').map(Number);
  return new Intl.DateTimeFormat('de-DE', { weekday: 'short', day: '2-digit', month: '2-digit' }).format(
    new Date(y, m - 1, d),
  );
}

/** Seconds between two instants, or until now for a walk still running. */
export function walkSeconds(startedAt: string, endedAt: string | null, now = Date.now()): number {
  const end = endedAt ? new Date(endedAt).getTime() : now;
  return Math.max(0, Math.round((end - new Date(startedAt).getTime()) / 1000));
}

/** The local calendar day a walk belongs to — the day it started. */
export const walkDay = (startedAt: string) => dateIso(startedAt);
