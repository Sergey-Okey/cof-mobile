import { colorMix } from '@/components/timi/timiTheme'
import { useTheme } from '@/lib/theme'

/** Softer solid inner surfaces, one neutral outer optical material. */
export function useNotificationAppearance() {
  const { palette, resolved } = useTheme()
  const dark = resolved === 'dark'
  return {
    row: colorMix(palette.text, palette.surface2, dark ? 10 : 2),
    glassTint: colorMix(palette.text, palette.surface3, dark ? 49 : 2),
  }
}
