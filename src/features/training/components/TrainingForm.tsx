import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import { Button } from '../../../components/Button';
import { Card } from '../../../components/Card';
import { Chip } from '../../../components/Segmented';
import { TextField } from '../../../components/TextField';
import type { DogTrainingRow, TrainingExercise, TrainingRating } from '../../../lib/database.types';
import { dateIso, formatDate, parseGermanDate, shiftDays, todayIso } from '../../../lib/format';
import { radius, spacing, typography } from '../../../lib/theme';
import { useAppTheme, useThemedStyles } from '../../../lib/theme-context';
import { useDogCommands } from '../../dogs/hooks';
import type { TrainingInput } from '../api';
import { RATING_LABELS, RATINGS } from '../stats';
import { ratingColors } from './RatingBadge';

const DURATION_CHOICES = [5, 10, 15, 20, 30, 45];

// Typed like every other date in the app — see parseGermanDate() in lib/format.ts.
const toGerman = (iso: string) => formatDate(iso);
const clock = (date: Date) => `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`;

/** A rated exercise is keyed by its command; one whose command was deleted since, by its old name. */
const keyOf = (exercise: Pick<TrainingExercise, 'command_id' | 'command'>) =>
  exercise.command_id ?? `name:${exercise.command}`;

/**
 * Anlegen and bearbeiten. The commands are the household's Kommandos list, in
 * its order: tap how one went to count it as practised, tap the same rating
 * again to take it back out. What nobody rated wasn't practised.
 */
export function TrainingForm({
  initial,
  submitLabel,
  submitting,
  onSubmit,
}: {
  initial?: DogTrainingRow;
  submitLabel: string;
  submitting?: boolean;
  onSubmit: (values: TrainingInput) => void;
}) {
  const { colors } = useAppTheme();
  const styles = useThemedStyles((c) => ({
    card: { gap: spacing.md },
    label: { ...typography.captionStrong, color: c.textMuted },
    hint: { ...typography.caption, color: c.textMuted },
    chipRow: { flexDirection: 'row' as const, flexWrap: 'wrap' as const, gap: spacing.sm },
    row: { flexDirection: 'row' as const, alignItems: 'center' as const, gap: spacing.md },
    commandName: { ...typography.body, color: c.text, flex: 1 },
    commandGone: { ...typography.body, color: c.textMuted, flex: 1, fontStyle: 'italic' as const },
    ratings: { flexDirection: 'row' as const, gap: spacing.xs },
    rating: {
      paddingHorizontal: spacing.sm,
      paddingVertical: spacing.xs + 2,
      borderRadius: radius.sm,
      backgroundColor: c.surfaceMuted,
    },
    ratingLabel: { ...typography.caption, color: c.textMuted },
    pressed: { opacity: 0.7 },
  }));
  const tones = ratingColors(colors);

  const { data: commands } = useDogCommands();
  const start = initial ? new Date(initial.trained_at) : new Date();

  const [date, setDate] = useState(toGerman(dateIso(start)));
  const [time, setTime] = useState(clock(start));
  const [duration, setDuration] = useState(
    initial ? (initial.duration_min == null ? '' : String(initial.duration_min)) : '10',
  );
  const [note, setNote] = useState(initial?.note ?? '');
  const [ratings, setRatings] = useState<Record<string, TrainingRating>>(() =>
    Object.fromEntries((initial?.exercises ?? []).map((e) => [keyOf(e), e.rating])),
  );

  const glossary = commands ?? [];
  const known = new Set(glossary.map((c) => c.id));
  // Exercises of this session whose command has been deleted since: still
  // shown, under their old name, so saving the session doesn't drop them.
  const orphans = (initial?.exercises ?? []).filter((e) => !e.command_id || !known.has(e.command_id));
  const rows: { key: string; command_id: string | null; command: string; gone: boolean }[] = [
    ...glossary.map((c) => ({ key: c.id, command_id: c.id, command: c.command, gone: false })),
    ...orphans.map((e) => ({ key: keyOf(e), command_id: e.command_id, command: e.command, gone: true })),
  ];

  const day = parseGermanDate(date);
  const timeInvalid = !/^\d{1,2}:\d{2}$/.test(time.trim());
  const minutes = duration.trim() === '' ? null : Number(duration.trim());
  const durationInvalid = minutes !== null && !(Number.isInteger(minutes) && minutes >= 1 && minutes <= 600);
  const exercises: TrainingExercise[] = rows
    .filter((row) => ratings[row.key])
    .map((row) => ({ command_id: row.command_id, command: row.command, rating: ratings[row.key] }));
  const valid = day !== null && !timeInvalid && !durationInvalid && (exercises.length > 0 || note.trim().length > 0);

  function rate(key: string, rating: TrainingRating) {
    setRatings((current) => {
      const next = { ...current };
      if (next[key] === rating) delete next[key];
      else next[key] = rating;
      return next;
    });
  }

  function submit() {
    if (!valid || day === null) return;
    const [y, m, d] = day.split('-').map(Number);
    const [hh, mm] = time.trim().split(':').map(Number);
    onSubmit({
      trainedAt: new Date(y, m - 1, d, hh, mm).toISOString(),
      durationMin: minutes,
      exercises,
      note,
    });
  }

  return (
    <>
      <Card style={styles.card}>
        <TextField
          label="Wann"
          value={date}
          onChangeText={setDate}
          placeholder="TT.MM.JJJJ"
          keyboardType="numbers-and-punctuation"
          error={date.trim().length > 0 && day === null ? 'Bitte als TT.MM.JJJJ eingeben.' : null}
        />
        <View style={styles.chipRow}>
          <Chip label="Heute" active={day === todayIso()} onPress={() => setDate(toGerman(todayIso()))} />
          <Chip
            label="Gestern"
            active={day === shiftDays(todayIso(), -1)}
            onPress={() => setDate(toGerman(shiftDays(todayIso(), -1)))}
          />
        </View>
        <TextField
          label="Uhrzeit"
          value={time}
          onChangeText={setTime}
          placeholder="HH:MM"
          keyboardType="numbers-and-punctuation"
          error={time.trim().length > 0 && timeInvalid ? 'Bitte als HH:MM eingeben.' : null}
        />

        <Text style={styles.label}>Dauer</Text>
        <View style={styles.chipRow}>
          {DURATION_CHOICES.map((choice) => (
            <Chip
              key={choice}
              label={`${choice} min`}
              active={minutes === choice}
              onPress={() => setDuration(String(choice))}
            />
          ))}
        </View>
        <TextField
          value={duration}
          onChangeText={setDuration}
          placeholder="Minuten (optional)"
          keyboardType="number-pad"
          error={durationInvalid ? 'Zwischen 1 und 600 Minuten.' : null}
        />
      </Card>

      <Card style={styles.card}>
        <Text style={styles.label}>Was wurde geübt</Text>
        {rows.length === 0 ? (
          <Text style={styles.hint}>
            Noch keine Kommandos. Leg sie unter Hund → Kommandos an, dann kannst du hier eintragen, wie sie geklappt
            haben.
          </Text>
        ) : (
          rows.map((row) => (
            <View key={row.key} style={styles.row}>
              <Text style={row.gone ? styles.commandGone : styles.commandName} numberOfLines={1}>
                {row.command}
              </Text>
              <View style={styles.ratings}>
                {RATINGS.map((rating) => {
                  const active = ratings[row.key] === rating;
                  return (
                    <Pressable
                      key={rating}
                      onPress={() => rate(row.key, rating)}
                      style={({ pressed }) => [
                        styles.rating,
                        active && { backgroundColor: tones[rating].bg },
                        pressed && styles.pressed,
                      ]}
                      accessibilityRole="button"
                      accessibilityState={{ selected: active }}
                      accessibilityLabel={`${row.command}: ${RATING_LABELS[rating]}`}
                    >
                      <Text style={[styles.ratingLabel, active && { color: tones[rating].fg, fontWeight: '600' }]}>
                        {rating === 'bad' ? 'nicht' : RATING_LABELS[rating]}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>
          ))
        )}
        {rows.length > 0 && exercises.length === 0 ? (
          <Text style={styles.hint}>Tipp an, wie ein Kommando lief — was nicht bewertet ist, zählt als nicht geübt.</Text>
        ) : null}
      </Card>

      <Card style={styles.card}>
        <TextField
          label="Notiz (optional)"
          value={note}
          onChangeText={setNote}
          placeholder="Wo, mit welcher Ablenkung, was hat geholfen …"
          multiline
          maxLength={1000}
        />
      </Card>

      <Button label={submitLabel} onPress={submit} disabled={!valid} loading={submitting} />
    </>
  );
}
