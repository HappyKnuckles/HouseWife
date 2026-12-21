import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { View } from 'react-native';
// Gesture-handler's Pressable, like the rest of this tab — see components/Card.tsx.
import { Pressable } from 'react-native-gesture-handler';

import { Screen, ScreenHeader } from '../../components/Screen';
import { Segmented } from '../../components/Segmented';
import { DogProfileCard } from '../../features/dog-profile/components/DogProfileCard';
import { DogCommandsPanel } from '../../features/dogs/components/DogCommandsPanel';
import { exportDogCommands } from '../../features/dogs/export';
import { useDogCommands } from '../../features/dogs/hooks';
import { TrainingPanel } from '../../features/training/components/TrainingPanel';
import { useTrainings } from '../../features/training/hooks';
import { trainingStats } from '../../features/training/stats';
import { WalksPanel } from '../../features/walks/components/WalksPanel';
import { useWalks } from '../../features/walks/hooks';
import { walkStats } from '../../features/walks/stats';
import { Alert } from '../../lib/alert';
import { errorMessage } from '../../lib/errors';
import { radius, spacing, type ThemeColors } from '../../lib/theme';
import { useAppTheme, useThemedStyles } from '../../lib/theme-context';

type Section = 'gassi' | 'training' | 'kommandos';

/**
 * Hund — the dog's three lists: Gassi (walks, opened most, so first),
 * Training (sessions, rated per command) and the shared Kommandos glossary
 * both of the others draw on. One tab with a switch rather than three tabs:
 * the bar already has more screens than slots.
 */
function dogStyles(c: ThemeColors) {
  return {
    exportButton: {
      width: 38,
      height: 38,
      borderRadius: radius.pill,
      backgroundColor: c.surfaceMuted,
      alignItems: 'center' as const,
      justifyContent: 'center' as const,
    },
    profile: { paddingHorizontal: spacing.lg, paddingBottom: spacing.md },
    switcher: { paddingHorizontal: spacing.lg, paddingBottom: spacing.md },
    body: { flex: 1 },
  };
}

export default function DogScreen() {
  const { colors } = useAppTheme();
  const styles = useThemedStyles(dogStyles);
  const [section, setSection] = useState<Section>('gassi');
  const router = useRouter();
  // housewife://hunde?start=1 — the "Gassi starten" widget.
  const { start } = useLocalSearchParams<{ start?: string }>();
  const autoStart = start === '1';

  useEffect(() => {
    if (autoStart) setSection('gassi');
  }, [autoStart]);

  // Both lists only for the header line; the panels read the same cached queries.
  const { data: commands } = useDogCommands();
  const { data: walks } = useWalks();
  const { data: trainings } = useTrainings();

  const commandCount = commands?.length ?? 0;
  const today = walkStats(walks ?? []).today.count;
  const trainedThisWeek = trainingStats(trainings ?? []).week.count;

  const subtitle =
    section === 'gassi'
      ? today === 0
        ? 'Heute noch nicht draußen'
        : `Heute ${today}× draußen`
      : section === 'training'
        ? trainedThisWeek === 0
          ? 'Diese Woche noch nicht trainiert'
          : `Diese Woche ${trainedThisWeek}× trainiert`
        : commandCount === 0
        ? 'Damit ihr beide dasselbe Wort benutzt'
        : `${commandCount} Kommando${commandCount === 1 ? '' : 's'}`;

  async function share() {
    try {
      const result = await exportDogCommands(commands ?? []);
      if (result === 'copied') {
        Alert.alert('Kopiert', 'Die Kommandos liegen jetzt in der Zwischenablage.');
      }
    } catch (err) {
      Alert.alert('Export fehlgeschlagen', errorMessage(err));
    }
  }

  return (
    <Screen>
      <ScreenHeader
        title="Hund"
        subtitle={subtitle}
        right={
          section === 'kommandos' && commandCount > 0 ? (
            <Pressable
              onPress={() => void share()}
              style={styles.exportButton}
              accessibilityRole="button"
              accessibilityLabel="Kommandos exportieren"
            >
              <Ionicons name="share-outline" size={20} color={colors.text} />
            </Pressable>
          ) : undefined
        }
      />

      <View style={styles.profile}>
        <DogProfileCard />
      </View>

      <View style={styles.switcher}>
        <Segmented
          options={[
            { value: 'gassi', label: 'Gassi' },
            { value: 'training', label: 'Training' },
            { value: 'kommandos', label: 'Kommandos' },
          ]}
          value={section}
          onChange={setSection}
        />
      </View>

      <View style={styles.body}>
        {section === 'gassi' ? (
          <WalksPanel autoStart={autoStart} onAutoStartHandled={() => router.setParams({ start: undefined })} />
        ) : section === 'training' ? (
          <TrainingPanel />
        ) : (
          <DogCommandsPanel />
        )}
      </View>
    </Screen>
  );
}
