import { type ReactNode, useLayoutEffect } from 'react'
import { type StyleProp, type ViewStyle } from 'react-native'
import Animated, { Easing, ReduceMotion, useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated'

export type AuthDirection = 'open' | 'forward' | 'back'

export function AuthContentMotion({ direction, enabled, style, children }: {
  direction: AuthDirection
  enabled: boolean
  style: StyleProp<ViewStyle>
  children: ReactNode
}) {
  const reduced = useReducedMotion()
  const animate = enabled && !reduced
  const progress = useSharedValue(animate ? 0 : 1)
  useLayoutEffect(() => {
    progress.set(animate ? withTiming(1, {
      duration: direction === 'open' ? 350 : 295,
      easing: Easing.out(Easing.cubic),
      reduceMotion: ReduceMotion.System,
    }) : 1)
  }, [animate, direction, progress])
  const motion = useAnimatedStyle(() => {
    const rest = animate ? 1 - progress.get() : 0
    return {
      opacity: 1 - 0.52 * rest,
      transform: [
        { translateX: (direction === 'open' ? 0 : direction === 'back' ? -18 : 18) * rest },
        { translateY: (direction === 'open' ? 16 : 0) * rest },
      ],
    }
  })
  return <Animated.View testID="auth-content-motion" style={[style, motion]}>{children}</Animated.View>
}
