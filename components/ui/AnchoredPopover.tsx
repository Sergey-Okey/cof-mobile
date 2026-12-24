import { type ComponentRef, type ReactNode, useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import {
  Keyboard, Modal, Platform, Pressable, StyleSheet, View, useWindowDimensions,
  type GestureResponderEvent, type LayoutChangeEvent, type StyleProp, type ViewStyle,
} from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { radius, space } from '@/constants/theme'
import { useTheme } from '@/lib/theme'
import { edgeForTouch, placePopover, type PopoverAnchor } from './popoverPlacement'
import { GlassSurface, OpticalSurfaceBoundary } from './GlassSurface'
import Animated, { ReduceMotion, useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated'
import { useMotionEnabled, usePanelEntrance } from './WorkspaceMotion'

export type { PopoverAnchor } from './popoverPlacement'

/** Actual native window coordinates. A press location is the fallback when a view cannot be measured. */
export function useMeasuredPopoverAnchor() {
  const triggerRef = useRef<ComponentRef<typeof View>>(null)
  const [anchor, setAnchor] = useState<PopoverAnchor | null>(null)
  const revision = useRef(0)
  const { width, height } = useWindowDimensions()
  const anchorOpen = anchor !== null
  const closeAnchor = useCallback(() => {
    revision.current += 1
    setAnchor(null)
  }, [])
  const openFromPress = useCallback((event: GestureResponderEvent, afterMeasure?: () => void) => {
    // Copy touch coordinates synchronously: the native event can be recycled
    // before measureInWindow invokes its JS callback.
    const { pageX, pageY } = event.nativeEvent
    const fallback = {
      x: Number.isFinite(pageX) ? pageX : width / 2,
      y: Number.isFinite(pageY) ? pageY : height / 2,
      width: 0, height: 0,
      edge: edgeForTouch(Number.isFinite(pageY) ? pageY : height / 2, height),
    }
    const sequence = ++revision.current
    let completed = false
    const finish = (rect: PopoverAnchor) => {
      if (completed) return
      completed = true
      if (sequence !== revision.current) return
      setAnchor(rect)
      afterMeasure?.()
    }
    const timer = setTimeout(() => finish(fallback), 80)
    triggerRef.current?.measureInWindow((x, y, measuredWidth, measuredHeight) => {
      clearTimeout(timer)
      finish(measuredWidth > 0 && measuredHeight > 0 && Number.isFinite(x) && Number.isFinite(y)
        ? { x, y, width: measuredWidth, height: measuredHeight,
          edge: edgeForTouch(Number.isFinite(pageY) && pageY >= y - 16 && pageY <= y + measuredHeight + 16
            ? pageY : y + measuredHeight / 2, height) }
        : fallback)
    })
  }, [width, height])
  useEffect(() => {
    if (!anchorOpen) return
    const sequence = revision.current
    const frame = requestAnimationFrame(() => triggerRef.current?.measureInWindow((x, y, w, h) => {
      if (sequence === revision.current && w > 0 && h > 0 && Number.isFinite(x) && Number.isFinite(y)) {
        setAnchor(current => current ? { ...current, x, y, width: w, height: h } : null)
      }
    }))
    return () => cancelAnimationFrame(frame)
  }, [width, height, anchorOpen])
  useEffect(() => () => { revision.current += 1 }, [])
  return { triggerRef, anchor, openFromPress, closeAnchor }
}

type Props = {
  anchor: PopoverAnchor | null
  onClose: () => void
  /** Optional native dismissal callback, for navigation after a presented surface closes. */
  onDismiss?: () => void
  /** Optional native back control for a subview inside the same modal. */
  onRequestClose?: () => void
  /** Animate measured content height without scaling its text or controls. */
  morphHeight?: boolean
  preferredWidth?: number | 'full'
  alignment?: 'start' | 'end'
  maxHeight?: number
  modal?: boolean
  detachedMaterial?: boolean
  /** Use the edge-free shared clear material, with plain content on its own layer. */
  clearPanelMaterial?: boolean
  testID?: string
  style?: StyleProp<ViewStyle>
  children: ReactNode
}

function PopoverBody({ anchor, onClose, preferredWidth = 'full', alignment = 'end',
  maxHeight = 420, modal = true, detachedMaterial = false, clearPanelMaterial = false, morphHeight = false, testID, style, children }: Props & { anchor: PopoverAnchor }) {
  const { palette } = useTheme()
  const { top, bottom, left, right } = useSafeAreaInsets()
  const { width, height } = useWindowDimensions()
  const hostRef = useRef<ComponentRef<typeof View>>(null)
  const [host, setHost] = useState<PopoverAnchor | null>(null)
  const [keyboardY, setKeyboardY] = useState(() => Keyboard.metrics?.()?.screenY)
  const hostRevision = useRef(0)
  const hostLayout = useCallback((layout: { width: number; height: number }) => {
    const sequence = ++hostRevision.current
    let completed = false
    const finish = (rect?: PopoverAnchor) => {
      if (completed) return
      completed = true
      if (sequence !== hostRevision.current) return
      setHost(old => rect ?? { x: old?.x ?? 0, y: old?.y ?? 0, width: layout.width, height: layout.height })
    }
    const timer = setTimeout(() => finish(), 80)
    hostRef.current?.measureInWindow((x, y, w, h) => {
      clearTimeout(timer)
      finish(w > 0 && h > 0 && Number.isFinite(x) && Number.isFinite(y)
        ? { x, y, width: w, height: h } : undefined)
    })
  }, [])
  useEffect(() => () => { hostRevision.current += 1 }, [])

  useEffect(() => {
    const change = Keyboard.addListener(Platform.OS === 'ios' ? 'keyboardWillChangeFrame' : 'keyboardDidShow',
      event => setKeyboardY(event.endCoordinates.screenY))
    const hide = Keyboard.addListener(Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide',
      () => setKeyboardY(undefined))
    return () => { change.remove(); hide.remove() }
  }, [])
  const fullWidth = preferredWidth === 'full'
  const horizontalGutter = fullWidth ? 0 : space[3]
  const bounds = host ? {
    left: Math.max(host.x, fullWidth ? 0 : left) + horizontalGutter,
    top: Math.max(host.y, fullWidth ? 0 : top),
    right: Math.max(host.x, Math.min(host.x + host.width, width - (fullWidth ? 0 : right)) - horizontalGutter),
    bottom: Math.max(host.y, Math.min(host.y + host.height, height - (fullWidth ? 0 : bottom), keyboardY ?? height)),
  } : null
  const placement = bounds ? placePopover({ anchor, screenHeight: height, preferredWidth,
    alignment, maxHeight, bounds }) : null
  const entranceStyle = usePanelEntrance(!!placement && placement.maxHeight > 0, placement?.side ?? anchor.edge ?? edgeForTouch(anchor.y + anchor.height / 2, height))
  // On full-width glass sheets the safe area lives inside the surface. Compact menus stop at the safe edge instead.
  const panelStyle = StyleSheet.flatten(style)
  const padding = (side: 'Top' | 'Bottom' | 'Left' | 'Right') => {
    const explicit = side === 'Top' ? panelStyle?.paddingTop : side === 'Bottom' ? panelStyle?.paddingBottom : side === 'Left' ? panelStyle?.paddingLeft : panelStyle?.paddingRight
    const value = explicit ?? (side === 'Top' || side === 'Bottom' ? panelStyle?.paddingVertical : panelStyle?.paddingHorizontal) ?? panelStyle?.padding
    return Math.max(space[4], typeof value === 'number' ? value : space[4])
  }
  const edgePadding = bounds && placement ? {
    paddingTop: padding('Top') + (fullWidth && placement.side === 'top' ? Math.max(0, top - bounds.top) : 0),
    paddingBottom: padding('Bottom') + (fullWidth && placement.side === 'bottom' ? Math.max(0, bounds.bottom - (height - bottom)) : 0),
    paddingLeft: padding('Left') + (fullWidth ? Math.max(0, left - bounds.left) : 0),
    paddingRight: padding('Right') + (fullWidth ? Math.max(0, bounds.right - (width - right)) : 0),
  } : undefined

  return <View ref={hostRef} collapsable={false} style={styles.overlay}
    onLayout={event => hostLayout(event.nativeEvent.layout)} pointerEvents="box-none">
    <Pressable onPress={onClose} style={StyleSheet.absoluteFill} accessibilityRole="button"
      accessibilityLabel="Закрыть" testID={testID ? testID + '-outside' : undefined} />
    {host && placement && placement.maxHeight > 0 && <Animated.View testID={testID} pointerEvents="auto" collapsable={false}
      accessibilityViewIsModal onAccessibilityEscape={onClose}
      style={[styles.position, {
        left: placement.left - host.x, width: placement.width, maxHeight: placement.maxHeight,
        top: placement.top === undefined ? undefined : placement.top - host.y,
        bottom: placement.bottom === undefined ? undefined : host.y + host.height - placement.bottom,
      }, entranceStyle]}>
      {morphHeight ? <MorphingPanel maxHeight={placement.maxHeight} style={style} edgePadding={edgePadding}>{children}</MorphingPanel>
        : detachedMaterial ? <View collapsable={false} style={[styles.panel, { maxHeight: placement.maxHeight, borderColor: 'transparent' }, style, edgePadding]}>
        <GlassSurface variant="panel" isolated pointerEvents="none" clearMaterial={clearPanelMaterial}
          tintColor={clearPanelMaterial ? palette.surface3 : undefined} style={[StyleSheet.absoluteFill, {
          borderRadius: radius.card, borderColor: palette.uiBorder,
        }]}>{null}</GlassSurface>
        <OpticalSurfaceBoundary>{children}</OpticalSurfaceBoundary>
      </View> : <GlassSurface variant="panel" isolated={modal} style={[styles.panel, { maxHeight: placement.maxHeight, borderColor: palette.uiBorder },
        style, edgePadding]}>{children}</GlassSurface>}
    </Animated.View>}
  </View>
}

/** A separate natural-size content layer drives only the frame's height. The
 * glass spans the current animated bounds; anchored placement and keyboard
 * clamping remain owned by PopoverBody. Other consumers are unchanged. */
function MorphingPanel({ maxHeight, style, edgePadding, children }: {
  maxHeight: number; style?: StyleProp<ViewStyle>; edgePadding?: ViewStyle; children: ReactNode
}) {
  const { palette } = useTheme()
  const enabled = useMotionEnabled()
  const height = useSharedValue(0)
  const targetHeight = useRef<number | null>(null)
  const animatedStyle = useAnimatedStyle(() => ({ height: height.get() }))
  const measure = useCallback((event: LayoutChangeEvent) => {
    const next = Math.min(maxHeight, Math.max(0, Math.ceil(event.nativeEvent.layout.height)))
    if (targetHeight.current === next) return
    const first = targetHeight.current === null
    targetHeight.current = next
    height.set(first || !enabled ? next : withSpring(next, {
      damping: 30, stiffness: 350, mass: 0.65, overshootClamping: true, reduceMotion: ReduceMotion.System,
    }))
  }, [enabled, height, maxHeight])
  useLayoutEffect(() => {
    if (!enabled && targetHeight.current !== null) height.set(targetHeight.current)
  }, [enabled, height])
  const backgroundColor = StyleSheet.flatten(style)?.backgroundColor
  return <Animated.View style={[styles.morphFrame, { maxHeight }, animatedStyle]}>
    <GlassSurface variant="panel" isolated pointerEvents="none" style={[StyleSheet.absoluteFill, {
      borderRadius: radius.card, borderColor: palette.uiBorder, backgroundColor,
    }]}>{null}</GlassSurface>
    <View collapsable={false} onLayout={measure} style={[styles.panel, styles.morphContent, style, edgePadding, {
      maxHeight, borderColor: 'transparent', backgroundColor: 'transparent',
    }]}>
      <OpticalSurfaceBoundary>{children}</OpticalSurfaceBoundary>
    </View>
  </Animated.View>
}

/** Edge-docked glass panel with one bounded optical surface; outside stays clear. */
export function AnchoredPopover(props: Props) {
  const { anchor, modal = true, onClose, onDismiss, onRequestClose } = props
  const body = anchor ? <PopoverBody {...props} anchor={anchor} /> : null
  // Keep the native Modal mounted while its visible flag switches off. On
  // iOS React Native delivers onDismiss only after the presentation has ended;
  // removing it conditionally loses this callback and can race navigation.
  return modal ? <Modal visible={!!anchor} transparent animationType="none" presentationStyle="overFullScreen"
    onRequestClose={onRequestClose ?? onClose} onDismiss={onDismiss}>{body}</Modal> : body
}

const styles = StyleSheet.create({
  overlay: { ...StyleSheet.absoluteFill, zIndex: 40 },
  position: { position: 'absolute', zIndex: 1 },
  morphFrame: { width: '100%', overflow: 'hidden', borderRadius: radius.card },
  morphContent: { position: 'absolute', top: 0, left: 0, right: 0 },
  panel: {
    flexShrink: 1, overflow: 'hidden', borderRadius: radius.card,
    borderWidth: StyleSheet.hairlineWidth, padding: space[4], gap: space[2], minHeight: 0,
  },
})
