import { useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { Pressable, StyleSheet, View, useWindowDimensions, type StyleProp, type ViewStyle } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import Animated, { Easing, ReduceMotion, runOnJS, useAnimatedStyle, useDerivedValue, useSharedValue, withTiming } from 'react-native-reanimated'
import { GlassSurface, OpticalSurfaceBoundary } from '@/components/ui/GlassSurface'
import { useMotionEnabled } from '@/components/ui/WorkspaceMotion'
import { radius, space } from '@/constants/theme'
import { islandSheetFrame } from './islandSheetGeometry'

/** Native touch geometry is ordinary Yoga flow, never the animated material frame.
 * The outside button is a following flex sibling, not an absolute overlay.
 * Only a noninteractive glass shape morphs from the island. Content fades at
 * its real coordinates, without scale or translated hit rectangles.
 */
export function HeaderGlassSheet({ children, maxHeight, style, testID, onClose, presentation = 'sheet', cornerRadius = radius.card, tintColor, closing = false, onClosed }: {
  children: ReactNode; maxHeight: number; style?: StyleProp<ViewStyle>; testID: string; onClose: (source?: string) => void; presentation?: 'sheet' | 'toast'; cornerRadius?: number; tintColor?: string; closing?: boolean; onClosed?: () => void
}) {
  const { height, width } = useWindowDimensions()
  const { top, bottom, left, right } = useSafeAreaInsets()
  const limit = Math.min(maxHeight + top, Math.max(100, height - bottom))
  const modal = presentation === 'sheet'
  const enabled = useMotionEnabled()
  const progress = useSharedValue(enabled ? 0 : 1)
  const [measuredHeight, setMeasuredHeight] = useState(0)
  const started = useRef(false)
  const closingStarted = useRef(false)
  const panelHeight = measuredHeight || limit
  useLayoutEffect(() => {
    if (closing) {
      if (!enabled) { progress.set(0); onClosed?.(); return }
      if (closingStarted.current) return
      closingStarted.current = true
      // Reverse from the current frame; remove the view only after completion.
      progress.set(withTiming(0, { duration: 230, easing: Easing.in(Easing.cubic), reduceMotion: ReduceMotion.System }, finished => {
        if (finished && onClosed) runOnJS(onClosed)()
      }))
      return
    }
    if (!enabled) { progress.set(1); return }
    if (!measuredHeight || started.current) return
    started.current = true
    progress.set(withTiming(1, { duration: 230, easing: Easing.out(Easing.cubic), reduceMotion: ReduceMotion.System }))
  }, [closing, enabled, measuredHeight, onClosed, progress])
  const visualFrame = useAnimatedStyle(() => islandSheetFrame(progress.get(), width, panelHeight, top, cornerRadius))
  const visualRadius = useDerivedValue(() => islandSheetFrame(progress.get(), width, panelHeight, top, cornerRadius).borderRadius)
  const symmetricMotion = Boolean(onClosed)
  const ink = useAnimatedStyle(() => ({ opacity: Math.max(symmetricMotion ? 0 : 0.18, Math.min(1, (progress.get() - 0.22) / 0.78)) }))
  const base = StyleSheet.flatten(style)
  const pad = typeof base?.padding === 'number' ? base.padding : space[4]
  return (
    <View testID={testID + '-host'} collapsable={false} pointerEvents={modal ? 'auto' : 'box-none'} style={styles.host}>
      <View testID={testID} pointerEvents={closing ? 'none' : 'auto'} collapsable={false} accessibilityViewIsModal={modal && !closing} accessibilityElementsHidden={closing}
        importantForAccessibility={closing ? 'no-hide-descendants' : 'auto'}

        onAccessibilityEscape={() => { if (!closing) onClose('escape') }} style={[styles.panel, { maxHeight: limit, borderRadius: cornerRadius }]}
        onLayout={({ nativeEvent: { layout } }) => {
          const next = Math.min(limit, Math.ceil(layout.height))
          if (next > 0) {
            if (__DEV__ && next !== measuredHeight) console.info('[COF UI island-v10] layout', testID, layout.width, next)
            setMeasuredHeight(next)
          }
        }}>
        <Animated.View pointerEvents="none" accessible={false} style={[styles.material, visualFrame]}>
          <GlassSurface variant="chrome" isolated clearMaterial nativeLiquid pointerEvents="none" testID={testID + '-glass'}
            animatedRadius={visualRadius} tintColor={tintColor} style={[StyleSheet.absoluteFill, { borderRadius: cornerRadius }]}>{null}</GlassSurface>
        </Animated.View>
        <View collapsable={false} pointerEvents="auto" style={[styles.content, { maxHeight: limit }, style, {
          paddingTop: pad + top, paddingLeft: pad + left, paddingRight: pad + right,
        }]}>
          <Animated.View style={[styles.ink, ink]} collapsable={false} pointerEvents="auto">
            <OpticalSurfaceBoundary sharedMaterial>{children}</OpticalSurfaceBoundary>
          </Animated.View>
        </View>
      </View>
      {modal && <Pressable testID={testID + '-outside'} disabled={closing} accessible={!closing} accessibilityRole="button" accessibilityLabel="Закрыть панель"
        onPress={() => { if (!closing) onClose('outside') }}
        onPressIn={({ nativeEvent }) => { if (__DEV__) console.info('[COF UI island-v10] outside press-in', testID, Math.round(nativeEvent.pageY)) }} style={styles.outside} />}
    </View>
  )
}

const styles = StyleSheet.create({
  host: { position: 'absolute', top: 0, bottom: 0, left: 0, right: 0, zIndex: 40, backgroundColor: 'transparent', flexDirection: 'column' },
  panel: { flexShrink: 1, minHeight: 0, width: '100%', backgroundColor: 'transparent', overflow: 'hidden' },
  material: { position: 'absolute', overflow: 'hidden', backgroundColor: 'transparent' },
  content: { padding: space[4], flexShrink: 1, minHeight: 0 },
  ink: { gap: space[2], flexShrink: 1, minHeight: 0 },
  outside: { flex: 1, minHeight: 0 },
})
