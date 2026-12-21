import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { RefreshControl, SectionList, Text, View } from 'react-native';

import { Avatar } from '../../../components/Avatar';
import { Button } from '../../../components/Button';
import { Card, EmptyState, SectionHeader } from '../../../components/Card';
import { ErrorState, LoadingState } from '../../../components/Screen';
import type { DogCommandRow, DogTrainingRow } from '../../../lib/database.types';
import { spacing, type ThemeColors, typography } from '../../../lib/theme';
import { useAppTheme, useThemedStyles } from '../../../lib/theme-context';
import { useDogCommands } from '../../dogs/hooks';
import { useMemberMap } from '../../household/hooks';
import { dayLabel, formatClock } from '../../walks/format';
import { useTrainings } from '../hooks';
import { commandProgress, exerciseName, groupByDay, trainingStats, type CommandProgress, type TrainingStats } from '../stats';
import { RatingBadge } from './RatingBadge';

/**
 * Training — the middle of the Hund tab, between Gassi and Kommandos.
 *
 * Top to bottom: log a session, this week's numbers, how each command from
 * the Kommandos list sits right now, then every session by day.
 */
function trainingStyles(c: ThemeColors) {
  return {
    list: { paddingBottom: spacing.xxl * 2 },
    top: { paddingHorizontal: spacing.lg, gap: spacing.md },

    numbers: { flexDirection: 'row' as const },
    number: { flex: 1, gap: 2 },
    numberValue: { ...typography.title, color: c.text },
    numberLabel: { ...typography.caption, color: c.textMuted },

    progressCard: { gap: spacing.sm },
    progressTitle: { ...typography.heading, color: c.text },
    progressRow: { flexDirection: 'row' as const, alignItems: 'center' as const, gap: spacing.sm, minHeight: 28 },
    progressName: { ...typography.body, color: c.text, flex: 1 },
    progressCount: { ...typography.caption, color: c.textMuted, minWidth: 28, textAlign: 'right' as const },
    never: { ...typography.caption, color: c.textFaint },
    hint: { ...typography.caption, color: c.textMuted },

    rowCard: {
      marginHorizontal: spacing.lg,
      marginBottom: spacing.sm,
      flexDirection: 'row' as const,
      alignItems: 'center' as const,
      gap: spacing.md,
      paddingVertical: spacing.md,
    },
    rowText: { flex: 1, gap: spacing.xs },
    rowTitle: { ...typography.bodyStrong, color: c.text },
    rowBadges: { flexDirection: 'row' as const, flexWrap: 'wrap' as const, gap: spacing.xs },
    rowNote: { ...typography.caption, color: c.textFaint, fontStyle: 'italic' as const },
  };
}

type Styles = ReturnType<typeof trainingStyles>;

export function TrainingPanel() {
  const { colors } = useAppTheme();
  const styles = useThemedStyles(trainingStyles);
  const router = useRouter();

  const { data: trainings, isLoading, isRefetching, refetch, error } = useTrainings();
  const { data: commands } = useDogCommands();

  if (isLoading) return <LoadingState label="Trainings werden geladen…" />;
  if (error) return <ErrorState error={error} />;

  const list = trainings ?? [];
  const glossary = commands ?? [];
  const commandsById = new Map(glossary.map((c) => [c.id, c]));
  const sections = groupByDay(list).map((group) => ({ title: dayLabel(group.day), data: group.trainings }));

  const header = (
    <View style={styles.top}>
      <Button
        label="Training eintragen"
        size="lg"
        onPress={() => router.push('/training/neu')}
        icon={<Ionicons name="add" size={20} color={colors.textInverse} />}
      />
      <StatsCard stats={trainingStats(list)} styles={styles} />
      <ProgressCard progress={commandProgress(glossary, list)} styles={styles} />
    </View>
  );

  return (
    <SectionList
      sections={sections}
      keyExtractor={(item) => item.id}
      contentContainerStyle={styles.list}
      stickySectionHeadersEnabled={false}
      ListHeaderComponent={header}
      refreshControl={
        <RefreshControl refreshing={isRefetching} onRefresh={() => void refetch()} tintColor={colors.primary} />
      }
      renderSectionHeader={({ section }) => <SectionHeader title={section.title} />}
      ListEmptyComponent={
        <EmptyState
          title="Noch kein Training"
          body="Trag nach jedem Training ein, was ihr geübt habt und wie es lief — dann seht ihr hier, welches Kommando schon sitzt."
        />
      }
      renderItem={({ item }) => (
        <TrainingRow
          training={item}
          commandsById={commandsById}
          styles={styles}
          onPress={() => router.push(`/training/${item.id}`)}
        />
      )}
    />
  );
}

function StatsCard({ stats, styles }: { stats: TrainingStats; styles: Styles }) {
  return (
    <Card>
      <View style={styles.numbers}>
        <View style={styles.number}>
          <Text style={styles.numberValue}>{stats.week.count}×</Text>
          <Text style={styles.numberLabel}>diese Woche</Text>
        </View>
        <View style={styles.number}>
          <Text style={styles.numberValue}>{stats.week.minutes} min</Text>
          <Text style={styles.numberLabel}>geübt</Text>
        </View>
        <View style={styles.number}>
          <Text style={styles.numberValue}>
            {stats.streak} {stats.streak === 1 ? 'Tag' : 'Tage'}
          </Text>
          <Text style={styles.numberLabel}>am Stück</Text>
        </View>
      </View>
    </Card>
  );
}

function ProgressCard({ progress, styles }: { progress: CommandProgress[]; styles: Styles }) {
  return (
    <Card style={styles.progressCard}>
      <Text style={styles.progressTitle}>Wie sitzt es?</Text>
      {progress.length === 0 ? (
        <Text style={styles.hint}>Leg unter Kommandos an, worauf der Hund hört — dann steht hier, wie jedes sitzt.</Text>
      ) : (
        progress.map((entry) => (
          <View key={entry.command.id} style={styles.progressRow}>
            <Text style={styles.progressName} numberOfLines={1}>
              {entry.command.command}
            </Text>
            {entry.lastRating ? (
              <>
                <RatingBadge rating={entry.lastRating} />
                <Text style={styles.progressCount}>{entry.count}×</Text>
              </>
            ) : (
              <Text style={styles.never}>noch nie geübt</Text>
            )}
          </View>
        ))
      )}
    </Card>
  );
}

function TrainingRow({
  training,
  commandsById,
  styles,
  onPress,
}: {
  training: DogTrainingRow;
  commandsById: Map<string, DogCommandRow>;
  styles: Styles;
  onPress: () => void;
}) {
  const members = useMemberMap();
  const trainer = training.trained_by ? members[training.trained_by] : undefined;
  const title = training.duration_min
    ? `${formatClock(training.trained_at)}, ${training.duration_min} min`
    : formatClock(training.trained_at);

  return (
    <Card onPress={onPress} style={styles.rowCard}>
      <Avatar
        name={trainer?.display_name}
        color={trainer?.color}
        size={32}
        accessibilityLabel={trainer ? `Mit ${trainer.display_name}` : undefined}
      />
      <View style={styles.rowText}>
        <Text style={styles.rowTitle}>{title}</Text>
        {training.exercises.length > 0 ? (
          <View style={styles.rowBadges}>
            {training.exercises.map((exercise, i) => (
              <RatingBadge key={`${exercise.command_id ?? exercise.command}-${i}`} rating={exercise.rating} label={exerciseName(exercise, commandsById)} />
            ))}
          </View>
        ) : null}
        {training.note ? (
          <Text style={styles.rowNote} numberOfLines={1}>
            {training.note}
          </Text>
        ) : null}
      </View>
      <Ionicons name="chevron-forward" size={18} color={styles.rowNote.color} />
    </Card>
  );
}
