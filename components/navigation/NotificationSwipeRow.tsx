import { useCallback, useMemo, useState, type ReactNode } from 'react'
import { PanResponder, Pressable, StyleSheet, View } from 'react-native'
import Animated, { cancelAnimation, ReduceMotion, useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated'
import Trash2 from 'lucide-react-native/icons/trash-2'
import { radius, space } from '@/constants/theme'
import { useTheme } from '@/lib/theme'
import { useNotificationAppearance } from './notificationAppearance'
import { NOTIFICATION_DELETE_WIDTH, notificationSwipeDecision, shouldStartNotificationSwipe } from './notificationSwipe'

/** Horizontal gesture only; vertical list scrolling retains its normal responder. */
export function NotificationSwipeRow({ children, onDelete, disabled = false, testID }: { children: ReactNode; onDelete: () => void; disabled?: boolean; testID?: string }) {
  const { palette } = useTheme()
  const appearance = useNotificationAppearance()
  const offset = useSharedValue(0)
  const [width, setWidth] = useState(300)
  const [revealed, setRevealed] = useState(false)
  const settle = useCallback((next: boolean) => { setRevealed(next); offset.set(withSpring(next ? -NOTIFICATION_DELETE_WIDTH : 0, { damping: 24, stiffness: 340, overshootClamping: true, reduceMotion: ReduceMotion.System })) }, [offset])
  const pan = useMemo(() => PanResponder.create({
    onMoveShouldSetPanResponderCapture: (_, gesture) => !disabled && shouldStartNotificationSwipe(gesture.dx, gesture.dy, revealed),
    onPanResponderGrant: () => cancelAnimation(offset),
    onPanResponderMove: (_, gesture) => { const start = revealed ? -NOTIFICATION_DELETE_WIDTH : 0; offset.set(Math.max(-width, Math.min(0,start + gesture.dx))) },
    onPanResponderRelease: (_, gesture) => { const decision = notificationSwipeDecision(gesture.dx,width,revealed); settle(decision !== 'close'); if (decision === 'delete' && !disabled) onDelete() },
    onPanResponderTerminate: () => settle(revealed),
    onPanResponderTerminationRequest: () => true,
  }), [disabled, offset, onDelete, settle, revealed, width])
  const slide = useAnimatedStyle(() => ({ transform: [{ translateX: offset.get() }] }))
  return <View testID={testID} style={styles.wrap} onLayout={e=>setWidth(Math.ceil(e.nativeEvent.layout.width))}>
    <View pointerEvents={revealed ? 'auto' : 'none'} style={[styles.underlay, { backgroundColor: palette.danger }]}>
      <Pressable accessibilityRole="button" accessibilityLabel="Удалить уведомление" disabled={disabled || !revealed} onPress={onDelete} style={[styles.delete, { backgroundColor: palette.danger }]}><Trash2 size={22} color={palette.background} /></Pressable>
    </View>
    <Animated.View {...pan.panHandlers} style={[styles.foreground, { backgroundColor: appearance.row }, slide]}>{children}</Animated.View>
  </View>
}
const styles = StyleSheet.create({ wrap: { overflow: 'hidden', borderRadius: radius.card - space[4] }, underlay: { position: 'absolute', top: 0, bottom: 0, left: 0, right: 0, alignItems: 'flex-end' }, delete: { width: NOTIFICATION_DELETE_WIDTH, height: '100%', borderRadius: radius.card - space[4], alignItems: 'center', justifyContent: 'center' }, foreground: { borderRadius: radius.card - space[4] } })
