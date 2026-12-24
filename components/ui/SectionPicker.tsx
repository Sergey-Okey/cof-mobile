import { GlassCard } from './GlassCard'
import { DisclosureIcon, PageBlock } from './WorkspaceMotion'
import { useState } from 'react'
import { Pressable, StyleSheet, Text } from 'react-native'
import ChevronDown from 'lucide-react-native/icons/chevron-down'
import Check from 'lucide-react-native/icons/check'
import { radius, space, type, weight } from '@/constants/theme'
import { selectionFeedback } from '@/lib/uiFeedback'
import { useTheme } from '@/lib/theme'

export function SectionPicker<T extends string>({ label, options, value, onChange }: {
  label: string
  options: readonly T[]
  value: T
  onChange: (value: T) => void
}) {
  const { palette, accent } = useTheme()
  const [open, setOpen] = useState(false)
  return (
    <GlassCard inner noPadding style={styles.box}>
      <Pressable accessibilityRole="button" accessibilityState={{ expanded: open }}
        accessibilityLabel={label + ', ' + value} onPress={() => { selectionFeedback(); setOpen(!open) }} style={styles.row}>
        <Text style={[styles.value, { color: palette.text }]}>{value}</Text>
        <DisclosureIcon open={open}><ChevronDown size={18} color={palette.textSecondary} /></DisclosureIcon>
      </Pressable>
      {open && <PageBlock>{options.map((item) => (
        <Pressable key={item} accessibilityRole="button" accessibilityState={{ selected: item === value }}
          style={({ pressed }) => [styles.row, { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: palette.uiBorder },
            pressed && { backgroundColor: palette.surface2 }]}
          onPress={() => { selectionFeedback(); onChange(item); setOpen(false) }}>
          <Text style={{ color: palette.text, fontSize: type.sm }}>{item}</Text>
          {value === item && <Check size={18} color={accent} />}
        </Pressable>
      ))}</PageBlock>}
    </GlassCard>
  )
}

const styles = StyleSheet.create({
  box: { borderRadius: radius.md },
  row: { minHeight: 46, paddingHorizontal: space[4], flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  value: { fontWeight: weight.medium, fontSize: type.md },
})
