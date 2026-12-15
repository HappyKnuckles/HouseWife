import { useRouter } from 'expo-router';
import { useState } from 'react';
import { ScrollView, Text, View } from 'react-native';

import { Button } from '../../components/Button';
import { Card } from '../../components/Card';
import { ErrorState, LoadingState, Screen } from '../../components/Screen';
import { Chip } from '../../components/Segmented';
import { TextField } from '../../components/TextField';
import { useDog, useSaveDog } from '../../features/dog-profile/hooks';
import { parseDecimal } from '../../features/dog-profile/profile';
import { Alert } from '../../lib/alert';
import type { DogRow } from '../../lib/database.types';
import { errorMessage } from '../../lib/errors';
import { formatDate, parseGermanDate, todayIso } from '../../lib/format';
import { spacing, type ThemeColors, typography } from '../../lib/theme';
import { useThemedStyles } from '../../lib/theme-context';

const MEAL_CHOICES = [1, 2, 3, 4];

function formStyles(c: ThemeColors) {
  return {
    content: { padding: spacing.lg, gap: spacing.md, paddingBottom: spacing.xxl * 2 },
    card: { gap: spacing.md },
    title: { ...typography.heading, color: c.text },
    label: { ...typography.captionStrong, color: c.textMuted },
    hint: { ...typography.caption, color: c.textMuted },
    chipRow: { flexDirection: 'row' as const, flexWrap: 'wrap' as const, gap: spacing.sm },
  };
}

const numberText = (n: number | null | undefined) => (n == null ? '' : String(n).replace('.', ','));
const wholeNumber = (input: string, max: number): number | null | 'invalid' => {
  if (input.trim() === '') return null;
  const n = Number(input.trim());
  return Number.isInteger(n) && n >= 1 && n <= max ? n : 'invalid';
};

/** Anlegen and bearbeiten in one: the profile is one row per household, saved as an upsert. */
export default function EditDogScreen() {
  const { data: dog, isLoading, error } = useDog();
  if (isLoading) return <LoadingState label="Profil wird geladen…" />;
  if (error) return <ErrorState error={error} />;
  return <DogForm dog={dog ?? null} />;
}

function DogForm({ dog }: { dog: DogRow | null }) {
  const styles = useThemedStyles(formStyles);
  const router = useRouter();
  const saveDog = useSaveDog();

  const [name, setName] = useState(dog?.name ?? '');
  const [breed, setBreed] = useState(dog?.breed ?? '');
  const [born, setBorn] = useState(dog?.born_on ? formatDate(dog.born_on) : '');
  const [height, setHeight] = useState(numberText(dog?.height_cm));
  const [food, setFood] = useState(dog?.food ?? '');
  const [grams, setGrams] = useState(numberText(dog?.food_grams_per_day));
  const [meals, setMeals] = useState(numberText(dog?.meals_per_day));

  const bornOn = born.trim() ? parseGermanDate(born) : null;
  const bornInvalid = born.trim() !== '' && (bornOn === null || bornOn > todayIso());
  const heightCm = height.trim() ? parseDecimal(height) : null;
  const heightInvalid = height.trim() !== '' && (heightCm === null || heightCm < 5 || heightCm > 120);
  const gramsPerDay = wholeNumber(grams, 5000);
  const mealsPerDay = wholeNumber(meals, 10);
  const valid =
    name.trim().length > 0 && !bornInvalid && !heightInvalid && gramsPerDay !== 'invalid' && mealsPerDay !== 'invalid';

  async function save() {
    if (!valid) return;
    try {
      await saveDog.mutateAsync({
        name,
        breed,
        bornOn,
        heightCm,
        food,
        foodGramsPerDay: gramsPerDay,
        mealsPerDay,
      });
      router.back();
    } catch (err) {
      Alert.alert('Konnte nicht gespeichert werden', errorMessage(err));
    }
  }

  return (
    <Screen edges={[]}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled" automaticallyAdjustKeyboardInsets>
        <Card style={styles.card}>
          <Text style={styles.title}>Steckbrief</Text>
          <TextField label="Name" value={name} onChangeText={setName} placeholder="Bruno" maxLength={60} autoFocus={!dog} />
          <TextField label="Rasse (optional)" value={breed} onChangeText={setBreed} placeholder="Malinois" maxLength={60} />
          <TextField
            label="Geboren (optional)"
            value={born}
            onChangeText={setBorn}
            placeholder="TT.MM.JJJJ"
            keyboardType="numbers-and-punctuation"
            error={bornInvalid ? 'Bitte als TT.MM.JJJJ eingeben, nicht in der Zukunft.' : null}
          />
          <TextField
            label="Schulterhöhe in cm (optional)"
            value={height}
            onChangeText={setHeight}
            placeholder="52"
            keyboardType="decimal-pad"
            error={heightInvalid ? 'Zwischen 5 und 120 cm.' : null}
          />
        </Card>

        <Card style={styles.card}>
          <Text style={styles.title}>Futter</Text>
          <TextField label="Sorte (optional)" value={food} onChangeText={setFood} placeholder="Wolfsblut Puppy" maxLength={100} />
          <TextField
            label="Gramm pro Tag (optional)"
            value={grams}
            onChangeText={setGrams}
            placeholder="320"
            keyboardType="number-pad"
            error={gramsPerDay === 'invalid' ? 'Eine ganze Zahl bis 5000.' : null}
          />
          <Text style={styles.label}>Mahlzeiten pro Tag</Text>
          <View style={styles.chipRow}>
            {MEAL_CHOICES.map((n) => (
              <Chip
                key={n}
                label={`${n}×`}
                active={mealsPerDay === n}
                onPress={() => setMeals(mealsPerDay === n ? '' : String(n))}
              />
            ))}
          </View>
          {typeof gramsPerDay === 'number' && typeof mealsPerDay === 'number' ? (
            <Text style={styles.hint}>
              Das sind {Math.round(gramsPerDay / mealsPerDay)} g pro Mahlzeit.
            </Text>
          ) : null}
        </Card>

        <Button label={dog ? 'Änderungen speichern' : 'Profil anlegen'} onPress={() => void save()} disabled={!valid} loading={saveDog.isPending} />
      </ScrollView>
    </Screen>
  );
}
