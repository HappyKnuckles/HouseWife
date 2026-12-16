import { useState } from 'react';
import { type LayoutChangeEvent, Platform, View } from 'react-native';
import Svg, { Circle, Line, Polyline, Text as SvgText } from 'react-native-svg';

import type { DogWeightRow } from '../../../lib/database.types';
import { parseDateOnly } from '../../../lib/format';
import { useAppTheme } from '../../../lib/theme-context';

const HEIGHT = 140;
const PAD = { top: 10, right: 8, bottom: 20, left: 30 };
const MONTHS = ['Jan', 'Feb', 'Mär', 'Apr', 'Mai', 'Jun', 'Jul', 'Aug', 'Sep', 'Okt', 'Nov', 'Dez'];

const day = (iso: string) => parseDateOnly(iso).getTime();
// SVG text on web defaults to a serif font; native already uses the system font.
const FONT = Platform.select({ web: 'system-ui, -apple-system, sans-serif', default: undefined });

/** Nice round steps for the y axis: 1, 2 or 5 kg, so the labels read like a scale. */
function yTicks(min: number, max: number): number[] {
  const span = Math.max(max - min, 1);
  const step = [0.5, 1, 2, 5, 10, 20].find((s) => span / s <= 4) ?? 50;
  const first = Math.floor(min / step) * step;
  const ticks: number[] = [];
  for (let v = first; v <= max + step / 2; v += step) ticks.push(Math.round(v * 10) / 10);
  return ticks;
}

/**
 * Weight over time. The x axis is real time, not one slot per weighing: two
 * weighings a week apart and two a month apart shouldn't look the same.
 */
export function WeightChart({ weights }: { weights: DogWeightRow[] }) {
  const { colors } = useAppTheme();
  const [width, setWidth] = useState(0);
  const onLayout = (e: LayoutChangeEvent) => setWidth(e.nativeEvent.layout.width);

  if (weights.length === 0) return null;

  const kgs = weights.map((w) => w.weight_kg);
  const ticks = yTicks(Math.min(...kgs), Math.max(...kgs));
  const yMin = ticks[0];
  const yMax = ticks[ticks.length - 1] === yMin ? yMin + 1 : ticks[ticks.length - 1];
  const t0 = day(weights[0].weighed_on);
  const t1 = day(weights[weights.length - 1].weighed_on);

  const plotW = Math.max(width - PAD.left - PAD.right, 1);
  const plotH = HEIGHT - PAD.top - PAD.bottom;
  const x = (iso: string) => PAD.left + (t1 === t0 ? plotW / 2 : ((day(iso) - t0) / (t1 - t0)) * plotW);
  const y = (kg: number) => PAD.top + (1 - (kg - yMin) / (yMax - yMin)) * plotH;

  // First, middle and last month along the bottom — enough to read the span.
  const labelDays = t1 === t0 ? [weights[0].weighed_on] : [weights[0].weighed_on, weights[Math.floor((weights.length - 1) / 2)].weighed_on, weights[weights.length - 1].weighed_on];
  const months = [...new Map(labelDays.map((iso) => [iso.slice(0, 7), iso])).values()];

  return (
    <View onLayout={onLayout} accessibilityRole="image" accessibilityLabel="Gewicht über Zeit">
      {width > 0 ? (
        <Svg width={width} height={HEIGHT}>
          {ticks.map((tick) => (
            <Line key={`g${tick}`} x1={PAD.left} x2={width - PAD.right} y1={y(tick)} y2={y(tick)} stroke={colors.border} strokeWidth={1} />
          ))}
          {ticks.map((tick) => (
            <SvgText key={`l${tick}`} x={0} y={y(tick) + 4} fontSize={10} fontFamily={FONT} fill={colors.textFaint}>
              {String(tick).replace('.', ',')}
            </SvgText>
          ))}
          {months.map((iso, i) => (
            <SvgText
              key={iso}
              x={x(iso)}
              y={HEIGHT - 4}
              fontSize={10}
              fontFamily={FONT}
              fill={colors.textFaint}
              textAnchor={months.length === 1 ? 'middle' : i === 0 ? 'start' : i === months.length - 1 ? 'end' : 'middle'}
            >
              {MONTHS[parseDateOnly(iso).getMonth()]}
            </SvgText>
          ))}
          {weights.length > 1 ? (
            <Polyline
              points={weights.map((w) => `${x(w.weighed_on)},${y(w.weight_kg)}`).join(' ')}
              fill="none"
              stroke={colors.primary}
              strokeWidth={2.5}
              strokeLinejoin="round"
            />
          ) : null}
          {weights.map((w, i) => (
            <Circle key={w.id} cx={x(w.weighed_on)} cy={y(w.weight_kg)} r={i === weights.length - 1 ? 4.5 : 3} fill={colors.primary} />
          ))}
        </Svg>
      ) : (
        <View style={{ height: HEIGHT }} />
      )}
    </View>
  );
}
