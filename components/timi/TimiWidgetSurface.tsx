import { type ReactNode, useEffect } from 'react'
import Animated, { ReduceMotion, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated'
import { Platform, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native'

import { radius } from '@/constants/theme'
import { useSettings } from '@/lib/settings'
import { useTheme } from '@/lib/theme'

// Chat widgets are content, not floating chrome. Keep embedded and historical
// widgets optically neutral so they never stack native glass or matte plates.
export function TimiWidgetSurface({ children, testID, style, plain = false, embedded = false }: {
  children: ReactNode; testID?: string; style?: StyleProp<ViewStyle>; plain?: boolean; embedded?: boolean
}) {
  const { palette } = useTheme()
  const { settings } = useSettings()
  const entrance = useSharedValue(settings.animationsEnabled ? 0 : 1)
  useEffect(() => {
    entrance.set(withTiming(1, { duration: settings.animationsEnabled ? 230 : 0, reduceMotion: ReduceMotion.System }))
  }, [entrance, settings.animationsEnabled])
  // UIKit material must never acquire an animated alpha below one.
  const appear = useAnimatedStyle(() => ({
    opacity: Platform.OS === 'ios' ? 1 : entrance.get(),
    transform: [{ translateY: embedded ? 0 : (1 - entrance.get()) * 6 }],
  }))
  // The composer already has one glass material. Only the interactive rows and
  // metric tiles need their own fill: an embedded outer plate produces an ugly
  // clipped white edge in light mode while scrolling.
  return <Animated.View testID={testID} style={[
    styles.card, style, embedded && styles.embeddedCard,
    !plain && !embedded && { borderWidth: StyleSheet.hairlineWidth, borderColor: palette.uiBorder },
    appear,
  ]}>{children}</Animated.View>
}

// Inside a widget, headings, metrics and rows use native layout, not more glass.
export function TimiWidgetElement({ children, testID, style, bordered = false }: {
  children: ReactNode; testID?: string; style?: StyleProp<ViewStyle>; bordered?: boolean
}) {
  const { palette } = useTheme()
  return <View testID={testID} style={[
    styles.element, bordered && { borderWidth: StyleSheet.hairlineWidth, borderColor: palette.uiBorder }, style,
  ]}>{children}</View>
}

const styles = StyleSheet.create({
  card: { borderRadius: radius.lg, minWidth: 0, alignSelf: 'stretch' },
  embeddedCard: { borderRadius: radius.card - 12, alignSelf: 'stretch' },
  element: { borderRadius: radius.sm, minWidth: 0 },
})
