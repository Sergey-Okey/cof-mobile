import { Pressable, StyleSheet, View } from 'react-native'
import X from 'lucide-react-native/icons/x'
import { radius, space } from '@/constants/theme'
import { useTheme } from '@/lib/theme'

/** One shared dismiss control for sheets, popovers, and toasts. */
export function PanelCloseButton({ onPress, label = 'Закрыть', testID, disabled = false, appearance = 'plain', fill, pressedFill }: { onPress: () => void; label?: string; testID?: string; disabled?: boolean; appearance?: 'plain' | 'filled'; fill?: string; pressedFill?: string }) {
  const { palette } = useTheme()
  return <Pressable testID={testID} accessibilityLabel={label} accessibilityRole="button" accessibilityState={{ disabled }} disabled={disabled}
    onPress={() => { if (__DEV__ && testID?.startsWith('cof-')) console.info('[COF UI island-v10] action', testID); onPress() }}
    style={({ pressed }) => [styles.close, appearance === 'filled' && { backgroundColor: fill ?? palette.surface2, borderRadius: radius.pill }, pressed && { backgroundColor: pressedFill ?? (appearance === 'filled' ? palette.surface3 : palette.surface2) }, disabled && { opacity: .5 }]}>
    <View pointerEvents="none"><X size={18} color={palette.textSecondary} strokeWidth={2} /></View>
  </Pressable>
}
const styles = StyleSheet.create({ close: { width: 44, height: 44, borderRadius: radius.outerPanel - space[5], alignItems: 'center', justifyContent: 'center' } })
