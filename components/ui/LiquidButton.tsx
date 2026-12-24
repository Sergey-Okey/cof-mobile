import { useEffect, useState, type ComponentProps } from 'react'
import { Platform, Pressable, StyleSheet, type ViewStyle } from 'react-native'
import Animated, { Easing, ReduceMotion, useAnimatedStyle, useSharedValue, withSpring, withTiming } from 'react-native-reanimated'

import { motion } from '@/constants/theme'
import { colorMix, parseColor } from '@/components/timi/timiTheme'
import { useTheme } from '@/lib/theme'
import { selectionFeedback } from '@/lib/uiFeedback'
import { hasAppleAuthGlass } from './AppleAuthGlass'
import { GlassSurface, useSharedChromeMaterial } from './GlassSurface'
import { alphaTint, isOpticalButton, NATIVE_GLASS_EDGE_HIGHLIGHTS, type ButtonSurface } from './glassPolicy'
import { useMotionEnabled } from './WorkspaceMotion'
import { liquidPressPaint } from './liquidPressMotion'

const AnimatedPressable = Animated.createAnimatedComponent(Pressable)
type Props = ComponentProps<typeof Pressable> & {
  highlight?: boolean
  feedback?: boolean
  tint?: string
  // Deliberate action/lens/chrome buttons retain regular colored Liquid Glass.
  // Default/neutral/plain internal controls never mount an optical layer.
  surface?: ButtonSurface
  // Explicit bounded control material even inside an existing glass composer.
  independentMaterial?: boolean
}

export function LiquidButton({
  feedback = true, highlight, tint, surface = 'default', independentMaterial = false, style, children, onPress, onPressIn, onPressOut, onTouchCancel, ...props
}: Props) {
  const enabled = useMotionEnabled()
  const { palette, accent, resolved } = useTheme()
  const sharedChrome = useSharedChromeMaterial()
  const plain = surface === 'plain'
  const optical = isOpticalButton(surface)
  const nativeFeedback = optical && enabled && NATIVE_GLASS_EDGE_HIGHLIGHTS && hasAppleAuthGlass()
  const [hovered, setHovered] = useState(false)
  const [pressed, setPressed] = useState(false)
  const shownPressed = pressed && !props.disabled
  const shape = StyleSheet.flatten(typeof style === 'function' ? style({ pressed: shownPressed, hovered }) : style)
  const depth = useSharedValue(0)
  const disabled = Boolean(props.disabled)
  useEffect(() => {
    if (!enabled || disabled) depth.set(0)
  }, [depth, disabled, enabled])
  const plainOpacity = shape?.opacity ?? 1
  const touchStyle = useAnimatedStyle(() => ({
    // Keep the entire press target fixed. Non-optical controls use paint-only
    // feedback and preserve any opacity chosen by their own semantic state.
    opacity: plainOpacity * liquidPressPaint(enabled && !disabled ? depth.get() : 0).plainAlpha,
  }))
  const materialMotion = useAnimatedStyle(() => {
    const paint = liquidPressPaint(enabled && !disabled ? depth.get() : 0)
    return { transform: [{ scaleX: paint.scaleX }, { scaleY: paint.scaleY }] }
  })

  const solidFill = highlight ? colorMix(accent, palette.surface2, 15) : palette.surface2
  const tinted = tint ?? (highlight ? accent : undefined)
  const independentTint = colorMix(palette.text, palette.surface3, resolved === 'dark' ? 52 : 2)
  // Disabled independent lenses retain their distinct neutral material, not the composer's generic pigment.
  const glassTint = independentMaterial ? (props.disabled ? independentTint : tinted ?? independentTint) : props.disabled ? (sharedChrome ? alphaTint(parseColor(palette.text), .30) : undefined) : tinted ?? 'rgba(255,255,255,0.45)'
  const baseStyle: ViewStyle | false = !plain && !optical && {
    backgroundColor: solidFill,
    // A row does not get a decorative frame; callers may add a functional border.
    borderColor: tint ?? (highlight ? colorMix(accent, palette.surface2, 30) : palette.uiBorder),
  }
  const lensRadius = surface === 'lens' ? { borderRadius: 999 } : undefined
  // UIKit drops the material when an ancestor's alpha is less than one.
  const frameShape = optical && Platform.OS === 'ios' && shape?.opacity !== undefined
    ? { ...shape, opacity: 1 } : shape
  function press(down: boolean) {
    if (typeof style === 'function' || typeof children === 'function') setPressed(down && !disabled)
    if (!enabled || disabled) {
      depth.set(0)
      return
    }
    if (optical) {
      // A single spring reverses from its current value on rapid presses.
      // Release softly overshoots, then restores exactly the original shape.
      depth.set(withSpring(down ? 1 : 0, {
        damping: down ? 27 : 17,
        stiffness: down ? 610 : 425,
        mass: down ? 0.48 : 0.56,
        overshootClamping: down,
        reduceMotion: ReduceMotion.System,
      }))
      return
    }
    depth.set(withTiming(down ? 1 : 0, {
      duration: down ? 80 : 155,
      easing: Easing.bezier(...motion.easeStandard),
      reduceMotion: ReduceMotion.System,
    }))
  }

  return (
    <AnimatedPressable {...props}
      onHoverIn={(event) => { setHovered(true); props.onHoverIn?.(event) }}
      onHoverOut={(event) => { setHovered(false); props.onHoverOut?.(event) }}
      onPressIn={(event) => { press(true); onPressIn?.(event) }}
      onPressOut={(event) => { press(false); onPressOut?.(event) }}
      onTouchCancel={(event) => { press(false); onTouchCancel?.(event) }}
      onPress={onPress ? (event) => { if (feedback) selectionFeedback(); onPress(event) } : undefined}
      style={[baseStyle, lensRadius, frameShape, optical && styles.opticalFrame, optical && Platform.OS === 'web' && styles.webStack, !optical && touchStyle]}>
      {optical && (
        <Animated.View pointerEvents="none" accessible={false} importantForAccessibility="no-hide-descendants"
          style={[StyleSheet.absoluteFill, Platform.OS === 'web' && styles.webBackdrop, materialMotion]}>
        <GlassSurface variant="chrome" clearMaterial isolated={independentMaterial} nativeLiquid={independentMaterial} preserveLiquid={independentMaterial} pointerEvents="none" interactive={nativeFeedback && !props.disabled} tintColor={glassTint}
          style={[StyleSheet.absoluteFill, {
            borderRadius: shape?.borderRadius ?? lensRadius?.borderRadius,
            borderTopLeftRadius: shape?.borderTopLeftRadius, borderTopRightRadius: shape?.borderTopRightRadius,
            borderBottomLeftRadius: shape?.borderBottomLeftRadius, borderBottomRightRadius: shape?.borderBottomRightRadius,
          }]}>{null}</GlassSurface>
        </Animated.View>
      )}
      {typeof children === 'function' ? children({ pressed: shownPressed, hovered }) : children}
    </AnimatedPressable>
  )
}

const styles = StyleSheet.create({
  // The pressable shouldn't draw a second perimeter over its optical layer.
  opticalFrame: { borderWidth: 0 },
  webStack: { isolation: 'isolate' } as ViewStyle,
  webBackdrop: { zIndex: -1 },
})
