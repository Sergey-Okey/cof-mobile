// Тематические стили: фабрика на уровне модуля + useMemo по палитре.
// Так StyleSheet создаётся один раз на тему, а не на каждый рендер.
import { useMemo } from 'react'

import type { colors as DarkColors } from '@/constants/theme'
import { useTheme } from '@/lib/theme'

export type Palette = typeof DarkColors

export function useThemedStyles<T>(factory: (palette: Palette, accent: string) => T): T {
  const { palette, accent } = useTheme()
  return useMemo(() => factory(palette, accent), [factory, palette, accent])
}
