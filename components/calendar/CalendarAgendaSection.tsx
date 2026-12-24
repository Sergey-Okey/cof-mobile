import { useState, type ReactNode } from 'react'
import { StyleSheet, Text, View, type GestureResponderEvent } from 'react-native'
import ChevronDown from 'lucide-react-native/icons/chevron-down'
import Plus from 'lucide-react-native/icons/plus'
import { GlassCard } from '@/components/ui/GlassCard'
import { LiquidButton } from '@/components/ui/LiquidButton'
import { DisclosureIcon, PageBlock } from '@/components/ui/WorkspaceMotion'
import { radius, space, type, weight } from '@/constants/theme'
import { useTheme } from '@/lib/theme'

export function CalendarAgendaSection({ title, children, actionLabel, onAction, order }: {
  title: string
  children: ReactNode
  actionLabel?: string
  onAction?: (event: GestureResponderEvent) => void
  order?: number
}) {
  const { palette } = useTheme()
  const [open, setOpen] = useState(false)
  return (
    <GlassCard order={order} noPadding style={styles.card}>
      <View style={styles.header}>
        <LiquidButton surface="plain" style={styles.trigger} accessibilityRole="button"
          accessibilityLabel={title} accessibilityState={{ expanded: open }}
          onPress={() => setOpen(value => !value)}>
          <Text style={[styles.label, { color: palette.text }]}>{title}</Text>
          <DisclosureIcon open={open}><ChevronDown color={palette.textSecondary} size={16} /></DisclosureIcon>
        </LiquidButton>
        {onAction && <LiquidButton surface="plain" style={styles.action} accessibilityRole="button"
          accessibilityLabel={actionLabel} onPress={onAction}>
          <Plus color={palette.textSecondary} size={22} />
        </LiquidButton>}
      </View>
      {open && <PageBlock style={styles.body}>{children}</PageBlock>}
    </GlassCard>
  )
}

const styles = StyleSheet.create({
  card: { paddingHorizontal: space[3], paddingVertical: space[3], borderRadius: radius.outerPanel },
  header: { flexDirection: 'row', alignItems: 'center', gap: space[1], paddingHorizontal: space[1] },
  trigger: { flex: 1, minWidth: 0, minHeight: 44, flexDirection: 'row', alignItems: 'center',
    justifyContent: 'space-between', paddingHorizontal: space[1], gap: space[2], borderRadius: radius.sm },
  label: { flexShrink: 1, fontSize: type.md, fontWeight: weight.semibold },
  action: { width: 44, height: 44, borderRadius: radius.sm, justifyContent: 'center', alignItems: 'center' },
  body: { paddingTop: space[2], gap: space[2] },
})
