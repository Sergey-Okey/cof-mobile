import { useEffect } from 'react'
import { useIsFocused } from 'expo-router'
import { StyleSheet, View } from 'react-native'
import Svg, { Circle } from 'react-native-svg'
import Animated, { useAnimatedStyle, useFrameCallback, useReducedMotion, useSharedValue } from 'react-native-reanimated'

import { useSettings } from '@/lib/settings'
import { useTheme } from '@/lib/theme'
import { useWorkspace } from '@/lib/workspace'
import { normalizeTimiAvatar, TIMI_AVATAR_DOTS, TIMI_COMPACT_SPHERE_DOTS } from './timiAvatarShape'

export function TimiAvatar({ size = 20, spin = false, thinking = false, color }: {
  size?: number
  spin?: boolean
  thinking?: boolean
  color?: string
}) {
  const { palette, accent } = useTheme()
  const { data } = useWorkspace()
  const { settings } = useSettings()
  const reduced = useReducedMotion()
  const focused = useIsFocused()
  const variant = normalizeTimiAvatar(data?.settings?.timiAvatarStyle)
  const dots = variant === 'sphere' && size <= 22 ? TIMI_COMPACT_SPHERE_DOTS : TIMI_AVATAR_DOTS[variant]
  const angle = useSharedValue(0)
  const energy = useSharedValue(0)
  const responding = useSharedValue(thinking ? 1 : 0)
  const animate = focused && spin && settings.animationsEnabled && !reduced
  const frames = useFrameCallback(({ timeSincePreviousFrame }) => {
    'worklet'
    const dt = Math.min(timeSincePreviousFrame ?? 0, 40)
    const power = energy.get() + (responding.get() - energy.get()) * Math.min(dt / 140, 1)
    energy.set(power)
    angle.set((angle.get() + dt * (0.03 + 0.51 * power)) % 360)
  }, false)
  useEffect(() => {
    responding.set(thinking ? 1 : 0)
  }, [responding, thinking])
  useEffect(() => {
    frames.setActive(animate)
    return () => frames.setActive(false)
  }, [animate, frames])
  const rotation = useAnimatedStyle(() => {
    const currentAngle = animate ? angle.get() : 0
    return { transform: [
      { rotate: currentAngle + 'deg' },
      { scale: 1 + (animate ? energy.get() * (0.045 + 0.035 * Math.sin(currentAngle * Math.PI / 90)) : 0) },
    ] }
  })

  return (
    <View testID="timi-avatar" pointerEvents="none" style={[styles.mark, { width: size, height: size }]}
      accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {(variant !== 'sphere' || thinking) && (
        <Svg style={StyleSheet.absoluteFill} width={size} height={size} viewBox="0 0 48 48">
          <Circle cx={24} cy={24} r={23} fill="none" stroke={thinking ? accent : palette.uiBorder}
            strokeWidth={thinking ? 1.65 : 1} />
          {thinking && <Circle cx={24} cy={24} r={19} fill="none" stroke={accent} strokeWidth={2.25} opacity={0.28} />}
        </Svg>
      )}
      <Animated.View testID="timi-avatar-motion" style={rotation}>
        <Svg width={size} height={size} viewBox="0 0 48 48">
          {dots.map(([x, y, radius, opacity], index) => (
            <Circle key={index} cx={x} cy={y} r={color ? Math.max(1.8, radius * 1.15) : radius} fill={color ?? palette.text} opacity={color ? Math.max(0.82, opacity ?? 1) : opacity ?? 1} />
          ))}
        </Svg>
      </Animated.View>
    </View>
  )
}

const styles = StyleSheet.create({
  mark: { alignItems: 'center', justifyContent: 'center', flexShrink: 0 },
})
