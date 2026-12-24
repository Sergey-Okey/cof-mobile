import { useEffect, useMemo } from 'react';
import { StyleSheet } from 'react-native';
import { BackdropBlur, Canvas, Fill, Shader, Skia, rect, rrect } from '@shopify/react-native-skia';
import { Easing, ReduceMotion, useDerivedValue, useSharedValue, withTiming } from 'react-native-reanimated';
import type { AuthWaveCanvasProps } from './AuthWaveCanvas';
import { WAVE_STOPS } from './dot-wave';

export const AUTH_WAVE_SKSL = `uniform float2 dimensions;
uniform float time;
uniform float3 ink;
uniform float logoY;
uniform float2 touch;
uniform float pulse;
uniform float3 surfaceColor;

float ridge(float x, float t) {
  return dimensions.y * (0.50 + 0.25 * sin(t - x * 2.9) + 0.065 * sin(5.4 * x + 2.0 * t));
}

float lift(float y, float peak) {
  float d = (y - peak) / (dimensions.y * 0.28);
  return dimensions.y * 0.19 * exp(-d * d);
}

float logoDot(float x, float y) {
  if (x < 0.0 || x >= 21.0 || y < 0.0 || y >= 7.0) return 0.0;
  float bits = 0.0;
  if (y < 1.0) bits = 1969695.0;
  else if (y < 2.0) bits = 2039583.0;
  else if (y < 3.0) bits = 1579800.0;
  else if (y < 4.0) bits = 1579806.0;
  else if (y < 5.0) bits = 1579806.0;
  else if (y < 6.0) bits = 2039576.0;
  else bits = 1969688.0;
  return mod(floor(bits / exp2(20.0 - x)), 2.0);
}

half4 main(float2 p) {
  float cell = clamp(floor(dimensions.x / 34.0), 6.0, 20.0);
  float xCenter = (floor((p.x - dimensions.x * 0.5) / cell + 0.5) * cell) + dimensions.x * 0.5;
  float col = floor((xCenter - dimensions.x * 0.5) / cell + 0.5);
  float xn = xCenter / dimensions.x - 0.5;
  float localCrest = ridge(xn, time);
  float centerCrest = ridge(0.0, time);
  float centerDistance = (logoY - centerCrest) / (dimensions.y * 0.15);
  float signWave = smoothstep(0.52, 0.94, exp(-centerDistance * centerDistance));
  // When the wave reaches the sign, the letters share one level crest.
  float keepLevel = signWave * (1.0 - smoothstep(10.5, 15.0, abs(col)));
  float peak = mix(localCrest, centerCrest, keepLevel);
  float inv = p.y;
  for (int i = 0; i < 7; ++i) inv = p.y + lift(inv, peak);
  float row = floor((inv - logoY) / cell + 0.5);
  float yCenter = logoY + row * cell;
  float raised = yCenter - lift(yCenter, peak);
  float2 q = abs(p - float2(xCenter, raised));
  float halfSide = cell * 0.31;
  float rounded = cell * 0.135;
  float2 b = q - halfSide + rounded;
  float sdf = length(max(b, 0.0)) + min(max(b.x, b.y), 0.0) - rounded;
  float dotCoverage = 1.0 - smoothstep(-0.55, 0.55, sdf);
  float d = (yCenter - peak) / (dimensions.y * 0.15);
  float fold = exp(-d * d);
  float bands = 0.5 + 0.5 * cos(yCenter / dimensions.y * 23.0 + xn * 4.0 - time * 2.0);
  float opacity = 0.055 + 0.29 * fold + 0.11 * bands;
  float letter = logoDot(col + 10.0, row + 3.0);
  float reveal = smoothstep(0.50, 0.96, fold);
  opacity = mix(opacity, 0.88, letter * reveal);
  float rippleDistance = length(float2(xCenter, raised) - touch);
  float rippleRadius = pulse * dimensions.x * 0.33;
  float ripple = (1.0 - smoothstep(cell * 0.3, cell * 1.7, abs(rippleDistance - rippleRadius))) * (1.0 - pulse);
  float alpha = dotCoverage * clamp(opacity + ripple * 0.45, 0.0, 1.0);
  return half4(half3(mix(surfaceColor, ink, alpha)), 1.0);
}`;
const effect = Skia.RuntimeEffect.Make(AUTH_WAVE_SKSL);
export const usesNativeWaveCanvas = effect !== null;

export function AuthWaveCanvas({ width, height, ink, surface, phase, running, markCenterY = 0.5, touch, blur, fallback }: AuthWaveCanvasProps) {
  const pulse = useSharedValue(1);
  const rgb = useMemo(() => Array.from(Skia.Color(ink)).slice(0, 3), [ink]);
  const baseColor = useMemo(() => Array.from(Skia.Color(surface)).slice(0, 3), [surface]);
  // Snap the sign to fixed grid rows. The sheet controls where the sign is, not the grid.
  const logoBaseline = useDerivedValue(() => {
    const h = Math.max(1, height);
    const cell = Math.max(6, Math.min(20, Math.floor(width / 34)));
    const top = blur && blur.height.get() > 0 ? blur.top.get() - blur.scrollY.get() : h * markCenterY * 2;
    const center = Math.max(h * 0.16, Math.min(h * 0.60, top * 0.5));
    return Math.round((center + h * 0.19) / cell) * cell;
  });
  const restPhase = useDerivedValue(() => {
    const unliftedLogoY = logoBaseline.get() / Math.max(1, height);
    let closest = Infinity, result = 0;
    for (let i = 0; i < 32; i++) {
      const t = i * Math.PI / 16;
      const distance = Math.abs(0.50 + 0.25 * Math.sin(t) + 0.065 * Math.sin(2 * t) - unliftedLogoY);
      if (distance < closest) { closest = distance; result = t; }
    }
    return result;
  });
  const tx = touch?.x ?? -1000;
  const ty = touch?.y ?? -1000;
  useEffect(() => {
    if (!running || !touch) return;
    pulse.set(0);
    pulse.set(withTiming(1, { duration: 720, easing: Easing.linear, reduceMotion: ReduceMotion.System }));
  }, [pulse, running, touch]);
  const uniforms = useDerivedValue(() => ({
    dimensions: [Math.max(1, width), Math.max(1, height)],
    time: running ? phase.get() * (2 * Math.PI / WAVE_STOPS) : restPhase.get(),
    ink: rgb,
    logoY: logoBaseline.get(),
    touch: [tx, ty],
    pulse: running ? pulse.get() : 1,
    surfaceColor: baseColor,
  }));
  const panelClip = useDerivedValue(() => {
    if (!blur) return rrect(rect(0, 0, 0.1, 0.1), 0, 0);
    const top = blur.top.get() - blur.scrollY.get();
    return rrect(rect(0, top, Math.max(1, width), Math.max(0.1, blur.height.get())), blur.radius, blur.radius);
  });
  if (!effect) return fallback;
  return (
    <Canvas style={StyleSheet.absoluteFill} pointerEvents="none" testID="auth-native-wave">
      <Fill><Shader source={effect} uniforms={uniforms} /></Fill>
      {blur && <BackdropBlur blur={blur.strength} clip={panelClip} />}
    </Canvas>
  );
}
