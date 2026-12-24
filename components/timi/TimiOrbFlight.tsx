import { useEffect } from 'react'
import { StyleSheet } from 'react-native'
import Animated, { Easing, ReduceMotion, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated'

import { TimiHeroSphere } from './TimiHeroSphere'
import type { OrbPose } from './timiOrbGeometry'
import type { OrbGraph } from './timiOrbGraph'

export const TIMI_FLY_DURATION = 450
export type OrbFlight = { centerX: number; centerY: number; size: number; targetX: number; targetY: number; targetSize: number; pose?: OrbPose }

export function TimiOrbFlight({ path,graph }: { path: OrbFlight; graph?:OrbGraph }) {
  const phase = useSharedValue(0)
  useEffect(() => {
    phase.set(withTiming(1, { duration: TIMI_FLY_DURATION, easing: Easing.inOut(Easing.cubic), reduceMotion: ReduceMotion.System }))
  }, [phase])
  const motion = useAnimatedStyle(() => {
    const t = phase.get()
    const bend = Math.sin(Math.PI * t)
    const direction = path.targetX < path.centerX ? -1 : 1
    return {
      opacity: t < 0.76 ? 1 : Math.max(0, (1 - t) / 0.24),
      transform: [
        { translateX: (path.targetX - path.centerX) * t + direction * bend * 12 },
        { translateY: (path.targetY - path.centerY) * t - bend * 12 },
        { scale: 1 + (path.targetSize / path.size - 1) * t },
      ],
    }
  })
  return (
    <Animated.View testID="timi-orb-flight" pointerEvents="none" accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[styles.flight, { width: path.size, height: path.size, left: path.centerX - path.size / 2, top: path.centerY - path.size / 2 }, motion]}>
      <TimiHeroSphere graph={graph} size={path.size} initialPose={path.pose} interactive={false} />
    </Animated.View>
  )
}

const styles = StyleSheet.create({ flight: { position: 'absolute', zIndex: 5 } })
