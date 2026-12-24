import { StyleSheet, Text, View } from 'react-native'
import { useRouter } from 'expo-router'
import ChevronLeft from 'lucide-react-native/dist/esm/icons/chevron-left.mjs'

import { radius, space, type, weight } from '@/constants/theme'
import { LiquidButton } from './LiquidButton'
import { GlassSurface } from './GlassSurface'
import { useTheme } from '@/lib/theme'

export const BACK_HEADER_HEIGHT = space[2] + space[11] + space[3]

export function BackHeader({ title, floating = false, horizontalInset = space[3] }: { title: string; floating?: boolean; horizontalInset?: number }) {
  const router = useRouter()
  const { palette } = useTheme()
  return (
    <View style={[styles.row, floating && [styles.floating, { left: horizontalInset, right: horizontalInset }]]} pointerEvents="box-none" collapsable={false} testID="cof-back-header">
      <LiquidButton
        accessibilityRole="button"
        accessibilityLabel="Назад"
        onPress={() => {
          if (router.canGoBack()) router.back()
          else router.replace('/(tabs)/board')
        }}
        surface={floating ? 'plain' : 'default'} style={styles.back}
      >
        {floating && <GlassSurface variant="chrome" clearMaterial nativeLiquid pointerEvents="none" style={[StyleSheet.absoluteFill, { borderRadius: radius.pill }]}>{null}</GlassSurface>}
        <View pointerEvents="none" style={styles.foreground}><ChevronLeft size={22} color={palette.text} /></View>
      </LiquidButton>
      {floating ? <View pointerEvents="none" style={styles.titleIsland}>
        <GlassSurface variant="chrome" clearMaterial nativeLiquid pointerEvents="none" style={[StyleSheet.absoluteFill, { borderRadius: radius.pill }]}>{null}</GlassSurface>
        <Text accessibilityRole="header" numberOfLines={1} style={[styles.title, styles.foreground, { color: palette.text, flex: 0 }]}>{title}</Text>
      </View> : <Text accessibilityRole="header" style={[styles.title, { color: palette.text }]}>{title}</Text>}
    </View>
  )
}

const styles = StyleSheet.create({
  row: {
    backgroundColor: 'transparent',
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[2],
    paddingTop: space[2],
    paddingBottom: space[3],
  },
  floating: { position: 'absolute', top: 0, zIndex: 25, height: BACK_HEADER_HEIGHT },
  titleIsland: { flexShrink: 1, minWidth: 0, minHeight: space[11], justifyContent: 'center', paddingHorizontal: space[3], borderRadius: radius.pill },
  back: {
    borderRadius: space[11],
    width: space[11],
    height: space[11],
    alignItems: 'center',
    justifyContent: 'center',
  },
  foreground: { position: 'relative', zIndex: 1 },
  title: {
    flex: 1,
    fontSize: type.xl,
    fontWeight: weight.bold,
  },
})
