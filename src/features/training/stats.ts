import type { DogCommandRow, DogTrainingRow, TrainingExercise, TrainingRating } from '../../lib/database.types';
import { dateIso, parseDateOnly, shiftDays, todayIso } from '../../lib/format';

export const RATING_LABELS: Record<TrainingRating, string> = {
  good: 'sitzt',
  shaky: 'wackelt',
  bad: 'klappt nicht',
};

export const RATINGS: TrainingRating[] = ['good', 'shaky', 'bad'];

/** The local calendar day a session belongs to. */
export const trainingDay = (trainedAt: string) => dateIso(trainedAt);

/**
 * The name to show for an exercise: the command's current name while it is in
 * the glossary, so a rename reaches old sessions too, else the name it had then.
 */
export function exerciseName(exercise: TrainingExercise, commandsById: Map<string, DogCommandRow>): string {
  return (exercise.command_id && commandsById.get(exercise.command_id)?.command) || exercise.command;
}

/** Monday of the week `dayIso` is in — "diese Woche" is the calendar week, like everywhere in Germany. */
export function weekStart(dayIso: string): string {
  const dow = parseDateOnly(dayIso).getDay(); // 0 = Sunday
  return shiftDays(dayIso, -((dow + 6) % 7));
}

export interface TrainingStats {
  week: { count: number; minutes: number };
  /** Days in a row with a session, ending today — or yesterday, so the streak doesn't read 0 before today's session. */
  streak: number;
}

export function trainingStats(trainings: DogTrainingRow[], today = todayIso()): TrainingStats {
  const monday = weekStart(today);
  const days = new Set<string>();
  const week = { count: 0, minutes: 0 };

  for (const training of trainings) {
    const day = trainingDay(training.trained_at);
    days.add(day);
    if (day >= monday && day <= today) {
      week.count += 1;
      week.minutes += training.duration_min ?? 0;
    }
  }

  let day = days.has(today) ? today : shiftDays(today, -1);
  let streak = 0;
  while (days.has(day)) {
    streak += 1;
    day = shiftDays(day, -1);
  }

  return { week, streak };
}

export interface CommandProgress {
  command: DogCommandRow;
  /** Sessions it was practised in. */
  count: number;
  /** From the newest session it was in; null if never practised. */
  lastRating: TrainingRating | null;
  lastAt: string | null;
}

/**
 * "Wie sitzt es?" — every command in the glossary, in the glossary's order,
 * with how often it was practised and how it went the last time.
 *
 * Matched by command id; an exercise saved without one (none are, today) or
 * for a command since deleted simply matches nothing here.
 */
export function commandProgress(commands: DogCommandRow[], trainings: DogTrainingRow[]): CommandProgress[] {
  const byId = new Map(commands.map((command) => [command.id, { command, count: 0, lastRating: null, lastAt: null } as CommandProgress]));

  // Newest first, so the first rating seen for a command is its latest.
  const newestFirst = [...trainings].sort((a, b) => (a.trained_at < b.trained_at ? 1 : -1));
  for (const training of newestFirst) {
    for (const exercise of training.exercises) {
      const entry = exercise.command_id ? byId.get(exercise.command_id) : undefined;
      if (!entry) continue;
      entry.count += 1;
      if (!entry.lastRating) {
        entry.lastRating = exercise.rating;
        entry.lastAt = training.trained_at;
      }
    }
  }

  return commands.map((command) => byId.get(command.id)!);
}

/** Sessions grouped by day, newest day first, newest session first within a day. */
export function groupByDay(trainings: DogTrainingRow[]): { day: string; trainings: DogTrainingRow[] }[] {
  const groups = new Map<string, DogTrainingRow[]>();
  for (const training of trainings) {
    const day = trainingDay(training.trained_at);
    groups.set(day, [...(groups.get(day) ?? []), training]);
  }
  return [...groups.entries()]
    .sort(([a], [b]) => (a < b ? 1 : -1))
    .map(([day, list]) => ({ day, trainings: list.sort((a, b) => (a.trained_at < b.trained_at ? 1 : -1)) }));
}
