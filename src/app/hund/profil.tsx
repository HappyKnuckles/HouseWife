import { Ionicons } from '@expo/vector-icons';
import { Stack, useRouter } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';

import { Button } from '../../components/Button';
import { Card, EmptyState } from '../../components/Card';
import { ErrorState, LoadingState, Screen } from '../../components/Screen';
import { WeightChart } from '../../features/dog-profile/components/WeightChart';
import { useDog, useDogWeights } from '../../features/dog-profile/hooks';
import {
  ageLabel,
  formatCm,
  formatKg,
  latestWeight,
  portionLabel,
  totalGramsPerDay,
  weightChange,
} from '../../features/dog-profile/profile';
import { formatDate } from '../../lib/format';
import { spacing, type ThemeColors, typography } from '../../lib/theme';
import { useAppTheme, useThemedStyles } from '../../lib/theme-context';

const HISTORY_PREVIEW = 5;

function profileStyles(c: ThemeColors) {
  return {
    content: { padding: spacing.lg, gap: spacing.md, paddingBottom: spacing.xxl * 2 },
    card: { gap: spacing.sm },
    title: { ...typography.heading, color: c.text },
    headline: { flexDirection: 'row' as const, alignItems: 'baseline' as const, gap: spacing.sm, flexWrap: 'wrap' as const },
    big: { ...typography.title, color: c.text },
    change: { ...typography.caption, color: c.textMuted },
    hint: { ...typography.caption, color: c.textMuted },
    row: {
      flexDirection: 'row' as const,
      justifyContent: 'space-between' as const,
      alignItems: 'center' as const,
      paddingVertical: spacing.xs + 2,
      gap: spacing.md,
    },
    key: { ...typography.body, color: c.textMuted },
    value: { ...typography.body, color: c.text, flexShrink: 1, textAlign: 'right' as const },
    empty: { ...typography.body, color: c.textFaint },
    historyRow: { flexDirection: 'row' as const, alignItems: 'center' as const, gap: spacing.sm, paddingVertical: spacing.xs + 2 },
    historyDate: { ...typography.body, color: c.textMuted, flex: 1 },
    historyKg: { ...typography.bodyStrong, color: c.text },
    history: { borderTopWidth: 1, borderTopColor: c.border, marginTop: spacing.xs },
    pressed: { opacity: 0.6 },
  };
}

type Styles = ReturnType<typeof profileStyles>;

function Row({ label, value, styles }: { label: string; value: string | null; styles: Styles }) {
  return (
    <View style={styles.row}>
      <Text style={styles.key}>{label}</Text>
      <Text style={value ? styles.value : styles.empty} numberOfLines={2}>
        {value ?? '–'}
      </Text>
    </View>
  );
}

/** The dog: weight over time, food, and the facts. Tapping Futter or Steckbrief edits them. */
export default function DogProfileScreen() {
  const { colors } = useAppTheme();
  const styles = useThemedStyles(profileStyles);
  const router = useRouter();
  const { data: dog, isLoading, error } = useDog();
  const { data: weights } = useDogWeights();
  const [allWeights, setAllWeights] = useState(false);

  if (isLoading) return <LoadingState label="Profil wird geladen…" />;
  if (error) return <ErrorState error={error} />;

  if (!dog) {
    return (
      <Screen edges={[]}>
        <ScrollView contentContainerStyle={styles.content}>
          <EmptyState title="Noch kein Hundeprofil" body="Name, Rasse, Größe, Futter — und sein Gewicht über die Zeit." />
          <Button label="Profil anlegen" onPress={() => router.push('/hund/bearbeiten')} />
        </ScrollView>
      </Screen>
    );
  }

  const list = weights ?? [];
  const latest = latestWeight(list);
  const change = weightChange(list);
  const totalGrams = totalGramsPerDay(dog.foods);
  // Newest first; the latest five unless asked for all — a puppy weighed weekly fills this fast.
  const history = [...list].reverse();
  const shown = allWeights ? history : history.slice(0, HISTORY_PREVIEW);

  return (
    <Screen edges={[]}>
      <Stack.Screen options={{ title: dog.name }} />
      <ScrollView contentContainerStyle={styles.content}>
        <Card style={styles.card}>
          <Text style={styles.title}>Gewicht</Text>
          {latest ? (
            <>
              <View style={styles.headline}>
                <Text style={styles.big}>{formatKg(latest.weight_kg)}</Text>
                <Text style={styles.change}>
                  {change
                    ? `${change.kg >= 0 ? '+' : '−'}${formatKg(Math.abs(change.kg))} seit ${formatDate(change.since)}`
                    : `am ${formatDate(latest.weighed_on)}`}
                </Text>
              </View>
              <WeightChart weights={list} />
            </>
          ) : (
            <Text style={styles.hint}>Trag ein, was er wiegt — mit jedem Wiegen wächst hier die Kurve.</Text>
          )}
          <Button
            label="Gewicht eintragen"
            onPress={() => router.push('/hund/gewicht')}
            icon={<Ionicons name="add" size={20} color={colors.textInverse} />}
          />
          {list.length > 0 ? (
            <View style={styles.history}>
              {shown.map((w) => (
                <Pressable
                  key={w.id}
                  onPress={() => router.push(`/hund/gewicht?id=${w.id}`)}
                  style={({ pressed }) => [styles.historyRow, pressed && styles.pressed]}
                  accessibilityRole="button"
                  accessibilityLabel={`${formatDate(w.weighed_on)}: ${formatKg(w.weight_kg)} bearbeiten`}
                >
                  <Text style={styles.historyDate}>{formatDate(w.weighed_on)}</Text>
                  <Text style={styles.historyKg}>{formatKg(w.weight_kg)}</Text>
                  <Ionicons name="chevron-forward" size={16} color={colors.textFaint} />
                </Pressable>
              ))}
              {history.length > HISTORY_PREVIEW ? (
                <Button
                  label={allWeights ? 'Weniger anzeigen' : `Alle ${history.length} anzeigen`}
                  variant="ghost"
                  onPress={() => setAllWeights((v) => !v)}
                />
              ) : null}
            </View>
          ) : null}
        </Card>

        <Card style={styles.card} onPress={() => router.push('/hund/bearbeiten')}>
          <Text style={styles.title}>Futter</Text>
          {dog.foods.length === 0 ? (
            <Text style={styles.empty}>Noch kein Futter eingetragen</Text>
          ) : (
            dog.foods.map((food, i) => <Row key={i} label={food.name} value={portionLabel(food)} styles={styles} />)
          )}
          {dog.foods.length > 1 && totalGrams !== null ? (
            <Row label="Zusammen" value={`${totalGrams} g pro Tag`} styles={styles} />
          ) : null}
        </Card>

        <Card style={styles.card} onPress={() => router.push('/hund/bearbeiten')}>
          <Text style={styles.title}>Steckbrief</Text>
          <Row label="Rasse" value={dog.breed} styles={styles} />
          <Row label="Geboren" value={dog.born_on ? `${formatDate(dog.born_on)} (${ageLabel(dog.born_on)})` : null} styles={styles} />
          <Row label="Größe" value={dog.height_cm ? `${formatCm(dog.height_cm)} Schulterhöhe` : null} styles={styles} />
        </Card>
      </ScrollView>
    </Screen>
  );
}
