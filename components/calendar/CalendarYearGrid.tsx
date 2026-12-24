import { useState } from 'react'
import { LiquidButton } from '@/components/ui/LiquidButton'
import { PageBlock } from '@/components/ui/WorkspaceMotion'
import { StyleSheet, Text, View } from 'react-native'
import { colorMix } from '@/components/timi/timiTheme'
import { radius, space, type, weight } from '@/constants/theme'
import { WEEKDAYS_RU, type YearMonthSummary } from '@/lib/calendar'
import { plural } from '@/lib/product'
import { useTheme } from '@/lib/theme'

const LEVEL_OPACITY: Record<number, number> = { 1: 0.45, 2: 0.6, 3: 0.8, 4: 1 }
const LEVEL_TINT: Record<number, number> = { 1: 12, 2: 24, 3: 40, 4: 60 }

/** Two equal columns and six aligned rows in each miniature calendar, matching mobile web. */
export function CalendarYearGrid({ months, activeMonth, onSelectMonth }: {
  months: YearMonthSummary[]
  activeMonth: number
  onSelectMonth: (month: number) => void
}) {
  const { accent, palette } = useTheme()
  const [current] = useState(() => new Date())
  return (
    <View style={styles.grid}>
      {months.map((month, index) => {
        const active = month.month === activeMonth
        const past = month.year * 12 + month.month < current.getFullYear() * 12 + current.getMonth()
        const activity = month.eventCount ? `${month.eventCount} ${plural(month.eventCount, 'дело', 'дела', 'дел')}` : ''
        const fill = active ? colorMix(accent, palette.surface, 8)
          : past ? colorMix(palette.surface, palette.background, 78) : palette.surface
        const border = active ? colorMix(accent, palette.uiBorder, 62) : palette.uiBorder
        const slots = Array.from({ length: 42 }, (_, dayIndex) => month.days[dayIndex - month.leadingBlanks])
        return (
          <PageBlock key={month.month} order={Math.floor(index / 2)} style={styles.slot}>
            <LiquidButton surface="glass" tint={fill}
              onPress={() => onSelectMonth(month.month)}
              accessibilityRole="button" accessibilityState={{ selected: active }}
              accessibilityLabel={`${month.label} ${month.year}${activity ? ', ' + activity : ''}`}
              style={[styles.card, { borderColor: border }]}>
              <View style={styles.head}>
                <Text numberOfLines={1} style={[styles.title, {color: active ? accent : past ? palette.textMuted : palette.text},
                  past && { textDecorationLine: 'line-through' }]}>{month.label}</Text>
                <View style={styles.headMeta}>
                  {!!activity && <Text style={[styles.count, { color: palette.textMuted }]}>{activity}</Text>}
                  {active && <View style={[styles.badge, { backgroundColor: colorMix(accent, 'rgba(0,0,0,0)', 14) }]}>
                    <Text style={[styles.badgeText, { color: accent }]}>Активный</Text>
                  </View>}
                </View>
              </View>
              <View style={styles.miniRow}>
                {WEEKDAYS_RU.map(day => <View key={day} style={styles.weekCell}>
                  <Text style={[styles.weekday, { color: palette.textMuted }]}>{day}</Text>
                </View>)}
              </View>
              {Array.from({ length: 6 }, (_, weekIndex) => (
                <View key={weekIndex} style={styles.miniRow}>
                  {slots.slice(weekIndex * 7, weekIndex * 7 + 7).map((day, column) => (
                    <View key={column} style={styles.miniCell}>
                      {!!day && <>
                        {day.level > 0 && <View style={[styles.activity, { backgroundColor: colorMix(accent, palette.surface2, LEVEL_TINT[day.level] ?? 12),
                          opacity: LEVEL_OPACITY[day.level] ?? 1 }]} />}
                        <Text style={[styles.miniNum, { color: day.level === 4 ? palette.text : palette.textSecondary },
                          day.level === 4 && { fontWeight: weight.semibold }]}>{day.day}</Text>
                      </>}
                    </View>
                  ))}
                </View>
              ))}
            </LiquidButton>
          </PageBlock>
        )
      })}
    </View>
  )
}

const styles = StyleSheet.create({
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: space[3] },
  slot: { flexGrow: 1, minWidth: 0, flexBasis: '45%' },
  card: { flex: 1, paddingHorizontal: space[3], paddingVertical: space[3], borderWidth: StyleSheet.hairlineWidth, borderRadius: radius.card, gap: 2 },
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', minHeight: 24, gap: 2, paddingHorizontal: 2 },
  title: { flexShrink: 1, minWidth: 0, fontSize: type.sm, fontWeight: weight.semibold, lineHeight: 18 },
  headMeta: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: space[1] },
  count: { fontSize: 10, fontVariant: ['tabular-nums'], lineHeight: 12 },
  badge: { borderRadius: radius.pill, paddingHorizontal: space[1], minHeight: 20, justifyContent: 'center' },
  badgeText: { fontSize: 10, fontWeight: weight.semibold, lineHeight: 12 },
  miniRow: { flexDirection: 'row', gap: 1 },
  weekCell: { flex: 1, minWidth: 0, alignItems: 'center', justifyContent: 'center', height: 14 },
  weekday: { fontSize: 10, lineHeight: 12 },
  miniCell: { flex: 1, minWidth: 0, height: 20, alignItems: 'center', justifyContent: 'center' },
  miniNum: { fontSize: type.xs, lineHeight: 14, fontVariant: ['tabular-nums'] },
  activity: { position: 'absolute', width: 16, maxWidth: '100%', height: 16, borderRadius: radius.pill },
})
