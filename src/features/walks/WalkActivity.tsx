import { HStack, Image, Spacer, Text, VStack } from '@expo/ui/swift-ui';
import { font, foregroundStyle, monospacedDigit, padding } from '@expo/ui/swift-ui/modifiers';
import { createLiveActivity, type LiveActivityEnvironment } from 'expo-widgets';

/**
 * The running walk as a Live Activity: lock screen, Dynamic Island, and the
 * Apple Watch Smart Stack (`bannerSmall`).
 *
 * The stopwatch is SwiftUI's own timer text, so it ticks every second without
 * the app sending anything; only distance and pins come from updates.
 *
 * A 'widget' component runs in the widget extension, isolated from the app:
 * no hooks, no imports of app code, no module-level values — everything it
 * needs arrives in `props`. iOS only (see liveStatus.ios.ts).
 */
export interface WalkActivityProps {
  /** ms since epoch */
  startedAtMs: number;
  distance: string;
  pees: number;
  poops: number;
}

function WalkActivity(props: WalkActivityProps, _environment: LiveActivityEnvironment) {
  'widget';
  const started = new Date(props.startedAtMs);
  // The timer needs an upper bound; a walk is over long before twelve hours.
  const range = { lower: started, upper: new Date(props.startedAtMs + 12 * 60 * 60 * 1000) };
  const pins = `💧 ${props.pees}  💩 ${props.poops}`;

  const clock = (size: number) => (
    <Text
      timerInterval={range}
      countsDown={false}
      modifiers={[font({ size, weight: 'bold' }), monospacedDigit()]}
    />
  );

  return {
    banner: (
      <HStack modifiers={[padding({ all: 16 })]}>
        <VStack alignment="leading" spacing={2}>
          <Text modifiers={[font({ size: 13, weight: 'semibold' }), foregroundStyle('#059669')]}>Spaziergang</Text>
          {clock(34)}
        </VStack>
        <Spacer />
        <VStack alignment="trailing" spacing={4}>
          <Text modifiers={[font({ size: 17, weight: 'semibold' })]}>{props.distance}</Text>
          <Text modifiers={[font({ size: 15 })]}>{pins}</Text>
        </VStack>
      </HStack>
    ),
    bannerSmall: (
      <VStack alignment="leading" spacing={2} modifiers={[padding({ all: 8 })]}>
        {clock(24)}
        <Text modifiers={[font({ size: 13 })]}>{`${props.distance} · ${pins}`}</Text>
      </VStack>
    ),
    compactLeading: <Image systemName="figure.walk" color="#059669" />,
    compactTrailing: clock(13),
    minimal: <Image systemName="figure.walk" color="#059669" />,
    expandedLeading: <Image systemName="figure.walk" color="#059669" size={28} />,
    expandedCenter: clock(28),
    expandedTrailing: <Text modifiers={[font({ size: 15, weight: 'semibold' })]}>{props.distance}</Text>,
    expandedBottom: <Text modifiers={[font({ size: 15 })]}>{pins}</Text>,
  };
}

export default createLiveActivity<WalkActivityProps>('WalkActivity', WalkActivity);
