import { StyleSheet } from 'react-native'
import type { useFluidSelection } from './useFluidSelection'
import Animated from 'react-native-reanimated'
import { radius } from '@/constants/theme'
import { colorMix } from '@/components/timi/timiTheme'
import { useTheme } from '@/lib/theme'
import { GlassSurface } from './GlassSurface'

/** A single movable optical surface, deliberately touch-transparent. */
export function FluidSelectionLens({ motionStyle, insetY = 2, prominent = false }: {
  motionStyle: ReturnType<typeof useFluidSelection>['lensStyle']; insetY?: number; prominent?: boolean
}) {
  const { palette, accent, resolved } = useTheme()
  const tint = colorMix(accent, palette.surface2, resolved === 'dark' ? 23 : 15)
  return (
    <Animated.View pointerEvents="none" accessible={false} importantForAccessibility="no-hide-descendants"
      style={[styles.position, { top: insetY, bottom: insetY }, motionStyle]}>
      <GlassSurface variant="chrome" clearMaterial={prominent} tintColor={prominent ? colorMix(accent, palette.text, 56) : tint}
        style={styles.material}>{null}</GlassSurface>
    </Animated.View>
  )
}
const styles = StyleSheet.create({
  position: { position: 'absolute', left: 0 },
  material: { ...StyleSheet.absoluteFill, borderRadius: radius.pill },
})