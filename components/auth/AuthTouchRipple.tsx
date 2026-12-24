import { useEffect, useMemo } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { Easing, ReduceMotion, type SharedValue, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import Svg, { Path } from 'react-native-svg';

import { waveCell, waveColumns } from './dot-wave';

export type WaveTouch = { sequence: number; x: number; y: number };
const FRAMES = 9;

function RippleFrame({ ink, d, box, left, top, phase, index }: {
  ink: string; d: string; box: number; left: number; top: number;
  phase: SharedValue<number>; index: number;
}) {
  const grow = useAnimatedStyle(() => {
    const t = phase.get();
    return { opacity: Math.max(0, 1 - Math.abs(t - index)) * Math.min(0.9, 1.15 - t / FRAMES) };
  }, [index]);
  return (
    <Animated.View pointerEvents="none" style={[styles.frame, { left, top }, grow]}>
      <Svg width={box} height={box}><Path d={d} fill={ink} /></Svg>
    </Animated.View>
  );
}

export function AuthTouchRipple({ touch, width, height, ink }: { touch: WaveTouch; width: number; height: number; ink: string }) {
  const phase = useSharedValue(0);
  useEffect(() => {
    phase.set(withTiming(FRAMES, { duration: 720, easing: Easing.linear, reduceMotion: ReduceMotion.System }));
  }, [phase]);
  const { paths, left, top, box } = useMemo(() => {
    const step = waveCell(width, height);
    const size = Math.round(step * 0.64);
    const radius = Math.max(1, Math.round(size * 0.27));
    const line = size - 2 * radius;
    const cols = waveColumns(width, step), rows = Math.ceil(height / step);
    const x0 = Math.round((width - (cols - 1) * step - size) / 2);
    const y0 = Math.round((height - (rows - 1) * step - size) / 2);
    const col = Math.round((touch.x - x0 - size / 2) / step);
    const row = Math.round((touch.y - y0 - size / 2) / step);
    const edge = 12;
    const box = (edge * 2 + 1) * step;
    const paths = Array.from({ length: FRAMES }, (_, index) => {
      const crest = 0.7 + index * 1.12;
      let path = '';
      for (let dy = -edge; dy <= edge; dy++) {
        for (let dx = -edge; dx <= edge; dx++) {
          const dist = Math.hypot(dx, dy * 1.18);
          const echo = index > 2 && Math.abs(dist - crest + 2.8) < 0.55 && (dx + dy) % 2 === 0;
          if (!echo && Math.abs(dist - crest) > 0.76) continue;
          const x = (dx + edge) * step + radius, y = (dy + edge) * step;
          path += 'M'+x+' '+y+'h'+line+'q'+radius+' 0 '+radius+' '+radius+'v'+line+'q0 '+radius+' -'+radius+' '+radius+'h-'+line+'q-'+radius+' 0 -'+radius+' -'+radius+'v-'+line+'q0 -'+radius+' '+radius+' -'+radius+'z';
        }
      }
      return path;
    });
    return { paths, left: x0 + (col - edge) * step, top: y0 + (row - edge) * step, box };
  }, [touch.x, touch.y, width, height]);
  return (
    <View testID="auth-touch-ripple" pointerEvents="none" style={StyleSheet.absoluteFill}>
      {paths.map((d, index) => <RippleFrame key={index} {...{ ink, d, left, top, box, phase, index }} />)}
    </View>
  );
}

const styles = StyleSheet.create({ frame: { position: 'absolute' } });
