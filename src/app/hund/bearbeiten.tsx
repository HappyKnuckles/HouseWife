import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useRef, useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';

import { Button } from '../../components/Button';
import { Card } from '../../components/Card';
import { ErrorState, LoadingState, Screen } from '../../components/Screen';
import { Chip } from '../../components/Segmented';
import { TextField } from '../../components/TextField';
import { useDog, useSaveDog } from '../../features/dog-profile/hooks';
import { parseDecimal, totalGramsPerDay } from '../../features/dog-profile/profile';
import { Alert } from '../../lib/alert';
import type { DogFood, DogRow } from '../../lib/database.types';
import { errorMessage } from '../../lib/errors';
import { formatDate, parseGermanDate, todayIso } from '../../lib/format';
import { spacing, type ThemeColors, typography } from '../../lib/theme';
import { useAppTheme, useThemedStyles } from '../../lib/theme-context';

const MEAL_CHOICES = [1, 2, 3, 4, 5];
const MAX_FOODS = 20;

/** One food as the form holds it: text as typed, plus a key that survives removing the one above. */
type FoodDraft = { key: number; name: string; meals: number; grams: string };

function formStyles(c: ThemeColors) {
  return {
    content: { padding: spacing.lg, gap: spacing.md, paddingBottom: spacing.xxl * 2 },
    card: { gap: spacing.md },
    title: { ...typography.heading, color: c.text },
    label: { ...typography.captionStrong, color: c.textMuted },
    hint: { ...typography.caption, color: c.textMuted },
    chipRow: { flexDirection: 'row' as const, flexWrap: 'wrap' as const, gap: spacing.sm },
    food: { gap: spacing.sm, paddingTop: spacing.md, borderTopWidth: 1, borderTopColor: c.border },
    foodHeader: { flexDirection: 'row' as const, alignItems: 'center' as const, justifyContent: 'space-between' as const },
    foodTitle: { ...typography.bodyStrong, color: c.text },
    pressed: { opacity: 0.6 },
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
  const { colors } = useAppTheme();
  const styles = useThemedStyles(formStyles);
  const router = useRouter();
  const saveDog = useSaveDog();

  const [name, setName] = useState(dog?.name ?? '');
  const [breed, setBreed] = useState(dog?.breed ?? '');
  const [born, setBorn] = useState(dog?.born_on ? formatDate(dog.born_on) : '');
  const [height, setHeight] = useState(numberText(dog?.height_cm));
  const nextKey = useRef(0);
  const draft = (food?: DogFood): FoodDraft => ({
    key: nextKey.current++,
    name: food?.name ?? '',
    meals: food?.meals_per_day ?? 2,
    grams: numberText(food?.grams_per_meal),
  });
  const [foods, setFoods] = useState<FoodDraft[]>(() => (dog?.foods ?? []).map(draft));
  const updateFood = (key: number, patch: Partial<FoodDraft>) =>
    setFoods((list) => list.map((f) => (f.key === key ? { ...f, ...patch } : f)));

  const bornOn = born.trim() ? parseGermanDate(born) : null;
  const bornInvalid = born.trim() !== '' && (bornOn === null || bornOn > todayIso());
  const heightCm = height.trim() ? parseDecimal(height) : null;
  const heightInvalid = height.trim() !== '' && (heightCm === null || heightCm < 5 || heightCm > 120);
  const parsedFoods = foods.map((f) => ({ ...f, gramsPerMeal: wholeNumber(f.grams, 5000) }));
  const foodsValid = parsedFoods.every((f) => f.name.trim().length > 0 && f.gramsPerMeal !== 'invalid');
  const foodsToSave: DogFood[] = parsedFoods.map((f) => ({
    name: f.name,
    meals_per_day: f.meals,
    grams_per_meal: f.gramsPerMeal === 'invalid' ? null : f.gramsPerMeal,
  }));
  const total = totalGramsPerDay(foodsToSave);
  const valid = name.trim().length > 0 && !bornInvalid && !heightInvalid && foodsValid;

  async function save() {
    if (!valid) return;
    try {
      await saveDog.mutateAsync({
        name,
        breed,
        bornOn,
        heightCm,
        foods: foodsToSave,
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
          {foods.length === 0 ? (
            <Text style={styles.hint}>Trockenfutter, Nassfutter, Kauartikel — jedes mit eigener Portion.</Text>
          ) : null}
          {parsedFoods.map((f, i) => (
            <View key={f.key} style={styles.food}>
              <View style={styles.foodHeader}>
                <Text style={styles.foodTitle}>Futter {i + 1}</Text>
                <Pressable
                  onPress={() => setFoods((list) => list.filter((x) => x.key !== f.key))}
                  hitSlop={10}
                  style={({ pressed }) => pressed && styles.pressed}
                  accessibilityRole="button"
                  accessibilityLabel={`${f.name.trim() || `Futter ${i + 1}`} entfernen`}
                >
                  <Ionicons name="trash-outline" size={20} color={colors.danger} />
                </Pressable>
              </View>
              <TextField
                label="Sorte"
                value={f.name}
                onChangeText={(text) => updateFood(f.key, { name: text })}
                placeholder={i === 0 ? 'Wolfsblut Puppy' : 'Nassfutter'}
                maxLength={100}
              />
              <Text style={styles.label}>Wie oft am Tag</Text>
              <View style={styles.chipRow}>
                {MEAL_CHOICES.map((n) => (
                  <Chip key={n} label={`${n}×`} active={f.meals === n} onPress={() => updateFood(f.key, { meals: n })} />
                ))}
              </View>
              <TextField
                label="Gramm pro Mal (optional)"
                value={f.grams}
                onChangeText={(text) => updateFood(f.key, { grams: text })}
                placeholder="120"
                keyboardType="number-pad"
                error={f.gramsPerMeal === 'invalid' ? 'Eine ganze Zahl bis 5000.' : null}
              />
              {typeof f.gramsPerMeal === 'number' ? (
                <Text style={styles.hint}>
                  {f.meals}× {f.gramsPerMeal} g = {f.meals * f.gramsPerMeal} g pro Tag
                </Text>
              ) : null}
            </View>
          ))}
          {foods.length > 1 && total !== null ? (
            <Text style={styles.label}>Zusammen {total} g pro Tag</Text>
          ) : null}
          {foods.length < MAX_FOODS ? (
            <Button
              label="Futter hinzufügen"
              variant="secondary"
              onPress={() => setFoods((list) => [...list, draft()])}
              icon={<Ionicons name="add" size={20} color={colors.text} />}
            />
          ) : null}
        </Card>

        <Button label={dog ? 'Änderungen speichern' : 'Profil anlegen'} onPress={() => void save()} disabled={!valid} loading={saveDog.isPending} />
      </ScrollView>
    </Screen>
  );
}
