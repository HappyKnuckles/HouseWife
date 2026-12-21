import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import * as Linking from 'expo-linking';
import * as Notifications from 'expo-notifications';
import { DarkTheme, DefaultTheme, Stack, ThemeProvider, useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import * as SystemUI from 'expo-system-ui';
import { useEffect, useMemo, useRef, useState } from 'react';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { Platform, StyleSheet, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { LoadingState } from '../components/Screen';
import { AuthProvider, useAuth } from '../features/auth/AuthProvider';
// Defines the background location task for walks. It has to happen at module
// scope of something loaded at startup: the OS can launch the app in the
// background just to deliver positions, with no screen mounted.
import '../features/walks/task';
import { useResumeWalk } from '../features/walks/hooks';
import { WALK_ACTIONS } from '../features/walks/constants';
import { handleWalkAction } from '../features/walks/tracker';
import { AppThemeProvider, useAppTheme } from '../lib/theme-context';

function makeQueryClient() {
  return new QueryClient({
    defaultOptions: {
      queries: {
        // Realtime pushes invalidations, so polling would be waste. This is
        // only the fallback for a missed event.
        staleTime: 30_000,
        retry: 1,
        refetchOnWindowFocus: false,
      },
    },
  });
}

/**
 * Deep-links a tapped reminder straight to the task it is about.
 *
 * expo-notifications' response APIs are native-only — Expo Go/web don't
 * implement getLastNotificationResponseAsync or the response listener, so
 * this is a no-op there. Reminders themselves already require a development
 * build (see README), so nothing is lost by skipping it.
 */
function useNotificationRouting() {
  const router = useRouter();
  const handledColdStart = useRef(false);

  useEffect(() => {
    if (Platform.OS === 'web') return;

    function open(response: Notifications.NotificationResponse) {
      const data = response.notification.request.content.data as { taskId?: string; type?: string };
      // The walk notification's buttons while the app is open — in the
      // background, walks/task.ts gets them instead.
      if (Object.values(WALK_ACTIONS).includes(response.actionIdentifier as never)) {
        void handleWalkAction(response.actionIdentifier).catch(() => undefined);
        return;
      }
      if (data?.type === 'walk') router.push('/hunde');
      else if (data?.taskId) router.push(`/putzplan/${data.taskId}`);
      // A restock push is about the Einkaufsliste, where the entry has already
      // been written — not about the product page it came from.
      else if (data?.type === 'restock') router.push('/einkaufsliste');
    }

    // A notification that launched the app from a cold start arrives here, not
    // through the listener below.
    void Notifications.getLastNotificationResponseAsync().then((response) => {
      if (response && !handledColdStart.current) {
        handledColdStart.current = true;
        open(response);
      }
    });

    const subscription = Notifications.addNotificationResponseReceivedListener(open);
    return () => subscription.remove();
  }, [router]);
}

/**
 * The "Gassi starten" widget opens housewife://hunde?start=1. When that link
 * launches the app from cold, it arrives while auth is still loading — only
 * (auth) is available then, so expo-router can't route to the Hund tab and the
 * link would be lost. Kept here until the app's screens are available, then
 * replayed. A link arriving once the app is ready is routed by expo-router
 * itself and left alone, so it never starts two walks.
 */
function useWidgetStartLink(appReady: boolean) {
  const router = useRouter();
  const url = Linking.useLinkingURL();
  const seen = useRef<string | null>(null);
  const pending = useRef(false);

  useEffect(() => {
    // Each link once: the same URL is still returned after a sign-out, and
    // must not start a walk at the next sign-in.
    if (!url || url === seen.current) return;
    seen.current = url;
    if (appReady) return;
    const { path, queryParams } = Linking.parse(url);
    if (path === 'hunde' && queryParams?.start === '1') pending.current = true;
  }, [url, appReady]);

  useEffect(() => {
    if (!appReady || !pending.current) return;
    pending.current = false;
    router.navigate('/hunde?start=1');
  }, [appReady, router]);
}

/**
 * Route access.
 *
 * Stack.Protected rather than a redirect in useEffect: an effect runs *after*
 * the children mount, so for one frame a signed-out user would mount the
 * household-scoped screens — and those call useHouseholdId(), which throws
 * when there is no household. Unavailable routes here are never mounted at
 * all, and expo-router moves to the first available one on its own.
 */
function RootNavigator() {
  const { session, profile, initializing, profileLoading } = useAuth();
  const { colors } = useAppTheme();
  useNotificationRouting();

  const signedIn = !!session;
  const hasHousehold = !!profile?.household_id;
  useResumeWalk(signedIn && hasHousehold);

  // Deciding before the stored session has been read would flash the sign-in
  // screen at someone who is already logged in.
  const settled = !initializing && !(signedIn && profileLoading);

  // The Stack stays mounted throughout, with the spinner laid over it until
  // auth has settled. Swapping the Stack out for the spinner and back meant
  // a fresh navigator mounting with its state still on /sign-in, a route the
  // guards had just removed, and on iOS (SDK 58) that left a blank screen
  // after login. While unsettled only (auth) is available: never empty, and
  // never a household-scoped screen before the profile is known.
  const showAuth = !settled || !signedIn;
  const showOnboarding = settled && signedIn && !hasHousehold;
  const showApp = settled && signedIn && hasHousehold;

  useWidgetStartLink(showApp);

  return (
    <View style={{ flex: 1 }}>
      <Stack
        screenOptions={{
          headerStyle: { backgroundColor: colors.background },
          headerShadowVisible: false,
          headerTintColor: colors.text,
          contentStyle: { backgroundColor: colors.background },
          headerBackButtonDisplayMode: 'minimal',
        }}
      >
        <Stack.Protected guard={showAuth}>
          <Stack.Screen name="(auth)" options={{ headerShown: false }} />
        </Stack.Protected>

        <Stack.Protected guard={showOnboarding}>
          <Stack.Screen name="onboarding" options={{ headerShown: false }} />
        </Stack.Protected>

        <Stack.Protected guard={showApp}>
          <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
          <Stack.Screen name="putzplan/neu" options={{ title: 'Neue Aufgabe', presentation: 'modal' }} />
          <Stack.Screen name="putzplan/[id]" options={{ title: 'Aufgabe' }} />
          <Stack.Screen name="ausgaben/neu" options={{ title: 'Neue Ausgabe', presentation: 'modal' }} />
          <Stack.Screen name="ausgaben/[id]" options={{ title: 'Ausgabe' }} />
          <Stack.Screen
            name="ausgaben/bearbeiten/[id]"
            options={{ title: 'Ausgabe bearbeiten', presentation: 'modal' }}
          />
          <Stack.Screen name="ausgaben/statistik" options={{ title: 'Statistik' }} />
          <Stack.Screen name="ausgaben/fixkosten" options={{ title: 'Fixkosten' }} />
          <Stack.Screen name="inventar/scan" options={{ title: 'Scannen', presentation: 'modal' }} />
          <Stack.Screen name="inventar/neu" options={{ title: 'Manuell hinzufügen', presentation: 'modal' }} />
          <Stack.Screen name="inventar/orte" options={{ title: 'Orte' }} />
          <Stack.Screen name="inventar/orte/[id]" options={{ title: 'Ort' }} />
          <Stack.Screen name="inventar/produkt/[id]" options={{ title: 'Produkt' }} />
          <Stack.Screen
            name="einkauf/abschluss"
            options={{ title: 'Einkauf abschließen', presentation: 'modal' }}
          />
          <Stack.Screen name="einkauf/historie" options={{ title: 'Einkaufshistorie' }} />
          <Stack.Screen name="termine/neu" options={{ title: 'Neuer Termin', presentation: 'modal' }} />
          <Stack.Screen name="termine/[id]" options={{ title: 'Termin' }} />
          <Stack.Screen name="gassi/[id]" options={{ title: 'Spaziergang' }} />
          <Stack.Screen name="training/neu" options={{ title: 'Training eintragen', presentation: 'modal' }} />
          <Stack.Screen name="training/[id]" options={{ title: 'Training' }} />
          <Stack.Screen name="hund/profil" options={{ title: 'Hund' }} />
          <Stack.Screen name="hund/bearbeiten" options={{ title: 'Hundeprofil', presentation: 'modal' }} />
          <Stack.Screen name="hund/gewicht" options={{ title: 'Gewicht', presentation: 'modal' }} />
        </Stack.Protected>
      </Stack>

      {settled ? null : (
        <View style={[StyleSheet.absoluteFill, { backgroundColor: colors.background }]}>
          <LoadingState label="Anmeldung wird geprüft…" />
        </View>
      )}
    </View>
  );
}

/**
 * Reads the resolved theme to paint the root container and status bar —
 * split out from RootLayout because that needs to render *inside*
 * AppThemeProvider to call useAppTheme() at all.
 */
function ThemedRoot() {
  const { colors, scheme } = useAppTheme();
  const [queryClient] = useState(makeQueryClient);

  /**
   * The navigator's own theme, which is a separate thing from ours.
   *
   * Every navigator paints the container a screen mounts into with
   * `theme.colors.background`, and expo-router's built-in default is
   * `rgb(242, 242, 242)` — so the first time a tab was opened, that near-white
   * showed for the frame between the scene being laid out and the screen
   * painting itself. Which is why the flash happened in dark mode too: nothing
   * about it came from our palette.
   *
   * `card` is the header/tab-bar surface and `border` its hairline; both are
   * set here as well so a screen that does use a navigator header does not
   * have to override them one by one.
   */
  const navigationTheme = useMemo(() => {
    const base = scheme === 'dark' ? DarkTheme : DefaultTheme;
    return {
      ...base,
      colors: {
        ...base.colors,
        primary: colors.primary,
        background: colors.background,
        card: colors.surface,
        text: colors.text,
        border: colors.border,
        notification: colors.danger,
      },
    };
  }, [scheme, colors]);

  /**
   * The native root view underneath React — what shows during a cold start and
   * whenever the JS view tree is briefly not covering the window. Defaults to
   * white, so it is the second half of the same flash.
   *
   * Runtime, unlike `userInterfaceStyle` in app.json, so it follows the theme
   * toggle rather than needing a new binary.
   */
  useEffect(() => {
    void SystemUI.setBackgroundColorAsync(colors.background);

    // On web that call sets document.body, which is only half the surface. The
    // installed PWA paints the band behind the iPhone's status bar from
    // `theme-color`, and <html> is what shows before React has painted
    // anything — the boot script in public/index.html sets both from the
    // stored preference, but only this knows the palette actually in use.
    if (Platform.OS === 'web') {
      document.documentElement.style.backgroundColor = colors.background;
      document
        .querySelector('meta[name="theme-color"]')
        ?.setAttribute('content', colors.background);
    }
  }, [colors.background]);

  return (
    <GestureHandlerRootView style={{ flex: 1, backgroundColor: colors.background }}>
      <SafeAreaProvider>
        <QueryClientProvider client={queryClient}>
          <AuthProvider>
            {/* expo-status-bar's "style" names the icon/text color, so a dark
                background needs the light-content variant and vice versa. */}
            <StatusBar style={scheme === 'dark' ? 'light' : 'dark'} />
            <ThemeProvider value={navigationTheme}>
              <RootNavigator />
            </ThemeProvider>
          </AuthProvider>
        </QueryClientProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}

export default function RootLayout() {
  return (
    <AppThemeProvider>
      <ThemedRoot />
    </AppThemeProvider>
  );
}
