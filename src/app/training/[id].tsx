import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { ScrollView } from 'react-native';

import { Button } from '../../components/Button';
import { EmptyState } from '../../components/Card';
import { ErrorState, LoadingState, Screen } from '../../components/Screen';
import type { TrainingInput } from '../../features/training/api';
import { TrainingForm } from '../../features/training/components/TrainingForm';
import { useDeleteTraining, useTraining, useUpdateTraining } from '../../features/training/hooks';
import { trainingDay } from '../../features/training/stats';
import { dayLabel, formatClock } from '../../features/walks/format';
import { Alert } from '../../lib/alert';
import { errorMessage } from '../../lib/errors';
import { spacing } from '../../lib/theme';
import { useThemedStyles } from '../../lib/theme-context';

/** One session, as the same form it was entered with — plus delete. */
export default function TrainingDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const styles = useThemedStyles(() => ({
    content: { padding: spacing.lg, gap: spacing.md, paddingBottom: spacing.xxl * 2 },
  }));

  const { data: training, isLoading, error } = useTraining(id);
  const updateTraining = useUpdateTraining();
  const deleteTraining = useDeleteTraining();

  if (isLoading) return <LoadingState label="Training wird geladen…" />;
  if (error) return <ErrorState error={error} />;
  if (!training) {
    return (
      <Screen edges={[]}>
        <EmptyState title="Dieses Training gibt es nicht mehr" body="Es wurde vermutlich gerade gelöscht." />
      </Screen>
    );
  }

  async function save(values: TrainingInput) {
    try {
      await updateTraining.mutateAsync({ id, input: values });
      router.back();
    } catch (err) {
      Alert.alert('Konnte nicht gespeichert werden', errorMessage(err));
    }
  }

  function confirmDelete() {
    Alert.alert('Training löschen?', 'Es fehlt dann auch in „Wie sitzt es?“ — für euch beide.', [
      { text: 'Abbrechen', style: 'cancel' },
      {
        text: 'Löschen',
        style: 'destructive',
        onPress: () =>
          void deleteTraining
            .mutateAsync(id)
            .then(() => router.back())
            .catch((err: unknown) => Alert.alert('Konnte nicht gelöscht werden', errorMessage(err))),
      },
    ]);
  }

  return (
    <Screen edges={[]}>
      <Stack.Screen
        options={{ title: `${dayLabel(trainingDay(training.trained_at))}, ${formatClock(training.trained_at)}` }}
      />
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled" automaticallyAdjustKeyboardInsets>
        {/* Keyed on the row's version, so a change from the other phone refills the form. */}
        <TrainingForm
          key={training.updated_at}
          initial={training}
          submitLabel="Änderung speichern"
          submitting={updateTraining.isPending}
          onSubmit={(values) => void save(values)}
        />
        <Button label="Training löschen" variant="ghost" onPress={confirmDelete} />
      </ScrollView>
    </Screen>
  );
}
