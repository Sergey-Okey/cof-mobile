import { useCallback } from 'react'
import { Pressable, StyleSheet, View } from 'react-native'
import Animated from 'react-native-reanimated'
import { radius } from '@/constants/theme'
import { useTheme } from '@/lib/theme'
import { selectionFeedback } from '@/lib/uiFeedback'
import { GlassSurface } from './GlassSurface'
import { useFluidSelection } from './useFluidSelection'

type Props = {
  accessibilityLabel: string
  value: boolean
  disabled?: boolean
  onValueChange: (value: boolean) => void
  testID?: string
}

/** A controlled, accessible toggle. Only its thumb is optical; the track
 * communicates the committed state, and horizontal drags can be cancelled. */
export function ThemeSwitch({ accessibilityLabel, value, disabled = false, onValueChange, testID }: Props) {
  const { palette, accent, resolved } = useTheme()
  const selected = value ? 1 : 0
  const commit = useCallback((index: number) => {
    const next = index === 1
    if (!disabled && next !== value) {
      selectionFeedback()
      onValueChange(next)
    }
  }, [disabled, onValueChange, value])
  const fluid = useFluidSelection({ count: 2, selected, disabled, onSelect: commit, inset: 2 })
  // Light neutral thumb remains distinguishable from either themed track.
  const thumbTint = resolved === 'dark' ? palette.text : palette.surface
  return (
    // The row owns drag capture. The single child owns the accessible tap target.
    // eslint-disable-next-line react-hooks/refs
    <View ref={fluid.rowRef} collapsable={false} onLayout={fluid.onRowLayout} {...fluid.responders} style={styles.hitArea}>
      <Pressable testID={testID} accessibilityLabel={accessibilityLabel} accessibilityRole="switch"
        accessibilityState={{ checked: value, disabled }} disabled={disabled}
        onPressIn={() => fluid.pressIn(selected)} onPressOut={() => fluid.pressOut()}
        onPress={() => fluid.press(value ? 0 : 1)} style={styles.target}>
        <View pointerEvents="none" style={[styles.track, {
          backgroundColor: value ? (disabled ? palette.surface3 : accent) : palette.surface3,
          borderColor: palette.uiBorder,
        }]} />
        {/* The computed native animated bounds keep the glass thumb on the track. */}
        {/* eslint-disable-next-line react-hooks/refs */}
        <Animated.View pointerEvents="none" accessible={false} style={[styles.thumb, fluid.lensStyle]}>
          <GlassSurface variant="panel" isolated pointerEvents="none" tintColor={disabled ? palette.surface2 : thumbTint}
            style={styles.thumbMaterial}>{null}</GlassSurface>
        </Animated.View>
      </Pressable>
    </View>
  )
}

const styles = StyleSheet.create({
  hitArea: { width: 52, height: 44, flexShrink: 0 },
  target: { flex: 1, justifyContent: 'center' },
  track: { height: 28, borderRadius: radius.pill, borderWidth: StyleSheet.hairlineWidth },
  thumb: { position: 'absolute', top: 10, bottom: 10, left: 0 },
  thumbMaterial: { ...StyleSheet.absoluteFill, borderRadius: radius.pill, borderWidth: 0 },
})
