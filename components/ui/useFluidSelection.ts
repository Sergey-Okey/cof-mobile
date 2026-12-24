import { useCallback, useLayoutEffect, useMemo, useRef, useState, type ComponentRef } from 'react'
import { PanResponder, View, type GestureResponderEvent, type LayoutChangeEvent, type PanResponderGestureState } from 'react-native'
import { ReduceMotion, useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated'
import { useMotionEnabled } from './WorkspaceMotion'

type Slot = { x: number; width: number }
type Config = { count: number; selected: number; disabled: boolean; motion: boolean; onSelect: (index: number) => void }
const centerOf = ({ x, width }: Slot) => x + width / 2
const clamp = (n: number, min: number, max: number) => Math.min(max, Math.max(min, n))
const spring = { damping: 24, stiffness: 440, mass: 0.62, reduceMotion: ReduceMotion.System } as const
const pressSpring = { damping: 29, stiffness: 560, mass: 0.54, reduceMotion: ReduceMotion.System } as const
const navSpring = { damping: 26, stiffness: 325, mass: 0.78, reduceMotion: ReduceMotion.System } as const
const leadingSpring = { damping: 25, stiffness: 420, mass: 0.60, reduceMotion: ReduceMotion.System } as const
const trailingSpring = { damping: 22, stiffness: 205, mass: 0.78, reduceMotion: ReduceMotion.System } as const

/** A controlled pill: one horizontal gesture, actual laid-out items, no route changes until release. */
export function useFluidSelection({ count, selected, disabled = false, onSelect, inset = 2, navigation = false }: {
  count: number; selected: number; disabled?: boolean; onSelect: (index: number) => void; inset?: number; navigation?: boolean
}) {
  const motion = useMotionEnabled()
  const config = useRef<Config>({ count, selected, disabled, motion, onSelect })
  const row = useRef<ComponentRef<typeof View>>(null)
  const rowRef = useCallback((element: ComponentRef<typeof View> | null) => { row.current = element }, [])
  const rowSize = useRef({ width: 0, height: 0, pageX: 0 })
  const slots = useRef(new Map<number, Slot>())
  const drag = useRef(false)
  const suppressUntil = useRef(0)
  const previewRef = useRef<number | null>(null)
  const [previewIndex, setPreviewIndex] = useState<number | null>(null)
  const releaseTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const center = useSharedValue(0)
  const rowBound = useSharedValue(0)
  const leftEdge = useSharedValue(0)
  const rightEdge = useSharedValue(0)
  const slideDirection = useSharedValue(1)
  const lastFinger = useRef<number | null>(null)
  const width = useSharedValue(0)
  const lift = useSharedValue(1)

  const preview = useCallback((index: number | null) => {
    if (previewRef.current === index) return
    previewRef.current = index
    setPreviewIndex(index)
  }, [])

  const geometry = useCallback((): Slot[] => {
    const n = config.current.count
    const fallbackWidth = rowSize.current.width / Math.max(1, n)
    return Array.from({ length: n }, (_, index) => slots.current.get(index) ?? { x: index * fallbackWidth, width: fallbackWidth })
  }, [])

  const measure = useCallback(() => {
    row.current?.measureInWindow((x, _y, w, h) => {
      if (!Number.isFinite(x) || !w || !h) return
      rowSize.current.pageX = x
    })
  }, [])

  const snap = useCallback((index: number, down = false, immediate = false) => {
    const slot = geometry()[index]
    if (!slot || slot.width <= 0) return
    const nextWidth = Math.max(0, slot.width - inset * 2)
    const x = centerOf(slot)
    const left = x - nextWidth / 2, right = x + nextWidth / 2
    if (!config.current.motion || immediate) {
      center.set(x); width.set(nextWidth); lift.set(1)
      leftEdge.set(left); rightEdge.set(right)
    } else {
      const curve = navigation ? navSpring : spring
      center.set(withSpring(x, curve)); width.set(withSpring(nextWidth, curve))
      if (navigation) {
        const current = (leftEdge.get() + rightEdge.get()) / 2
        const direction = Math.abs(x-current) < 1 ? slideDirection.get() : x >= current ? 1 : -1
        slideDirection.set(direction)
        leftEdge.set(withSpring(left, direction > 0 ? trailingSpring : leadingSpring))
        rightEdge.set(withSpring(right, direction > 0 ? leadingSpring : trailingSpring))
      }
      lift.set(withSpring(down ? 1.045 : 1, pressSpring))
    }
  }, [center, width, lift, geometry, inset, leftEdge, rightEdge, slideDirection, navigation])

  const clearRelease = useCallback(() => {
    if (releaseTimer.current) clearTimeout(releaseTimer.current)
    releaseTimer.current = null
  }, [])
  const cancel = useCallback(() => {
    clearRelease()
    drag.current = false; lastFinger.current = null
    preview(null)
    snap(config.current.selected)
  }, [preview, snap, clearRelease])

  const commit = useCallback((index: number) => {
    clearRelease(); drag.current = false; lastFinger.current = null; preview(index); snap(index)
    config.current.onSelect(index)
    // If navigation was prevented, gracefully return to the real selected page.
    releaseTimer.current = setTimeout(cancel, 260)
  }, [clearRelease, preview, snap, cancel])
  useLayoutEffect(() => clearRelease, [clearRelease])

  const itemAt = useCallback((localX: number) => {
    const list = geometry()
    if (!list.length) return -1
    let closest = 0
    for (let i = 1; i < list.length; i++) {
      if (Math.abs(localX - centerOf(list[i])) < Math.abs(localX - centerOf(list[closest]))) closest = i
    }
    return closest
  }, [geometry])

  const follow = useCallback((gesture: PanResponderGestureState) => {
    const list = geometry()
    if (!list.length || !rowSize.current.width) return
    if (Math.abs(gesture.dy) > rowSize.current.height + 16) {
      preview(null); snap(config.current.selected); return
    }
    // gestureState coordinates are screen/page coordinates; subtract the measured row origin.
    const localX = gesture.moveX - rowSize.current.pageX
    const first = centerOf(list[0])
    const last = centerOf(list[list.length - 1])
    const x = clamp(localX, Math.min(first, last), Math.max(first, last))
    // Interpolate neighboring widths so lens has no jumps across unequal cells.
    const sorted = [...list].sort((a, b) => centerOf(a) - centerOf(b))
    let nextWidth = sorted[0].width
    for (let i = 1; i < sorted.length; i++) {
      const a = sorted[i - 1], b = sorted[i]
      if (x >= centerOf(a)) {
        const t = clamp((x - centerOf(a)) / Math.max(1, centerOf(b) - centerOf(a)), 0, 1)
        nextWidth = a.width + (b.width - a.width) * t
      }
    }
    preview(itemAt(x))
    // Finger position is direct, not lagged by an animation; settle via spring after release.
    center.set(x)
    const baseWidth = Math.max(0, nextWidth - inset * 2)
    width.set(baseWidth)
    if (navigation) {
      const previous = lastFinger.current ?? x - gesture.dx
      const direction = Math.abs(x - previous) > 0.5 ? x >= previous ? 1 : -1 : slideDirection.get()
      lastFinger.current = x
      slideDirection.set(direction)
      const left = x - baseWidth / 2, right = x + baseWidth / 2
      // Leading edge tracks the finger instantly. The other edge carries
      // momentum; when the gesture reverses their roles switch naturally.
      if (!config.current.motion) { leftEdge.set(left); rightEdge.set(right) }
      else if (direction > 0) { rightEdge.set(right); leftEdge.set(withSpring(left, trailingSpring)) }
      else { leftEdge.set(left); rightEdge.set(withSpring(right, trailingSpring)) }
    }
    lift.set(config.current.motion ? withSpring(1.045, pressSpring) : 1)
  }, [center, width, lift, geometry, itemAt, preview, snap, inset, leftEdge, rightEdge, slideDirection, navigation])

  useLayoutEffect(() => {
    const old = config.current
    config.current = { count, selected, disabled, motion, onSelect }
    if (old.count !== count) slots.current.clear()
    if (old.selected !== selected || old.disabled !== disabled || old.count !== count || old.motion !== motion) cancel()
  }, [count, selected, disabled, motion, onSelect, cancel])

  const onRowLayout = useCallback((event: LayoutChangeEvent) => {
    const { width: w, height: h } = event.nativeEvent.layout
    if (!w || !h) return
    if (rowSize.current.width !== w) slots.current.clear()
    rowSize.current.width = w; rowSize.current.height = h; rowBound.set(w)
    measure()
    if (!drag.current) snap(config.current.selected, false, true)
  }, [measure, snap, rowBound])

  const onItemLayout = useCallback((index: number, event: LayoutChangeEvent) => {
    const { x, width: w } = event.nativeEvent.layout
    if (w <= 0) return
    slots.current.set(index, { x, width: w })
    if (!drag.current) snap(config.current.selected, false, true)
  }, [snap])

  const pressIn = useCallback((index: number) => {
    if (config.current.disabled || drag.current) return
    clearRelease()
    suppressUntil.current = 0
    measure()
    preview(index)
    snap(index, true)
  }, [measure, preview, snap, clearRelease])
  const pressOut = useCallback(() => {
    if (drag.current) return
    clearRelease()
    // React Native delivers pressOut before press. Give a valid commit a chance
    // to land instead of bouncing to the previous slot for a frame.
    releaseTimer.current = setTimeout(cancel, 80)
  }, [cancel, clearRelease])
  const press = useCallback((index: number) => {
    if (config.current.disabled || drag.current || Date.now() < suppressUntil.current) return
    commit(index)
  }, [commit])

  const canCapture = useCallback((_: GestureResponderEvent, g: PanResponderGestureState) =>
    !config.current.disabled && config.current.count > 1 &&
    g.numberActiveTouches === 1 && Math.abs(g.dx) > 8 && Math.abs(g.dx) > Math.abs(g.dy) * 1.45, [])
  const onGrant = useCallback((_: GestureResponderEvent, g: PanResponderGestureState) => {
    drag.current = true; lastFinger.current = null
    follow(g)
  }, [follow])
  const suppressAndCancel = useCallback(() => {
    suppressUntil.current = Date.now() + 180
    cancel()
  }, [cancel])
  const onStart = useCallback((_: GestureResponderEvent, g: PanResponderGestureState) => {
    if (g.numberActiveTouches !== 1) suppressAndCancel()
  }, [suppressAndCancel])
  const onMove = useCallback((_: GestureResponderEvent, g: PanResponderGestureState) => {
    if (drag.current && g.numberActiveTouches === 1) follow(g); else cancel()
  }, [follow, cancel])
  const onRelease = useCallback((event: GestureResponderEvent, g: PanResponderGestureState) => {
    const releaseX = event.nativeEvent.changedTouches?.[0]?.pageX ?? g.moveX
    const localX = releaseX - rowSize.current.pageX
    const inside = Math.abs(g.dy) <= rowSize.current.height + 16 && localX >= -24 && localX <= rowSize.current.width + 24
    const index = drag.current && inside && !config.current.disabled ? itemAt(localX) : -1
    suppressUntil.current = Date.now() + 180
    if (index >= 0) commit(index)
    else cancel()
  }, [itemAt, commit, cancel])

  // PanResponder.create stores callbacks; it does not invoke them at render time.
  // eslint-disable-next-line react-hooks/refs
  const responders = useMemo(() => PanResponder.create({
    onMoveShouldSetPanResponderCapture: canCapture,
    onPanResponderGrant: onGrant,
    onPanResponderStart: onStart,
    onPanResponderMove: onMove,
    onPanResponderRelease: onRelease,
    onPanResponderReject: suppressAndCancel,
    onPanResponderTerminate: suppressAndCancel,
    onPanResponderTerminationRequest: () => true,
    onShouldBlockNativeResponder: () => false,
  }).panHandlers, [canCapture, onGrant, onStart, onMove, onRelease, suppressAndCancel])
  const lensStyle = useAnimatedStyle(() => {
    const base = width.get()
    if (!navigation) return {width:base, transform:[{translateX:center.get()-base/2},{scaleY:lift.get()}]}
    const left = leftEdge.get(), right = rightEdge.get()
    const w = Math.max(0, Math.min(rowBound.get(), Math.max(base * 0.86, Math.min(base * 1.48, right - left))))
    const headAlignedX = slideDirection.get() > 0 ? right - w : left
    const x = Math.max(0, Math.min(rowBound.get() - w, headAlignedX))
    const stretch = base > 0 ? Math.max(0, w / base - 1) : 0
    return {width:w, transform:[{translateX:x},{scaleY:lift.get() * (motion ? 1 - stretch * 0.20 : 1)}]}
  })
  return { rowRef, onRowLayout, onItemLayout, pressIn, pressOut, press, responders, previewIndex, lensStyle }
}