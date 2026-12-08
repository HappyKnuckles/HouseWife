import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useEffect, useRef } from 'react';
import { RefreshControl, SectionList, Text, View } from 'react-native';
// Gesture-handler's Pressable, for the same reason as in components/Card.tsx.
import { Pressable } from 'react-native-gesture-handler';

import { Avatar } from '../../../components/Avatar';
import { Button } from '../../../components/Button';
import { Card, EmptyState, SectionHeader } from '../../../components/Card';
import { ErrorState, LoadingState } from '../../../components/Screen';
import { Alert } from '../../../lib/alert';
import { errorMessage } from '../../../lib/errors';
import { todayIso } from '../../../lib/format';
import { radius, spacing, type ThemeColors, typography } from '../../../lib/theme';
import { useAppTheme, useThemedStyles } from '../../../lib/theme-context';
import { useAuth } from '../../auth/AuthProvider';
import { useMemberMap } from '../../household/hooks';
import type { WalkSummary } from '../api';
import {
  dayLabel,
  formatClock,
  formatDistance,
  formatDuration,
  formatStopwatch,
  walkSeconds,
} from '../format';
import {
  useAddWalkMarker,
  useDiscardWalk,
  useFinishWalk,
  useLiveWalk,
  useNow,
  useStartWalk,
  useWalks,
  type LiveWalk,
} from '../hooks';
import { groupByDay, walkStats, type WalkStats } from '../stats';
import { LocationDeniedError } from '../tracker';

/**
 * Gassi — the walks half of the Hund tab.
 *
 * Top to bottom in the order the screen gets used: start (or the walk that is
 * running), how often the dog was out lately, then every walk by day.
 */
function walksStyles(c: ThemeColors) {
  return {
    list: { paddingBottom: spacing.xxl * 2 },
    top: { paddingHorizontal: spacing.lg, gap: spacing.md },

    live: { gap: spacing.md },
    liveHead: { flexDirection: 'row' as const, justifyContent: 'space-between' as const, alignItems: 'center' as const },
    liveLabel: { ...typography.micro, color: c.success, textTransform: 'uppercase' as const },
    liveSince: { ...typography.caption, color: c.textMuted },
    clock: { fontSize: 44, fontWeight: '700' as const, letterSpacing: -1, color: c.text, fontVariant: ['tabular-nums' as const] },
    liveMeta: { ...typography.body, color: c.textMuted },
    hint: {
      flexDirection: 'row' as const,
      gap: spacing.sm,
      alignItems: 'flex-start' as const,
      backgroundColor: c.warningSoft,
      borderRadius: radius.md,
      padding: spacing.md,
    },
    hintText: { ...typography.caption, color: c.text, flex: 1 },
    markerRow: { flexDirection: 'row' as const, gap: spacing.sm },
    markerButton: {
      flex: 1,
      flexDirection: 'row' as const,
      alignItems: 'center' as const,
      justifyContent: 'center' as const,
      gap: spacing.sm,
      minHeight: 52,
      borderRadius: radius.md,
      backgroundColor: c.surfaceMuted,
    },
    markerLabel: { ...typography.bodyStrong, color: c.text },
    markerCount: { ...typography.caption, color: c.textMuted },
    pressed: { opacity: 0.7 },
    actions: { flexDirection: 'row' as const, gap: spacing.md },
    flex: { flex: 1 },

    elsewhere: { flexDirection: 'row' as const, alignItems: 'center' as const, gap: spacing.md },
    elsewhereText: { ...typography.body, color: c.text, flex: 1 },

    statsCard: { gap: spacing.lg },
    numbers: { flexDirection: 'row' as const },
    number: { flex: 1, gap: 2 },
    numberValue: { ...typography.title, color: c.text },
    numberLabel: { ...typography.caption, color: c.textMuted },
    chart: { flexDirection: 'row' as const, gap: spacing.sm, height: 96 },
    barColumn: { flex: 1, alignItems: 'center' as const, gap: spacing.xs },
    barCount: { ...typography.micro, color: c.textMuted },
    barTrack: { width: '100%' as const, flex: 1, justifyContent: 'flex-end' as const },
    bar: { width: '100%' as const, borderRadius: radius.sm, backgroundColor: c.primarySoft, minHeight: 4 },
    barToday: { backgroundColor: c.primary },
    barDay: { ...typography.micro, color: c.textMuted },
    barDayToday: { color: c.text },
    footer: { flexDirection: 'row' as const, flexWrap: 'wrap' as const, alignItems: 'center' as const, gap: spacing.md },
    footerText: { ...typography.caption, color: c.textMuted },
    person: { flexDirection: 'row' as const, alignItems: 'center' as const, gap: spacing.xs },

    rowCard: { marginHorizontal: spacing.lg, marginBottom: spacing.sm, flexDirection: 'row' as const, alignItems: 'center' as const, gap: spacing.md, paddingVertical: spacing.md },
    rowText: { flex: 1, gap: 2 },
    rowTitle: { ...typography.bodyStrong, color: c.text },
    rowMeta: { ...typography.caption, color: c.textMuted },
    rowNote: { ...typography.caption, color: c.textFaint, fontStyle: 'italic' as const },
    rowMarkers: { flexDirection: 'row' as const, gap: spacing.sm, alignItems: 'center' as const },
    rowMarker: { flexDirection: 'row' as const, alignItems: 'center' as const, gap: 2 },
  };
}

const PEE_COLOR = '#CA8A04';
const POOP_COLOR = '#92400E';

interface WalksPanelProps {
  /**
   * Start a walk as soon as the panel is ready — set when the app was opened
   * from the "Gassi starten" widget (WalkStartWidget.tsx). Ignored when a walk
   * is already running on this phone.
   */
  autoStart?: boolean;
  /** Called once autoStart has been acted on, so the caller can clear it. */
  onAutoStartHandled?: () => void;
}

export function WalksPanel({ autoStart = false, onAutoStartHandled }: WalksPanelProps = {}) {
  const { colors } = useAppTheme();
  const styles = useThemedStyles(walksStyles);
  const router = useRouter();
  const { profile } = useAuth();
  const members = useMemberMap();

  const { data: walks, isLoading, isRefetching, refetch, error } = useWalks();
  const { live, loaded } = useLiveWalk();
  const startWalk = useStartWalk();
  const finishWalk = useFinishWalk();
  const discardWalk = useDiscardWalk();

  async function start() {
    try {
      await startWalk.mutateAsync();
    } catch (err) {
      Alert.alert(
        err instanceof LocationDeniedError ? 'Standort nicht freigegeben' : 'Konnte nicht starten',
        errorMessage(err),
      );
    }
  }

  // The widget's tap. Waits for the live walk to be read from the device, so a
  // walk already running is never started twice; the ref keeps a re-render
  // before the caller clears the flag from starting another.
  const autoStarted = useRef(false);
  useEffect(() => {
    if (!autoStart) {
      autoStarted.current = false;
      return;
    }
    if (!loaded || autoStarted.current) return;
    autoStarted.current = true;
    onAutoStartHandled?.();
    if (!live && !startWalk.isPending) void start();
    // start/startWalk are fresh every render; the flags above are what matter.
  }, [autoStart, loaded, live]);

  if (isLoading || !loaded) return <LoadingState label="Spaziergänge werden geladen…" />;
  if (error) return <ErrorState error={error} />;

  const list = walks ?? [];
  const stats = walkStats(list);
  const sections = groupByDay(list).map((group) => ({ title: dayLabel(group.day), data: group.walks }));
  // Running walks this phone isn't recording: the partner's, or one started on another device.
  const runningElsewhere = list.filter((walk) => !walk.ended_at && walk.id !== live?.walk.id);

  async function finish() {
    try {
      const id = await finishWalk.mutateAsync();
      if (id) router.push(`/gassi/${id}`);
    } catch (err) {
      Alert.alert(
        'Konnte nicht gespeichert werden',
        `${errorMessage(err)}\n\nDie Route läuft weiter mit — tipp einfach nochmal auf „Beenden“, sobald du Netz hast.`,
      );
    }
  }

  function discard() {
    Alert.alert('Spaziergang verwerfen?', 'Die bisher aufgezeichnete Route geht verloren.', [
      { text: 'Weiter gehen', style: 'cancel' },
      { text: 'Verwerfen', style: 'destructive', onPress: () => void discardWalk.mutateAsync() },
    ]);
  }

  const header = (
    <View style={styles.top}>
      {live ? (
        <LiveCard
          live={live}
          styles={styles}
          finishing={finishWalk.isPending}
          onFinish={() => void finish()}
          onDiscard={discard}
        />
      ) : (
        <Button
          label="Spaziergang starten"
          size="lg"
          onPress={() => void start()}
          loading={startWalk.isPending}
          icon={<Ionicons name="walk" size={20} color={colors.textInverse} />}
        />
      )}

      {runningElsewhere.map((walk) => {
        const walker = walk.walked_by ? members[walk.walked_by] : undefined;
        const mine = walk.walked_by === profile?.id;
        return (
          <Card key={walk.id} style={styles.elsewhere}>
            <Avatar name={walker?.display_name} color={walker?.color} size={32} />
            <Text style={styles.elsewhereText}>
              {mine
                ? `Läuft auf einem anderen Gerät, seit ${formatClock(walk.started_at)}`
                : `${walker?.display_name ?? 'Jemand'} ist seit ${formatClock(walk.started_at)} unterwegs`}
            </Text>
          </Card>
        );
      })}

      <StatsCard stats={stats} styles={styles} />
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
          title="Noch keine Spaziergänge"
          body="Tipp auf „Spaziergang starten“, wenn ihr losgeht — die Route, die Dauer und wie oft der Hund draußen war, landen dann hier."
        />
      }
      renderItem={({ item }) => (
        <WalkRow walk={item} styles={styles} onPress={() => router.push(`/gassi/${item.id}`)} />
      )}
    />
  );
}

type Styles = ReturnType<typeof walksStyles>;

function LiveCard({
  live,
  styles,
  finishing,
  onFinish,
  onDiscard,
}: {
  live: LiveWalk;
  styles: Styles;
  finishing: boolean;
  onFinish: () => void;
  onDiscard: () => void;
}) {
  const { colors } = useAppTheme();
  const now = useNow(true);
  const addMarker = useAddWalkMarker();
  const pees = live.markers.filter((m) => m.kind === 'pee').length;
  const poops = live.markers.length - pees;

  async function mark(kind: 'pee' | 'poop') {
    try {
      await addMarker.mutateAsync(kind);
    } catch (err) {
      Alert.alert('Konnte nicht markiert werden', errorMessage(err));
    }
  }

  return (
    <Card style={styles.live}>
      <View style={styles.liveHead}>
        <Text style={styles.liveLabel}>Unterwegs</Text>
        <Text style={styles.liveSince}>seit {formatClock(live.walk.startedAt)}</Text>
      </View>
      <View>
        <Text style={styles.clock}>{formatStopwatch(walkSeconds(live.walk.startedAt, null, now))}</Text>
        <Text style={styles.liveMeta}>
          {live.points < 2 ? 'Warte auf GPS …' : formatDistance(live.distance)}
        </Text>
      </View>

      {live.walk.mode === 'foreground' ? (
        <View style={styles.hint}>
          <Ionicons name="phone-portrait-outline" size={16} color={colors.warning} />
          <Text style={styles.hintText}>
            Die Route wird nur aufgezeichnet, solange die App offen ist. Für die Hosentasche den Standort in den
            Einstellungen auf „Immer“ stellen.
          </Text>
        </View>
      ) : null}

      <View style={styles.markerRow}>
        <Pressable
          onPress={() => void mark('pee')}
          style={({ pressed }) => [styles.markerButton, pressed && styles.pressed]}
          accessibilityRole="button"
          accessibilityLabel={`Pipi markieren, bisher ${pees}`}
        >
          <Ionicons name="water" size={20} color={PEE_COLOR} />
          <Text style={styles.markerLabel}>Pipi</Text>
          {pees > 0 ? <Text style={styles.markerCount}>{pees}×</Text> : null}
        </Pressable>
        <Pressable
          onPress={() => void mark('poop')}
          style={({ pressed }) => [styles.markerButton, pressed && styles.pressed]}
          accessibilityRole="button"
          accessibilityLabel={`Kacka markieren, bisher ${poops}`}
        >
          <MaterialCommunityIcons name="emoticon-poop" size={20} color={POOP_COLOR} />
          <Text style={styles.markerLabel}>Kacka</Text>
          {poops > 0 ? <Text style={styles.markerCount}>{poops}×</Text> : null}
        </Pressable>
      </View>

      <View style={styles.actions}>
        <Button label="Verwerfen" variant="secondary" onPress={onDiscard} style={styles.flex} />
        <Button label="Beenden" onPress={onFinish} loading={finishing} style={styles.flex} />
      </View>
    </Card>
  );
}

const WEEKDAY_LETTERS = ['So', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa'];

function StatsCard({ stats, styles }: { stats: WalkStats; styles: Styles }) {
  const members = useMemberMap();
  const today = todayIso();
  const max = Math.max(1, ...stats.days.map((d) => d.count));
  const walkers = Object.entries(stats.byWalker).sort(([, a], [, b]) => b - a);

  return (
    <Card style={styles.statsCard}>
      <View style={styles.numbers}>
        <View style={styles.number}>
          <Text style={styles.numberValue}>{stats.today.count}×</Text>
          <Text style={styles.numberLabel}>heute draußen</Text>
        </View>
        <View style={styles.number}>
          <Text style={styles.numberValue}>{formatDuration(stats.today.seconds)}</Text>
          <Text style={styles.numberLabel}>Dauer heute</Text>
        </View>
        <View style={styles.number}>
          <Text style={styles.numberValue}>{formatDistance(stats.today.distance)}</Text>
          <Text style={styles.numberLabel}>Strecke heute</Text>
        </View>
      </View>

      <View style={styles.chart} accessibilityLabel="Spaziergänge pro Tag, letzte 7 Tage">
        {stats.days.map((day) => {
          const isToday = day.day === today;
          const [y, m, d] = day.day.split('-').map(Number);
          return (
            <View key={day.day} style={styles.barColumn}>
              <Text style={styles.barCount}>{day.count || ''}</Text>
              <View style={styles.barTrack}>
                <View
                  style={[
                    styles.bar,
                    isToday && styles.barToday,
                    { height: `${(day.count / max) * 100}%` as const },
                  ]}
                />
              </View>
              <Text style={[styles.barDay, isToday && styles.barDayToday]}>
                {WEEKDAY_LETTERS[new Date(y, m - 1, d).getDay()]}
              </Text>
            </View>
          );
        })}
      </View>

      <View style={styles.footer}>
        <Text style={styles.footerText}>
          Ø {stats.averagePerDay.toLocaleString('de-DE', { maximumFractionDigits: 1 })} pro Tag
          {stats.averageSeconds ? ` · Ø ${formatDuration(stats.averageSeconds)}` : ''}
        </Text>
        {walkers.map(([id, count]) => (
          <View key={id || 'former'} style={styles.person}>
            <Avatar name={members[id]?.display_name} color={members[id]?.color} size={20} />
            <Text style={styles.footerText}>{count}×</Text>
          </View>
        ))}
      </View>
    </Card>
  );
}

function WalkRow({ walk, styles, onPress }: { walk: WalkSummary; styles: Styles; onPress: () => void }) {
  const members = useMemberMap();
  const walker = walk.walked_by ? members[walk.walked_by] : undefined;
  const pees = walk.markers.filter((m) => m.kind === 'pee').length;
  const poops = walk.markers.length - pees;

  return (
    <Card onPress={onPress} style={styles.rowCard}>
      <Avatar
        name={walker?.display_name}
        color={walker?.color}
        size={32}
        accessibilityLabel={walker ? `Mit ${walker.display_name}` : undefined}
      />
      <View style={styles.rowText}>
        <Text style={styles.rowTitle}>
          {formatClock(walk.started_at)}–{formatClock(walk.ended_at!)} · {formatDuration(walkSeconds(walk.started_at, walk.ended_at))}
        </Text>
        <View style={styles.rowMarkers}>
          <Text style={styles.rowMeta}>{formatDistance(walk.distance_m)}</Text>
          {pees > 0 ? (
            <View style={styles.rowMarker}>
              <Ionicons name="water" size={13} color={PEE_COLOR} />
              <Text style={styles.rowMeta}>{pees}</Text>
            </View>
          ) : null}
          {poops > 0 ? (
            <View style={styles.rowMarker}>
              <MaterialCommunityIcons name="emoticon-poop" size={13} color={POOP_COLOR} />
              <Text style={styles.rowMeta}>{poops}</Text>
            </View>
          ) : null}
        </View>
        {walk.note ? (
          <Text style={styles.rowNote} numberOfLines={1}>
            {walk.note}
          </Text>
        ) : null}
      </View>
      <Ionicons name="chevron-forward" size={18} color={styles.rowNote.color} />
    </Card>
  );
}
