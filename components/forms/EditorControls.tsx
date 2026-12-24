import type { ReactNode } from 'react'
import { Pressable, StyleSheet, Text, TextInput, View, type TextInputProps } from 'react-native'
import ChevronDown from 'lucide-react-native/icons/chevron-down'
import SlidersHorizontal from 'lucide-react-native/icons/sliders-horizontal'
import { space, type, weight } from '@/constants/theme'
import { EDITOR_CONTROL_RADIUS } from './editorMetrics'
import { useTheme } from '@/lib/theme'
import { LiquidButton } from '@/components/ui/LiquidButton'
import { colorMix } from '@/components/timi/timiTheme'

export function EditorField(props: TextInputProps & { invalid?: boolean }) {
  const { palette } = useTheme()
  const { invalid, multiline, style, ...input } = props
  return <TextInput {...input} multiline={multiline} placeholderTextColor={palette.textMuted}
    style={[styles.input, multiline && styles.multiline, { color: palette.text, backgroundColor: palette.surface2,
      borderColor: invalid ? palette.danger : palette.uiBorder }, style]} />
}

export function EditorButton({ onPress, children, primary = false, danger = false, disabled = false, label }: {
  onPress: () => void; children: ReactNode; primary?: boolean; danger?: boolean; disabled?: boolean; label?: string
}) {
  const { palette } = useTheme()
  return <LiquidButton accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ disabled }}
    disabled={disabled} onPress={onPress} surface="glass" tint={danger ? colorMix(palette.danger, palette.surface2, 24) : primary ? palette.text : palette.surface2}
    highlight={primary || danger} style={styles.button}>
    <Text style={[styles.buttonText, { color: disabled ? palette.textMuted : danger ? palette.danger : primary ? palette.background : palette.text }]}>{children}</Text>
  </LiquidButton>
}

export function EditorActions({ cancel, submit, title, disabled, busy }: {
  cancel: () => void; submit: () => void; title: string; disabled?: boolean; busy?: boolean
}) {
  return <View style={styles.actions}>
    <EditorButton onPress={cancel} disabled={busy}>Отмена</EditorButton>
    <EditorButton onPress={submit} primary disabled={disabled || busy}>{busy ? 'Сохраняем…' : title}</EditorButton>
  </View>
}

export function EditorDetails({ title, open, onToggle, children }: {
  title: string; open: boolean; onToggle: () => void; children: ReactNode
}) {
  const { palette } = useTheme()
  return <View style={styles.details}>
    <Pressable accessibilityRole="button" accessibilityState={{ expanded: open }} onPress={onToggle}
      style={({ pressed }) => [styles.toggle, pressed && { backgroundColor: palette.surface2 }]}>
      <SlidersHorizontal size={18} color={open ? palette.text : palette.textSecondary} />
      <Text style={[styles.toggleLabel, { color: open ? palette.text : palette.textSecondary }]}>{title}</Text>
      <ChevronDown size={16} color={palette.textSecondary} style={{ transform: [{ rotate: open ? '180deg' : '0deg' }] }} />
    </Pressable>
    {open && <View style={styles.detailsContent}>{children}</View>}
  </View>
}

const styles = StyleSheet.create({
  input: { minHeight: 48, borderRadius: EDITOR_CONTROL_RADIUS, borderWidth: 1, paddingHorizontal: space[3], paddingVertical: space[2], fontSize: type.md },
  multiline: { minHeight: 64, textAlignVertical: 'top' },
  actions: { flexDirection: 'row', gap: space[2] },
  button: { flex: 1, minWidth: 0, minHeight: 48, borderRadius: EDITOR_CONTROL_RADIUS,
    alignItems: 'center', justifyContent: 'center', paddingHorizontal: space[3], paddingVertical: space[2] },
  buttonText: { fontSize: type.sm, fontWeight: weight.semibold, textAlign: 'center' },
  details: { gap: space[3] },
  detailsContent: { gap: space[3] },
  toggle: { flexDirection: 'row', minHeight: 44, paddingHorizontal: space[2], gap: space[2], alignItems: 'center', borderRadius: EDITOR_CONTROL_RADIUS },
  toggleLabel: { flex: 1, minWidth: 0, fontSize: type.sm, fontWeight: weight.medium },
})
