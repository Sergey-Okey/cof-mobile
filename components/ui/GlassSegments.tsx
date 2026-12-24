import { useCallback } from 'react'
import { StyleSheet, Text, View } from 'react-native'
import { radius, space, type, weight } from '@/constants/theme'
import { useTheme } from '@/lib/theme'
import { colorMix } from '@/components/timi/timiTheme'
import { selectionFeedback } from '@/lib/uiFeedback'
import { GlassSurface } from './GlassSurface'
import { LiquidButton } from './LiquidButton'
import { FluidSelectionLens } from './FluidSelectionLens'
import { useFluidSelection } from './useFluidSelection'

export function GlassSegments<T extends string | number>({ options, value, onChange }: {
  options: readonly { key: T; label: string }[]
  value: T
  onChange: (value: T) => void
}) {
  const { palette, accent } = useTheme()
  const selected = Math.max(0, options.findIndex(item => item.key === value))
  const select = useCallback((index: number) => {
    const item = options[index]
    if (!item) return
    if (item.key !== value) selectionFeedback()
    onChange(item.key)
  }, [options, value, onChange])
  const fluid = useFluidSelection({ count: options.length, selected, onSelect: select, inset: 1 })
  const shown = fluid.previewIndex ?? selected
  return (
    <GlassSurface variant="chrome" tintColor={palette.surface2} style={[styles.track, { borderColor: palette.uiBorder }]}>
      {/* PanResponder handlers and the commit-time ref callback do not read refs during render. */}
      {/* eslint-disable-next-line react-hooks/refs */}
      <View ref={fluid.rowRef} collapsable={false} style={styles.row} onLayout={fluid.onRowLayout} {...fluid.responders}>
        {/* Reanimated evaluates its animated style separately, not in this render. */}
        {/* eslint-disable-next-line react-hooks/refs */}
        <FluidSelectionLens motionStyle={fluid.lensStyle} insetY={0} />
        {options.map(({ key, label }, index) => (
          <LiquidButton key={key} surface="plain" feedback={false} style={styles.button} accessibilityRole="button"
            accessibilityState={{ selected: key === value }} onLayout={event => fluid.onItemLayout(index, event)}
            onPressIn={() => fluid.pressIn(index)} onPressOut={fluid.pressOut} onPress={() => fluid.press(index)}>
            <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.78}
              style={{ fontSize: type.sm, color: index === shown ? colorMix(palette.text, accent, 75) : palette.textSecondary,
                fontWeight: index === shown ? weight.semibold : weight.medium }}>{label}</Text>
          </LiquidButton>
        ))}
      </View>
    </GlassSurface>
  )
}

const styles = StyleSheet.create({
  track: { borderRadius: radius.pill, padding: 3, borderWidth: StyleSheet.hairlineWidth },
  row: { flexDirection: 'row' },
  button: { flex: 1, minWidth: 0, alignItems: 'center', justifyContent: 'center',
    paddingHorizontal: space[1], minHeight: 44, borderRadius: radius.pill },
})