import { Text } from 'react-native';

import type { TrainingRating } from '../../../lib/database.types';
import { radius, spacing, type ThemeColors, typography } from '../../../lib/theme';
import { useAppTheme, useThemedStyles } from '../../../lib/theme-context';
import { RATING_LABELS } from '../stats';

/**
 * Green, amber, red — the app's fixed status colours rather than the accent,
 * for the same reason as Überfällig: "klappt nicht" has to read as a problem
 * whatever accent someone picked.
 */
export function ratingColors(c: ThemeColors): Record<TrainingRating, { fg: string; bg: string }> {
  return {
    good: { fg: c.success, bg: c.successSoft },
    shaky: { fg: c.warning, bg: c.warningSoft },
    bad: { fg: c.danger, bg: c.overdueSoft },
  };
}

/** A small coloured pill: a rating, or the command it belongs to coloured by that rating. */
export function RatingBadge({ rating, label }: { rating: TrainingRating; label?: string }) {
  const { colors } = useAppTheme();
  const styles = useThemedStyles(() => ({
    badge: {
      ...typography.caption,
      paddingHorizontal: spacing.sm,
      paddingVertical: 2,
      borderRadius: radius.pill,
      overflow: 'hidden' as const,
    },
  }));
  const tone = ratingColors(colors)[rating];

  return (
    <Text style={[styles.badge, { color: tone.fg, backgroundColor: tone.bg }]}>{label ?? RATING_LABELS[rating]}</Text>
  );
}
