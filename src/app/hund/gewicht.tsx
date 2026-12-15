import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { ScrollView, View } from 'react-native';

import { Button } from '../../components/Button';
import { Card } from '../../components/Card';
import { ErrorState, LoadingState, Screen } from '../../components/Screen';
import { Chip } from '../../components/Segmented';
import { TextField } from '../../components/TextField';
import { useDeleteWeight, useDogWeights, useSaveWeight } from '../../features/dog-profile/hooks';
import { formatKg, parseDecimal } from '../../features/dog-profile/profile';
import { Alert } from '../../lib/alert';
import type { DogWeightRow } from '../../lib/database.types';
import { errorMessage } from '../../lib/errors';
import { formatDate, parseGermanDate, shiftDays, todayIso } from '../../lib/format';
import { spacing } from '../../lib/theme';
import { useThemedStyles } from '../../lib/theme-context';

/** A new weighing, or — with ?id= — one to correct or delete. */
export default function WeightScreen() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const { data: weights, isLoading, error } = useDogWeights();
  if (isLoading) return <LoadingState label="Wird geladen…" />;
  if (error) return <ErrorState error={error} />;
  return <WeightForm entry={id ? (weights ?? []).find((w) => w.id === id) : undefined} weights={weights ?? []} />;
}

function WeightForm({ entry, weights }: { entry?: DogWeightRow; weights: DogWeightRow[] }) {
  const styles = useThemedStyles(() => ({
    content: { padding: spacing.lg, gap: spacing.md, paddingBottom: spacing.xxl * 2 },
    card: { gap: spacing.md },
    chipRow: { flexDirection: 'row' as const, flexWrap: 'wrap' as const, gap: spacing.sm },
  }));
  const router = useRouter();
  const saveWeight = useSaveWeight();
  const deleteWeight = useDeleteWeight();

  const [date, setDate] = useState(formatDate(entry?.weighed_on ?? todayIso()));
  const [kg, setKg] = useState(entry ? String(entry.weight_kg).replace('.', ',') : '');

  const day = parseGermanDate(date);
  const dayInvalid = day === null || day > todayIso();
  const weight = parseDecimal(kg);
  const weightInvalid = kg.trim() !== '' && (weight === null || weight > 150);
  // Saving onto a day that already has another weight replaces it — say so before it happens.
  const clash = day ? weights.find((w) => w.weighed_on === day && w.id !== entry?.id) : undefined;
  const valid = !dayInvalid && weight !== null && !weightInvalid;

  async function save() {
    if (!valid || day === null || weight === null) return;
    try {
      await saveWeight.mutateAsync({ input: { weighedOn: day, weightKg: weight }, replacing: entry });
      router.back();
    } catch (err) {
      Alert.alert('Konnte nicht gespeichert werden', errorMessage(err));
    }
  }

  function confirmDelete() {
    if (!entry) return;
    Alert.alert('Gewicht löschen?', `${formatKg(entry.weight_kg)} vom ${formatDate(entry.weighed_on)}.`, [
      { text: 'Abbrechen', style: 'cancel' },
      {
        text: 'Löschen',
        style: 'destructive',
        onPress: () =>
          void deleteWeight
            .mutateAsync(entry.id)
            .then(() => router.back())
            .catch((err: unknown) => Alert.alert('Konnte nicht gelöscht werden', errorMessage(err))),
      },
    ]);
  }

  return (
    <Screen edges={[]}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled" automaticallyAdjustKeyboardInsets>
        <Card style={styles.card}>
          <TextField
            label="Gewicht in kg"
            value={kg}
            onChangeText={setKg}
            placeholder="18,4"
            keyboardType="decimal-pad"
            autoFocus={!entry}
            error={weightInvalid ? 'Bitte als Zahl eingeben, z. B. 18,4.' : null}
          />
          <TextField
            label="Gewogen am"
            value={date}
            onChangeText={setDate}
            placeholder="TT.MM.JJJJ"
            keyboardType="numbers-and-punctuation"
            error={
              date.trim() && dayInvalid
                ? 'Bitte als TT.MM.JJJJ eingeben, nicht in der Zukunft.'
                : clash
                  ? `An dem Tag steht schon ${formatKg(clash.weight_kg)} — das wird ersetzt.`
                  : null
            }
          />
          <View style={styles.chipRow}>
            <Chip label="Heute" active={day === todayIso()} onPress={() => setDate(formatDate(todayIso()))} />
            <Chip
              label="Gestern"
              active={day === shiftDays(todayIso(), -1)}
              onPress={() => setDate(formatDate(shiftDays(todayIso(), -1)))}
            />
          </View>
        </Card>
        <Button label="Speichern" onPress={() => void save()} disabled={!valid} loading={saveWeight.isPending} />
        {entry ? <Button label="Gewicht löschen" variant="ghost" onPress={confirmDelete} /> : null}
      </ScrollView>
    </Screen>
  );
}
