import type { ReactNode } from 'react'
import { View } from 'react-native'
import { useTheme } from '@/lib/theme'

export function Aurora({ children }: { children?: ReactNode }) {
  const { palette } = useTheme()
  return <View style={{ flex: 1, backgroundColor: palette.background }}>{children}</View>
}
