import { useEffect, useMemo } from 'react'
import { StyleSheet, type ViewStyle } from 'react-native'
import Animated, { cancelAnimation, Easing, ReduceMotion, type SharedValue, useAnimatedStyle, useDerivedValue, useReducedMotion, useSharedValue, withRepeat, withSequence, withTiming } from 'react-native-reanimated'
import { parseColor, timiGlowColor } from '@/components/timi/timiTheme'
import { useMotionEnabled } from './WorkspaceMotion'

type Props = {
  color: string; radius: number; dockRadius?: number; dockProgress?: SharedValue<number>
  opacity: number; pulse: boolean; testID?: string
}
// Open UI: glow highlights the perimeter, leaving the content clear.
// React Native's built-in inset boxShadow uses a real rounded clear region
// and platform blur; no overlapping colored SVG bands or black fill.
export function InsetAccentGlow({ color, radius, dockRadius, dockProgress, opacity, pulse, testID }: Props) {
  const tone = useMemo(() => {
    const { r, g, b } = parseColor(timiGlowColor(color))
    const rgb = Math.max(r,g,b) - Math.min(r,g,b) < 14 ? '155,155,165' : [r,g,b].join(',')
    return 'rgba('+rgb+',0.92)'
  }, [color])
  const shadow = useMemo<ViewStyle>(() => ({
    backgroundColor: 'transparent',
    boxShadow: [{ offsetX: 0, offsetY: 0, blurRadius: 28, spreadDistance: 5, color: tone, inset: true }],
  }), [tone])
  const reduced = useReducedMotion()
  const motion = useMotionEnabled() && !reduced
  const intensity = useSharedValue(opacity)
  useEffect(() => {
    intensity.set(motion ? withTiming(opacity, { duration: 180, easing: Easing.inOut(Easing.sin), reduceMotion: ReduceMotion.System }) : opacity)
    return () => cancelAnimation(intensity)
  }, [intensity, motion, opacity])
  const breathing = useSharedValue(1)
  const corner = useDerivedValue(() => radius + ((dockRadius ?? radius) - radius) * (dockProgress?.get() ?? 0))
  useEffect(() => {
    if (pulse && motion) breathing.set(withRepeat(withSequence(
      withTiming(0.55, { duration: 840, easing: Easing.inOut(Easing.sin), reduceMotion: ReduceMotion.System }),
      withTiming(1, { duration: 840, easing: Easing.inOut(Easing.sin), reduceMotion: ReduceMotion.System }),
    ), -1))
    else breathing.set(withTiming(1, { duration: motion ? 160 : 0, reduceMotion: ReduceMotion.System }))
    return () => cancelAnimation(breathing)
  }, [breathing, pulse, motion])
  const layer = useAnimatedStyle(() => ({
    opacity: intensity.get() * breathing.get() * (1 - 0.30 * (dockProgress?.get() ?? 0)),
    borderRadius: corner.get(),
  }))
  return <Animated.View testID={testID} pointerEvents="none" accessibilityElementsHidden
    importantForAccessibility="no-hide-descendants" style={[StyleSheet.absoluteFill, shadow, layer]} />
}
