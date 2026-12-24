import { useEffect, useRef } from 'react'
import Animated, { ReduceMotion, useAnimatedStyle, useSharedValue, withSequence, withTiming } from 'react-native-reanimated'
import Circle from 'lucide-react-native/icons/circle'
import CircleCheck from 'lucide-react-native/icons/circle-check'

import { useSettings } from '@/lib/settings'
import { useTheme } from '@/lib/theme'

export function CompletionMark({ done, size = 20 }: { done: boolean; size?: number }) {
  const { palette, accent } = useTheme()
  const { settings } = useSettings()
  const scale = useSharedValue(1)
  const wasDone = useRef(done)
  useEffect(() => {
    if (done !== wasDone.current && settings.animationsEnabled) {
      const curve = { duration: 105, reduceMotion: ReduceMotion.System }
      scale.set(withSequence(withTiming(done ? 1.16 : 0.9, curve), withTiming(1, curve)))
    }
    wasDone.current = done
  }, [done, scale, settings.animationsEnabled])
  const motion = useAnimatedStyle(() => ({ transform: [{ scale: scale.get() }] }))
  return <Animated.View pointerEvents="none" style={motion} testID={done ? 'completion-circle-check' : 'completion-circle'}>
    {done ? <CircleCheck size={size} color={accent} strokeWidth={2} /> : <Circle size={size} color={palette.textSecondary} strokeWidth={2} />}
  </Animated.View>
}
