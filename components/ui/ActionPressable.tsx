import { type ComponentProps } from 'react'
import { Pressable, type StyleProp, type ViewStyle } from 'react-native'
import Animated, { Easing, ReduceMotion, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated'

import { selectionFeedback } from '@/lib/uiFeedback'
import { useSettings } from '@/lib/settings'

const AnimatedPressable = Animated.createAnimatedComponent(Pressable)
type Props = Omit<ComponentProps<typeof Pressable>, 'style' | 'onPressIn' | 'onPressOut'> & {
  style?: StyleProp<ViewStyle>
  subtle?: boolean
}

export function ActionPressable({ subtle = false, style, onPress, ...props }: Props) {
  const { settings } = useSettings()
  const progress = useSharedValue(0)
  const feedback = useAnimatedStyle(() => {
    const pressed = settings.animationsEnabled ? progress.get() : 0
    return {
      opacity: 1 - pressed * (subtle ? 0.21 : 0.12),
      transform: [{ scale: 1 - pressed * (subtle ? 0.018 : 0.035) }],
    }
  })
  const press = (value: number) => {
    progress.set(withTiming(value, {
      duration: settings.animationsEnabled ? (value ? 85 : 160) : 0,
      easing: Easing.out(Easing.cubic),
      reduceMotion: ReduceMotion.System,
    }))
  }
  return <AnimatedPressable {...props} style={[feedback, style]} onPress={onPress ? (event) => { selectionFeedback(); onPress(event) } : undefined} onPressIn={() => press(1)} onPressOut={() => press(0)} />
}
