import { useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { type SharedValue, useAnimatedStyle } from 'react-native-reanimated';
import Svg, { Path } from 'react-native-svg';

import { useAuthMotion } from './AuthMotion';
import { AuthWaveCanvas, type AuthWaveBlur, usesNativeWaveCanvas } from './AuthWaveCanvas';
import { AuthTouchRipple, type WaveTouch } from './AuthTouchRipple';
import { DOT_OPACITIES, WAVE_STOPS, dotWave, logoWaveFrames } from './dot-wave';

function WaveFrame({ paths, index, width, height, ink, phase, running }: {
  paths: string[]; index: number; width: number; height: number; ink: string;
  phase: SharedValue<number>; running: boolean;
}) {
  const style = useAnimatedStyle(() => {
    if (!running) return { opacity: 1 };
    const delta = Math.abs(phase.get() - index);
    return { opacity: Math.max(0, 1 - Math.min(delta, WAVE_STOPS - delta)) };
  }, [index, running]);
  return (
    <Animated.View style={[StyleSheet.absoluteFill, style]}>
      <Svg width={width} height={height}>
        {paths.map((d, tone) => d ? <Path key={tone} d={d} fill={ink} fillOpacity={DOT_OPACITIES[tone]} /> : null)}
      </Svg>
    </Animated.View>
  );
}

export function AuthBrandStage({ ink, surface, focused, markCenterY, touch, blur }: { ink: string; surface: string; focused: boolean; markCenterY?: number; touch?: WaveTouch; blur?: AuthWaveBlur }) {
  const [{ width, height }, setSize] = useState({ width: 0, height: 0 });
  const { phase, running: motionEnabled } = useAuthMotion();
  const frames = useMemo(() => focused && !usesNativeWaveCanvas ? dotWave(width, height, markCenterY) : [], [width, height, markCenterY, focused]);
  const running = motionEnabled && focused;
  const logo = useMemo(() => logoWaveFrames(width, height, markCenterY), [width, height, markCenterY]);

  return (
    <View testID="auth-wave" pointerEvents="none" accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      onLayout={({ nativeEvent: { layout } }) => {
        const w = Math.round(layout.width);
        const h = Math.round(layout.height);
        setSize((prev) => prev.width === w && prev.height === h ? prev : { width: w, height: h });
      }}
      style={StyleSheet.absoluteFill}
    >
      <AuthWaveCanvas {...{ width, height, ink, surface, phase, running, markCenterY, touch, blur }} fallback={<>
      {running && frames[logo.quiet] && (
        <View style={[StyleSheet.absoluteFill, { opacity: 0.14 }]}>
          <Svg width={width} height={height}>
            <Path d={frames[logo.quiet].join('')} fill={ink} />
          </Svg>
        </View>
      )}
      {frames.map((paths, index) => (running || index === logo.reveal) && (
        <WaveFrame key={index} {...{ paths, index, width, height, ink, phase, running }} />
      ))}
      {running && touch && width > 0 && height > 0 && (
        <AuthTouchRipple key={touch.sequence} {...{ touch, width, height, ink }} />
      )}
      </>} />
    </View>
  );
}
