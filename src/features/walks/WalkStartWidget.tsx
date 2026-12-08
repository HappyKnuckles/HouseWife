import { AccessoryWidgetBackground, Image, Text, VStack, ZStack } from '@expo/ui/swift-ui';
import { containerBackground, font, foregroundStyle, widgetURL } from '@expo/ui/swift-ui/modifiers';
import { createWidget, type WidgetEnvironment } from 'expo-widgets';

/**
 * "Gassi starten" for the home screen and the lock screen.
 *
 * A tap opens housewife://hunde?start=1, and the Hund tab starts the walk
 * itself (see WalksPanel's autoStart). Opening the app is deliberate, not a
 * shortcut not taken: iOS only lets an app in the foreground ask for location
 * and start the Live Activity, so a widget that started the walk silently
 * would need a native App Intent and still couldn't do either.
 *
 * A 'widget' component runs in the widget extension, isolated from the app:
 * no hooks, no imports of app code, no module-level values — the link and the
 * colour are written out inside the function for that reason.
 *
 * Registered in app.json (expo-widgets → widgets → WalkStart) with this file as
 * its initialLayout, so it is in the widget gallery before the app has run.
 */
function WalkStartWidget(_props: object, environment: WidgetEnvironment) {
  'widget';
  const link = widgetURL('housewife://hunde?start=1');
  const green = '#059669';

  if (environment.widgetFamily === 'accessoryCircular') {
    return (
      <ZStack modifiers={[link]}>
        <AccessoryWidgetBackground />
        <Image systemName="figure.walk" size={24} />
      </ZStack>
    );
  }

  if (environment.widgetFamily === 'accessoryRectangular') {
    return (
      <VStack alignment="leading" spacing={2} modifiers={[link]}>
        <Image systemName="figure.walk" size={18} />
        <Text modifiers={[font({ size: 15, weight: 'semibold' })]}>Gassi starten</Text>
      </VStack>
    );
  }

  if (environment.widgetFamily === 'accessoryInline') {
    return <Text modifiers={[link]}>Gassi starten</Text>;
  }

  // systemSmall: the home screen.
  return (
    <VStack spacing={8} modifiers={[link, containerBackground(green, 'widget')]}>
      <Image systemName="figure.walk" size={40} color="#FFFFFF" />
      <Text modifiers={[font({ size: 17, weight: 'bold' }), foregroundStyle('#FFFFFF')]}>Gassi starten</Text>
    </VStack>
  );
}

export default createWidget('WalkStart', WalkStartWidget, {});
