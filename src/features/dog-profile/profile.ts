import type { DogFood, DogRow, DogWeightRow } from '../../lib/database.types';
import { parseDateOnly, shiftDays, todayIso } from '../../lib/format';

/** "18,4 kg": German decimals, trailing zeros trimmed (18 kg, not 18,00 kg). */
export function formatKg(kg: number): string {
  return `${(Math.round(kg * 100) / 100).toFixed(2).replace(/\.?0+$/, '').replace('.', ',')} kg`;
}

/** "52 cm", "52,5 cm". */
export function formatCm(cm: number): string {
  return `${(Math.round(cm * 10) / 10).toFixed(1).replace(/\.0$/, '').replace('.', ',')} cm`;
}

/** "1,5" or "1.5" → 1.5; null for anything that isn't a positive number. */
export function parseDecimal(input: string): number | null {
  const trimmed = input.trim().replace(',', '.');
  if (!/^\d+(\.\d+)?$/.test(trimmed)) return null;
  const value = Number(trimmed);
  return value > 0 ? value : null;
}

/** Whole months between two YYYY-MM-DD days, counting a month once its day is reached. */
function monthsBetween(fromIso: string, toIso: string): number {
  const from = parseDateOnly(fromIso);
  const to = parseDateOnly(toIso);
  let months = (to.getFullYear() - from.getFullYear()) * 12 + (to.getMonth() - from.getMonth());
  if (to.getDate() < from.getDate()) months -= 1;
  return months;
}

/**
 * "9 Wochen", "7 Monate", "2 Jahre" — months until two, since a puppy's age
 * is counted in months ("der ist 7 Monate") and a grown dog's in years.
 */
export function ageLabel(bornOn: string, today = todayIso()): string {
  const months = monthsBetween(bornOn, today);
  if (months < 3) {
    const weeks = Math.max(0, Math.floor((parseDateOnly(today).getTime() - parseDateOnly(bornOn).getTime()) / (7 * 86400e3)));
    return `${weeks} ${weeks === 1 ? 'Woche' : 'Wochen'}`;
  }
  if (months < 24) return `${months} Monate`;
  const years = Math.floor(months / 12);
  return `${years} Jahre`;
}

/** "2× täglich à 120 g", or just "1× täglich" when the portion isn't weighed. */
export function portionLabel(food: Pick<DogFood, 'meals_per_day' | 'grams_per_meal'>): string {
  const times = `${food.meals_per_day}× täglich`;
  return food.grams_per_meal ? `${times} à ${food.grams_per_meal} g` : times;
}

/** Grams a day of one food; null when its portion isn't weighed. */
export const gramsPerDay = (food: Pick<DogFood, 'meals_per_day' | 'grams_per_meal'>): number | null =>
  food.grams_per_meal ? food.meals_per_day * food.grams_per_meal : null;

/** Grams a day over every weighed food; null if none of them is weighed. */
export function totalGramsPerDay(foods: Pick<DogFood, 'meals_per_day' | 'grams_per_meal'>[]): number | null {
  const weighed = foods.map(gramsPerDay).filter((g): g is number => g !== null);
  return weighed.length ? weighed.reduce((sum, g) => sum + g, 0) : null;
}

/** The newest weighing, or null. Weights come oldest first. */
export const latestWeight = (weights: DogWeightRow[]) => weights[weights.length - 1] ?? null;

/**
 * How the weight changed over about the last `days` days: latest minus the
 * newest weighing that is at least that old. Null if there's nothing that old,
 * so a single weighing doesn't read as "+0 kg".
 */
export function weightChange(
  weights: DogWeightRow[],
  days = 14,
  today = todayIso(),
): { kg: number; since: string } | null {
  const latest = latestWeight(weights);
  if (!latest) return null;
  const cutoff = shiftDays(today, -days);
  const before = [...weights].reverse().find((w) => w.weighed_on <= cutoff && w.id !== latest.id);
  if (!before) return null;
  return { kg: Math.round((latest.weight_kg - before.weight_kg) * 100) / 100, since: before.weighed_on };
}

/** "Malinois, 7 Monate, 18,4 kg" — whatever is known, in that order. */
export function dogSummary(dog: DogRow, latest: DogWeightRow | null): string {
  return [dog.breed, dog.born_on ? ageLabel(dog.born_on) : null, latest ? formatKg(latest.weight_kg) : null]
    .filter(Boolean)
    .join(', ');
}
