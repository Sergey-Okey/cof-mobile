import { createContext, useContext, useLayoutEffect, type ReactNode } from 'react'
import { Platform, type StyleProp, type ViewStyle } from 'react-native'
import { useIsFocused } from 'expo-router'
import Animated, {
  Easing, ReduceMotion, useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withSpring, withTiming,
} from 'react-native-reanimated'

import { motion, space } from '@/constants/theme'
import { useSettings } from '@/lib/settings'

const MotionContext = createContext(true)

export function WorkspaceMotion({ children }: { children: ReactNode }) {
  const { settings } = useSettings()
  const reduced = useReducedMotion()
  return <MotionContext.Provider value={settings.animationsEnabled && !reduced}>{children}</MotionContext.Provider>
}

export function useMotionEnabled() {
  return useContext(MotionContext)
}

// carbon-core/global.scss → page-block-in. Keep the glass layer at alpha 1 on iOS.
export function PageBlock({ children, order = 0, style }: {
  children: ReactNode
  order?: number
  style?: StyleProp<ViewStyle>
}) {
  const enabled = useMotionEnabled()
  const focused = useIsFocused()
  const progress = useSharedValue(enabled && focused ? 0 : 1)
  const delay = Math.min(order, 7) * 22
  useLayoutEffect(() => {
    if (!enabled || !focused) {
      progress.set(1)
      return
    }
    progress.set(0)
    progress.set(withDelay(delay, withTiming(1, {
      duration: 220, easing: Easing.bezier(0.16, 1, 0.3, 1), reduceMotion: ReduceMotion.System,
    })))
  }, [delay, enabled, focused, progress])
  const transition = useAnimatedStyle(() => {
    const t = progress.get()
    return {
      opacity: Platform.OS === 'ios' ? 1 : Math.min(1, t),
      transform: [{ translateY: space[2] * (1 - t) }, { scale: 0.99 + t * 0.01 }],
    }
  })
  return <Animated.View style={[style, transition]}>{children}</Animated.View>
}

// One shared value per control, including when its value changes mid-animation.
export function useTransition(value: number, initial = value, duration: number = motion.durationNormal) {
  const enabled = useMotionEnabled()
  const progress = useSharedValue(enabled ? initial : value)
  useLayoutEffect(() => {
    progress.set(enabled ? withTiming(value, {
      duration, easing: Easing.bezier(...motion.easeStandard), reduceMotion: ReduceMotion.System,
    }) : value)
  }, [duration, enabled, progress, value])
  return progress
}

export function DisclosureIcon({ open, children }: { open: boolean; children: ReactNode }) {
  const turn = useTransition(open ? 180 : 0)
  const rotation = useAnimatedStyle(() => ({ transform: [{ rotate: turn.get() + 'deg' }] }))
  return <Animated.View style={rotation}>{children}</Animated.View>
}

export function ProgressFill({ percent, style }: { percent: number; style: StyleProp<ViewStyle> }) {
  const fill = useTransition(Math.min(100, Math.max(0, percent)), 0, motion.durationEmphasized)
  const width = useAnimatedStyle(() => ({ width: `${fill.get()}%` as const }))
  return <Animated.View style={[style, width]} />
}

// iPhone-style elastic entry around the attached edge, never a fade of the
// native glass parent. Use on one panel wrapper, not on its material children.
export function usePanelEntrance(visible: boolean, edge: 'top' | 'bottom' | 'center' = 'center') {
  const enabled = useMotionEnabled()
  const progress = useSharedValue(visible && enabled ? 0 : 1)
  useLayoutEffect(() => {
    if (!enabled) {
      progress.set(1)
      return
    }
    if (!visible) {
      progress.set(0)
      return
    }
    progress.set(0)
    progress.set(withSpring(1, {
      damping: 25, stiffness: 355, mass: 0.65,
      overshootClamping: true, reduceMotion: ReduceMotion.System,
    }))
  }, [enabled, progress, visible])
  return useAnimatedStyle(() => {
    const t = enabled ? progress.get() : 1
    const direction = edge === 'top' ? -1 : edge === 'bottom' ? 1 : 0
    return {
      opacity: 1,
      transformOrigin: edge === 'top' ? '50% 0%' : edge === 'bottom' ? '50% 100%' : '50% 50%',
      transform: [
        { translateY: direction * Math.max(0, 1 - t) * 16 },
        { scaleY: 0.968 + 0.032 * t },
      ],
    }
  })
}