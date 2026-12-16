import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { Text, View } from 'react-native';

import { Card } from '../../../components/Card';
import { spacing, type ThemeColors, typography } from '../../../lib/theme';
import { useAppTheme, useThemedStyles } from '../../../lib/theme-context';
import { useDog, useDogWeights } from '../hooks';
import { dogSummary, latestWeight } from '../profile';

function cardStyles(c: ThemeColors) {
  return {
    card: { flexDirection: 'row' as const, alignItems: 'center' as const, gap: spacing.md, paddingVertical: spacing.md },
    pic: {
      width: 44,
      height: 44,
      borderRadius: 22,
      backgroundColor: c.warningSoft,
      alignItems: 'center' as const,
      justifyContent: 'center' as const,
    },
    picText: { ...typography.heading, color: c.warning },
    text: { flex: 1, gap: 2 },
    name: { ...typography.heading, color: c.text },
    summary: { ...typography.caption, color: c.textMuted },
  };
}

/** Top of the Hund tab: who the dog is, at a glance. Opens the profile. */
export function DogProfileCard() {
  const { colors } = useAppTheme();
  const styles = useThemedStyles(cardStyles);
  const router = useRouter();
  const { data: dog, isLoading } = useDog();
  const { data: weights } = useDogWeights();

  if (isLoading) return null;

  return (
    <Card onPress={() => router.push(dog ? '/hund/profil' : '/hund/bearbeiten')} style={styles.card}>
      <View style={styles.pic}>
        {dog ? (
          <Text style={styles.picText}>{dog.name.trim().charAt(0).toUpperCase()}</Text>
        ) : (
          <Ionicons name="paw-outline" size={22} color={colors.warning} />
        )}
      </View>
      <View style={styles.text}>
        <Text style={styles.name} numberOfLines={1}>
          {dog ? dog.name : 'Hundeprofil anlegen'}
        </Text>
        <Text style={styles.summary} numberOfLines={1}>
          {dog
            ? dogSummary(dog, latestWeight(weights ?? [])) || 'Rasse, Alter und Gewicht eintragen'
            : 'Name, Rasse, Gewicht und Futter an einem Ort'}
        </Text>
      </View>
      <Ionicons name="chevron-forward" size={18} color={colors.textFaint} />
    </Card>
  );
}
