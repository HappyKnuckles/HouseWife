import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { ScrollView, Text, View } from 'react-native';

import { Avatar } from '../../components/Avatar';
import { Button } from '../../components/Button';
import { Card, EmptyState } from '../../components/Card';
import { ErrorState, LoadingState, Screen } from '../../components/Screen';
import { TextField } from '../../components/TextField';
import { useMemberMap } from '../../features/household/hooks';
import WalkMap from '../../features/walks/components/WalkMap';
import { dayLabel, formatClock, formatDistance, formatDuration, walkDay, walkSeconds } from '../../features/walks/format';
import { useDeleteWalk, useUpdateWalkNote, useWalk } from '../../features/walks/hooks';
import { Alert } from '../../lib/alert';
import { errorMessage } from '../../lib/errors';
import { formatDate } from '../../lib/format';
import { radius, spacing, typography } from '../../lib/theme';
import { useAppTheme, useThemedStyles } from '../../lib/theme-context';

const MAP_HEIGHT = 280;

/**
 * One walk: the route on a map, the numbers, the pee/poop pins and a note.
 * Opened from the history, and straight after "Beenden" — which is the moment
 * to write "hat an der Leine gezogen" while it's still true.
 */
export default function WalkDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const { colors } = useAppTheme();
  const members = useMemberMap();
  const styles = useThemedStyles((c) => ({
    content: { padding: spacing.lg, gap: spacing.md, paddingBottom: spacing.xxl * 2 },
    map: { height: MAP_HEIGHT, borderRadius: radius.lg, overflow: 'hidden' as const, backgroundColor: c.surfaceMuted },
    hero: { flexDirection: 'row' as const, alignItems: 'center' as const, gap: spacing.md },
    heroText: { flex: 1, gap: 2 },
    title: { ...typography.title, color: c.text },
    meta: { ...typography.caption, color: c.textMuted },
    grid: { flexDirection: 'row' as const, flexWrap: 'wrap' as const, rowGap: spacing.lg },
    cell: { width: '50%' as const, gap: 2 },
    value: { ...typography.heading, color: c.text },
    label: { ...typography.caption, color: c.textMuted },
    markerValue: { flexDirection: 'row' as const, alignItems: 'center' as const, gap: spacing.xs },
    noRoute: { ...typography.caption, color: c.textMuted, textAlign: 'center' as const },
    noteCard: { gap: spacing.sm },
  }));

  const { data: walk, isLoading, error } = useWalk(id);
  const updateNote = useUpdateWalkNote();
  const deleteWalk = useDeleteWalk();
  const [note, setNote] = useState('');

  useEffect(() => {
    setNote(walk?.note ?? '');
  }, [walk?.note]);

  if (isLoading) return <LoadingState label="Spaziergang wird geladen…" />;
  if (error) return <ErrorState error={error} />;
  if (!walk) {
    return (
      <Screen edges={[]}>
        <EmptyState title="Diesen Spaziergang gibt es nicht mehr" body="Er wurde vermutlich gerade gelöscht." />
      </Screen>
    );
  }

  const walker = walk.walked_by ? members[walk.walked_by] : undefined;
  const seconds = walkSeconds(walk.started_at, walk.ended_at);
  const pees = walk.markers.filter((m) => m.kind === 'pee').length;
  const poops = walk.markers.length - pees;
  const pace =
    walk.distance_m && walk.distance_m >= 200 ? formatDuration((seconds / walk.distance_m) * 1000) : null;
  const noteChanged = note.trim() !== (walk.note ?? '');

  async function saveNote() {
    try {
      await updateNote.mutateAsync({ id, note });
    } catch (err) {
      Alert.alert('Konnte nicht gespeichert werden', errorMessage(err));
    }
  }

  function confirmDelete() {
    Alert.alert('Spaziergang löschen?', 'Route, Dauer und Markierungen sind dann weg — für euch beide.', [
      { text: 'Abbrechen', style: 'cancel' },
      {
        text: 'Löschen',
        style: 'destructive',
        onPress: () =>
          void deleteWalk
            .mutateAsync(id)
            .then(() => router.back())
            .catch((err: unknown) => Alert.alert('Konnte nicht gelöscht werden', errorMessage(err))),
      },
    ]);
  }

  return (
    <Screen edges={[]}>
      <Stack.Screen options={{ title: `${dayLabel(walkDay(walk.started_at))}, ${formatClock(walk.started_at)}` }} />
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled" automaticallyAdjustKeyboardInsets>
        <View style={styles.map}>
          {walk.route.length > 0 || walk.markers.length > 0 ? (
            <WalkMap
              route={walk.route}
              markers={walk.markers}
              height={MAP_HEIGHT}
              lineColor={colors.primary}
              dom={{ style: { height: MAP_HEIGHT }, scrollEnabled: false }}
            />
          ) : (
            <EmptyState
              title="Keine Route"
              body="Das Handy hat während dieses Spaziergangs keinen brauchbaren Standort bekommen."
            />
          )}
        </View>

        <View style={styles.hero}>
          <Avatar name={walker?.display_name} color={walker?.color} size={40} />
          <View style={styles.heroText}>
            <Text style={styles.title}>{formatDuration(seconds)} unterwegs</Text>
            <Text style={styles.meta}>
              {walker ? `${walker.display_name} · ` : ''}
              {formatDate(new Date(walk.started_at), { weekday: 'long', day: 'numeric', month: 'long' })}
            </Text>
          </View>
        </View>

        <Card>
          <View style={styles.grid}>
            <Stat label="Start – Ende" value={walk.ended_at ? `${formatClock(walk.started_at)} – ${formatClock(walk.ended_at)}` : `seit ${formatClock(walk.started_at)}`} styles={styles} />
            <Stat label="Strecke" value={formatDistance(walk.distance_m)} styles={styles} />
            <Stat label="Tempo" value={pace ? `${pace} / km` : '–'} styles={styles} />
            <View style={styles.cell}>
              <View style={styles.markerValue}>
                <Ionicons name="water" size={16} color="#CA8A04" />
                <Text style={styles.value}>{pees}</Text>
                <MaterialCommunityIcons name="emoticon-poop" size={16} color="#92400E" style={{ marginLeft: spacing.sm }} />
                <Text style={styles.value}>{poops}</Text>
              </View>
              <Text style={styles.label}>Pipi · Kacka</Text>
            </View>
          </View>
        </Card>

        <Card style={styles.noteCard}>
          <TextField
            label="Notiz"
            value={note}
            onChangeText={setNote}
            placeholder="Wie war's? Hat gezogen, anderen Hund getroffen …"
            multiline
            maxLength={1000}
          />
          {noteChanged ? (
            <Button label="Notiz speichern" onPress={() => void saveNote()} loading={updateNote.isPending} />
          ) : null}
        </Card>

        <Button label="Spaziergang löschen" variant="ghost" onPress={confirmDelete} />
      </ScrollView>
    </Screen>
  );
}

function Stat({
  label,
  value,
  styles,
}: {
  label: string;
  value: string;
  styles: { cell: object; value: object; label: object };
}) {
  return (
    <View style={styles.cell}>
      <Text style={styles.value}>{value}</Text>
      <Text style={styles.label}>{label}</Text>
    </View>
  );
}
