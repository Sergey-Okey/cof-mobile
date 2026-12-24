import { useMemo, useRef } from 'react'
import { PanResponder, Platform, Pressable, StyleSheet, View, type PointerEvent, type ViewStyle } from 'react-native'

import { radius } from '@/constants/theme'
import { useTheme } from '@/lib/theme'

export function shouldDismissSheet(dx: number, dy: number, vy: number): boolean {
  return dy > Math.abs(dx) * 1.5 && (dy > 54 || (dy > 24 && vy > 0.42))
}

export function SheetDragHandle({ onClose, disabled = false }: { onClose: () => void; disabled?: boolean }) {
  const { palette } = useTheme()
  const pointer = useRef<{ x: number; y: number; time: number } | null>(null)
  const responder = useMemo(() => PanResponder.create({
    onStartShouldSetPanResponder: () => !disabled,
    onPanResponderRelease: (_, { dx, dy, vy }) => {
      if (!disabled && (Math.hypot(dx, dy) < 6 || shouldDismissSheet(dx, dy, vy))) onClose()
    },
    onPanResponderTerminationRequest: () => false,
  }), [disabled, onClose])
  const marker = <View pointerEvents="none" style={[styles.handle, { backgroundColor: palette.textMuted }]} />
  if (Platform.OS === 'web') {
    const start = ({ currentTarget, nativeEvent }: PointerEvent) => {
      if (disabled) return
      const node = currentTarget as unknown as HTMLElement
      node.setPointerCapture?.(nativeEvent.pointerId)
      pointer.current = { x: nativeEvent.clientX, y: nativeEvent.clientY, time: Date.now() }
    }
    const finish = ({ nativeEvent }: PointerEvent) => {
      const first = pointer.current
      pointer.current = null
      if (!first || disabled) return
      const dy = nativeEvent.clientY - first.y
      if (shouldDismissSheet(nativeEvent.clientX - first.x, dy, dy / Math.max(1, Date.now() - first.time))) onClose()
    }
    return <Pressable testID="sheet-drag-handle" accessibilityRole="button" accessibilityLabel="Закрыть панель"
      disabled={disabled} onPress={onClose} onPointerDown={start} onPointerUp={finish}
      onPointerCancel={() => { pointer.current = null }}
      style={[styles.target, { touchAction: 'none' } as ViewStyle]}>{marker}</Pressable>
  }

  return <View testID="sheet-drag-handle" accessible accessibilityRole="button" accessibilityLabel="Закрыть панель"
    accessibilityState={{ disabled }} onAccessibilityTap={() => { if (!disabled) onClose() }}
    style={styles.target} {...responder.panHandlers}>{marker}</View>
}

const styles = StyleSheet.create({
  target: { alignSelf: 'stretch', height: 28, alignItems: 'center', justifyContent: 'center' },
  handle: { width: 34, height: 4, borderRadius: radius.pill },
})
