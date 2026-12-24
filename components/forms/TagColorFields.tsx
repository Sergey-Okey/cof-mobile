import { useState } from 'react'
import { Pressable, StyleSheet, Text, View } from 'react-native'
import Check from 'lucide-react-native/icons/check'
import { radius, space, type } from '@/constants/theme'
import { normalizeAccentColor } from '@/lib/settingsColors'
import { TAG_COLORS } from '@/lib/tags'
import { useTheme } from '@/lib/theme'
import { inkFor } from '@/components/timi/timiTheme'
import { EditorField } from './EditorControls'
import { EDITOR_CONTROL_RADIUS } from './editorMetrics'

export function TagColorFields({ color, onChange, disabled }: { color: string; onChange: (value: string) => void; disabled?: boolean }) {
  const { palette, accent } = useTheme()
  const [custom, setCustom] = useState('')
  const customValue = normalizeAccentColor(custom)
  const choices = [...new Set([...TAG_COLORS, accent])]
  return <View style={styles.group}>
    <View accessibilityLabel="Цвет тега" style={styles.colors}>{choices.map(value => (
      <Pressable key={value} accessibilityRole="button" accessibilityLabel={'Цвет ' + value} disabled={disabled}
        accessibilityState={{ selected: color === value }} onPress={() => onChange(value)}
        style={[styles.color, { backgroundColor: value, borderColor: color === value ? palette.text : palette.uiBorder }]}>
        {color === value && <Check size={18} color={inkFor(value)} />}
      </Pressable>
    ))}</View>
    <View style={styles.custom}>
      <View style={[styles.marker, { backgroundColor: color }]} />
      <EditorField style={{ flex: 1 }} value={custom} onChangeText={setCustom} placeholder="Свой цвет · #7C3AED" autoCapitalize="characters"
        maxLength={7} editable={!disabled} accessibilityLabel="Свой цвет" />
      <Pressable disabled={disabled || !customValue} accessibilityRole="button" accessibilityLabel="Применить свой цвет"
        onPress={() => { if (customValue) onChange(customValue); setCustom('') }}
        style={[styles.apply, { backgroundColor: palette.surface2, borderColor: palette.uiBorder, opacity: customValue ? 1 : 0.5 }]}>
        <Check size={18} color={palette.text} />
      </Pressable>
    </View>
    {!!custom && !customValue && <Text style={{ color: palette.textMuted, fontSize: type.xs }}>Введите HEX-цвет: #RGB или #RRGGBB.</Text>}
  </View>
}
const styles = StyleSheet.create({
  group: { gap: space[2] }, colors: { flexDirection: 'row', flexWrap: 'wrap', gap: space[2] },
  color: { borderWidth: 2, width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  custom: { flexDirection: 'row', alignItems: 'center', gap: space[2] },
  marker: { width: 20, height: 20, borderRadius: radius.pill },
  apply: { width: 48, height: 48, borderRadius: EDITOR_CONTROL_RADIUS, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
})
