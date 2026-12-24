import type { ReactNode } from 'react'
import { StyleSheet, Text, View, type ColorValue } from 'react-native'
import { LiquidButton } from './LiquidButton'
import { radius, space, type, weight } from '@/constants/theme'
import { useTheme } from '@/lib/theme'

/** Shared plain action-list rows. Optional account/details copy does not add another card. */
export function MenuActionRow({ title, icon, subtitle, trailing, danger = false, onPress, testID, label, disabled = false, selected, selectedColor }: {
  title: string; icon?: ReactNode; subtitle?: string; trailing?: ReactNode; danger?: boolean; onPress: () => void; testID?: string; label?: string; disabled?: boolean; selected?: boolean; selectedColor?: ColorValue
}) {
  const { palette } = useTheme()
  return <LiquidButton surface="plain" testID={testID} accessibilityRole="button" accessibilityLabel={label ?? title} disabled={disabled} accessibilityState={{ disabled, selected }} onPress={onPress}
    style={({ pressed }) => [styles.row, !!subtitle && styles.detailed, selected && { backgroundColor: selectedColor ?? palette.surface2 }, pressed && { backgroundColor: palette.surface2 }, disabled && { opacity: .68 }]}>
    {!!icon && <View pointerEvents="none" style={styles.leading}>{icon}</View>}
    <View pointerEvents="none" style={styles.copy}>
      <Text numberOfLines={1} style={[styles.title, { color: danger ? palette.danger : palette.text }]}>{title}</Text>
      {!!subtitle && <Text numberOfLines={1} style={[styles.subtitle, { color: palette.textSecondary }]}>{subtitle}</Text>}
    </View>
    {!!trailing && <View pointerEvents="none">{trailing}</View>}
  </LiquidButton>
}
const styles = StyleSheet.create({
  row: { minHeight: 44, borderRadius: radius.card - space[4], paddingHorizontal: space[3], paddingVertical: space[2], flexDirection: 'row', alignItems: 'center', gap: space[2] },
  detailed: { minHeight: 60 }, leading: { alignItems: 'center', justifyContent: 'center', minWidth: 20 },
  copy: { flex: 1, minWidth: 0, gap: space[1] }, title: { fontSize: type.sm, fontWeight: weight.medium }, subtitle: { fontSize: type.xs },
})
