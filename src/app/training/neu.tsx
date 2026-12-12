import { useRouter } from 'expo-router';
import { ScrollView } from 'react-native';

import { Screen } from '../../components/Screen';
import type { TrainingInput } from '../../features/training/api';
import { TrainingForm } from '../../features/training/components/TrainingForm';
import { useAddTraining } from '../../features/training/hooks';
import { Alert } from '../../lib/alert';
import { errorMessage } from '../../lib/errors';
import { spacing } from '../../lib/theme';
import { useThemedStyles } from '../../lib/theme-context';

export default function NewTrainingScreen() {
  const router = useRouter();
  const addTraining = useAddTraining();
  const styles = useThemedStyles(() => ({
    content: { padding: spacing.lg, gap: spacing.md, paddingBottom: spacing.xxl * 2 },
  }));

  async function save(values: TrainingInput) {
    try {
      await addTraining.mutateAsync(values);
      router.back();
    } catch (err) {
      Alert.alert('Konnte nicht gespeichert werden', errorMessage(err));
    }
  }

  return (
    <Screen edges={[]}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled" automaticallyAdjustKeyboardInsets>
        <TrainingForm
          submitLabel="Training speichern"
          submitting={addTraining.isPending}
          onSubmit={(values) => void save(values)}
        />
      </ScrollView>
    </Screen>
  );
}
