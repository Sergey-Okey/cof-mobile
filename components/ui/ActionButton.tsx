import type { ReactNode } from 'react'
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native'
import { ActionPressable } from './ActionPressable'
import { ACTION_BUTTON_HEIGHT, ACTION_BUTTON_RADIUS } from './actionButtonMetrics'
import { space, type, weight } from '@/constants/theme'
import { useTheme } from '@/lib/theme'

export type ActionButtonProps = { label: string; accessibilityLabel?: string; testID?: string; onPress: () => void; icon?: ReactNode; variant?: 'primary' | 'secondary' | 'danger'; loading?: boolean; disabled?: boolean }
/** One action button, extracted unchanged from the approved sign-in component. */
export function ActionButton({ label, accessibilityLabel, testID, onPress, icon, variant = 'primary', loading = false, disabled = false }: ActionButtonProps) {
  const { palette } = useTheme()
  const primary = variant === 'primary'
  const danger = variant === 'danger'
  const color = primary || danger ? palette.background : palette.text
  const fill = danger ? palette.danger : primary ? palette.accent : palette.surface2
  return (
    <ActionPressable onPress={onPress} disabled={disabled || loading} testID={testID} accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label} accessibilityState={{ disabled: disabled || loading, busy: loading }}
      style={[styles.button, { backgroundColor: fill, borderColor: primary || danger ? fill : palette.uiBorder, borderWidth: StyleSheet.hairlineWidth }, disabled && !loading && styles.disabled]}>
      {loading ? <ActivityIndicator size="small" color={color} /> : icon ? <View pointerEvents="none" style={styles.icon}>{icon}</View> : null}
      <Text style={[styles.label, { color }]}>{label}</Text>
    </ActionPressable>
  )
}
const styles = StyleSheet.create({
  button: { overflow: 'hidden', minHeight: ACTION_BUTTON_HEIGHT, borderRadius: ACTION_BUTTON_RADIUS, flexDirection: 'row', gap: space[2], alignItems: 'center', justifyContent: 'center', padding: space[2] },
  icon: { flexShrink: 0, alignItems: 'center', justifyContent: 'center' },
  disabled: { opacity: 0.45 },
  label: { flexShrink: 1, textAlign: 'center', fontSize: type.md, lineHeight: 20, fontWeight: weight.semibold },
})
