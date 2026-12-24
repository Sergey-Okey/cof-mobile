import { useEffect } from 'react'
import { StyleSheet, Text, View } from 'react-native'
import Animated, { cancelAnimation, Easing, useAnimatedStyle, useSharedValue, withRepeat, withTiming } from 'react-native-reanimated'
import Lock from 'lucide-react-native/dist/esm/icons/lock-keyhole.mjs'

import { LiquidButton } from '@/components/ui/LiquidButton'
import { GlassCard } from '@/components/ui/GlassCard'
import { useMotionEnabled } from '@/components/ui/WorkspaceMotion'
import { radius, space, type, weight } from '@/constants/theme'
import { useTheme } from '@/lib/theme'

export function AppearanceGate({ onOpenPlans }: { onOpenPlans: () => void }) {
  const { palette } = useTheme()
  const enabled = useMotionEnabled()
  const drift = useSharedValue(0)
  useEffect(() => {
    if (enabled) drift.set(withRepeat(withTiming(1, { duration: 14_000, easing: Easing.inOut(Easing.sin) }), -1, true))
    else drift.set(0)
    return () => cancelAnimation(drift)
  }, [enabled, drift])
  const mistStyle = useAnimatedStyle(() => ({ transform: [{ translateX: -16 + 32 * drift.get() }, { translateY: -10 + 20 * drift.get() }, { scale: 1.02 + 0.06 * drift.get() }] }))
  return (
    <GlassCard noPadding testID="settings-subscription-gate" style={[styles.shell, { borderColor: palette.uiBorder }]}>
      <View pointerEvents="none" style={styles.skeleton} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        {Array.from({ length: 6 }, (_, index) => <View key={index} style={[styles.placeholder, { backgroundColor: palette.surface2 }]}><View style={[styles.short, { backgroundColor: palette.surface3 }]} /><View style={[styles.long, { backgroundColor: palette.surface3 }]} /></View>)}
      </View>
      <Animated.View pointerEvents="none" style={[styles.mist, { backgroundColor: palette.surface3 }, mistStyle]} />
      <View style={[styles.message, { backgroundColor: palette.surface }]}>
        <View style={[styles.icon, { backgroundColor: palette.surface2 }]}><Lock size={19} color={palette.textSecondary} /></View>
        <Text accessibilityRole="header" style={[styles.title, { color: palette.text }]}>Оформление</Text>
        <Text style={{ color: palette.textSecondary, textAlign: 'center' }}>Доступно по подписке</Text>
        <LiquidButton accessibilityRole="button" onPress={onOpenPlans} surface="plain" style={[styles.button, { backgroundColor: palette.text }]}>
          <Text style={{ fontSize: type.sm, fontWeight: weight.semibold, textAlign: 'center', color: palette.background }}>Оформить подписку</Text>
        </LiquidButton>
      </View>
    </GlassCard>
  )
}
const styles = StyleSheet.create({
  shell: { borderWidth: StyleSheet.hairlineWidth, borderRadius: radius.card, minHeight: 340, overflow: 'hidden', alignItems: 'center', justifyContent: 'center', padding: space[5] },
  skeleton: { ...StyleSheet.absoluteFill, flexDirection: 'row', flexWrap: 'wrap', gap: space[3], padding: space[4], opacity: 0.42 },
  placeholder: { flexBasis: '47%', flexGrow: 1, minHeight: 90, borderRadius: radius.card - space[4], padding: space[3], gap: space[4] },
  short: { width: '30%', height: 4, borderRadius: 2 },
  long: { width: '63%', height: 4, borderRadius: 2 },
  mist: { width: '125%', height: '85%', borderRadius: radius.pill, position: 'absolute', opacity: 0.36 },
  message: { borderRadius: radius.card - space[5], padding: space[4], gap: space[2], alignItems: 'center' },
  icon: { width: 40, height: 40, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center' },
  title: { fontSize: type.xl, fontWeight: weight.bold, textAlign: 'center' },
  button: { minHeight: 44, paddingHorizontal: space[4], paddingVertical: space[2], borderRadius: radius.pill, justifyContent: 'center', marginTop: space[2] },
})
