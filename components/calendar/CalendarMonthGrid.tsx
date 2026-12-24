import { Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native'
import { PageBlock } from '@/components/ui/WorkspaceMotion'
import { colorMix, inkFor } from '@/components/timi/timiTheme'
import { radius, type, weight } from '@/constants/theme'
import { WEEKDAYS_RU, type CalendarDay, type DayLoad } from '@/lib/calendar'
import { useTheme } from '@/lib/theme'
import type { Task } from '@/lib/types'

const EMPTY_LOAD: DayLoad = { planned: 0, done: 0, habits: 0, workload: 0, total: 0 }

/** Native counterpart of mobile-web CalendarMonthGrid: a dense seven-column grid, not a single enclosing card. */
export function CalendarMonthGrid({
  eventDates, holidayDates, matrix, loadByDay, dotsByDay, tasksByDay, overdueByDay, selectedKey, overload, onSelect,
}: {
  eventDates?: Set<string>
  holidayDates?: Set<string>
  matrix: CalendarDay[][]
  loadByDay: Map<string, DayLoad>
  dotsByDay: Map<string, string[]>
  tasksByDay: Map<string, Task[]>
  overdueByDay: Map<string, number>
  selectedKey: string
  overload: number
  onSelect: (key: string) => void
}) {
  const { palette, accent } = useTheme()
  const { width } = useWindowDimensions()
  const todayInk = inkFor(accent)
  const dayHeight = Math.max(44, (width - 24) / 7)
  const weekendFill = colorMix(palette.text, palette.surface, 6)
  const outsideFill = colorMix(palette.surface, palette.background, 55)
  return (
    <PageBlock order={1} style={styles.grid}>
      <View style={styles.weekRow}>
        {WEEKDAYS_RU.map((weekday, index) => (
          <View key={weekday} style={styles.weekCell}>
            <Text style={[styles.weekday, { color: index >= 5 ? palette.textMuted : palette.textSecondary }]}>{weekday}</Text>
          </View>
        ))}
      </View>
      {matrix.map(row => (
        <View key={row[0].key} style={styles.row}>
          {row.map(day => {
            const load = loadByDay.get(day.key) ?? EMPTY_LOAD
            const selected = day.key === selectedKey
            const overloaded = load.workload >= overload
            const hasOverdue = (overdueByDay.get(day.key) ?? 0) > 0
            const holiday = holidayDates?.has(day.key)
            const hasEvent = eventDates?.has(day.key)
            const ribs = [...(dotsByDay.get(day.key) ?? []), ...(hasEvent ? [accent] : [])].slice(0, 5)
            const taskCount = tasksByDay.get(day.key)?.length ?? 0
            const fill = selected ? accent : !day.inMonth ? outsideFill : day.isWeekend ? weekendFill : palette.surface
            const border = selected ? accent : overloaded ? palette.warning : !day.inMonth
              ? colorMix(palette.uiBorder, 'rgba(0,0,0,0)', 55)
              : day.inMonth && load.total === 0 ? colorMix(palette.textMuted, palette.uiBorder, 22) : palette.uiBorder
            const numberColor = selected || day.isToday ? todayInk : !day.inMonth ? palette.textMuted : palette.text
            return (
              <Pressable key={day.key} onPress={() => onSelect(day.key)}
                accessibilityRole="button" accessibilityState={{ selected }}
                accessibilityLabel={`${day.day} число, задач ${taskCount}${hasEvent ? ', есть события' : ''}${hasOverdue ? ', есть просроченные' : ''}${holiday ? ', праздник' : ''}`}
                style={({ pressed }) => [styles.cell, { height: dayHeight, backgroundColor: fill, borderColor: border }, pressed && styles.pressed]}>
                <View style={styles.dayHead}>
                  <View style={[styles.dayBadge, day.isToday && !selected && { backgroundColor: accent }]}>
                    <Text style={[styles.dayNumber, { color: numberColor }]}>{day.day}</Text>
                  </View>
                  {day.isToday && selected && <View style={[styles.todayDot, { backgroundColor: todayInk }]} />}
                </View>
                <View style={styles.ribs} pointerEvents="none">
                  {ribs.map((tone, index) => <View key={index} style={[styles.rib, { backgroundColor: tone }]} />)}
                </View>
                {holiday && <View style={[styles.holidayLine, { backgroundColor: selected ? todayInk : palette.textSecondary }]} pointerEvents="none" />}
                {hasOverdue && <View style={[styles.overdueCorner, { borderTopColor: palette.danger }]} pointerEvents="none" />}
              </Pressable>
            )
          })}
        </View>
      ))}
    </PageBlock>
  )
}

const styles = StyleSheet.create({
  grid: { gap: 1 },
  weekRow: { flexDirection: 'row', gap: 1, paddingBottom: 4 },
  weekCell: { flex: 1, minWidth: 0, alignItems: 'center', paddingVertical: 4 },
  weekday: { fontSize: type.xs, fontWeight: weight.semibold, letterSpacing: 0.4, lineHeight: 16 },
  row: { flexDirection: 'row', gap: 1 },
  cell: { flex: 1, minWidth: 0, padding: 4, borderWidth: StyleSheet.hairlineWidth, borderRadius: radius.xs, overflow: 'hidden' },
  pressed: { opacity: 0.8 },
  dayHead: { flexDirection: 'row', minHeight: 24, alignItems: 'center', justifyContent: 'space-between' },
  dayBadge: { minWidth: 20, height: 20, alignItems: 'center', justifyContent: 'center', borderRadius: radius.pill },
  dayNumber: { fontSize: type.sm, fontWeight: weight.semibold, fontVariant: ['tabular-nums'], lineHeight: 18 },
  todayDot: { width: 4, height: 4, borderRadius: 2 },
  ribs: { position: 'absolute', bottom: 4, left: 4, right: 4, flexDirection: 'row', alignItems: 'center', gap: 1 },
  rib: { width: 5, height: 5, borderRadius: radius.pill },
  holidayLine: { position: 'absolute', bottom: 4, right: 4, width: 8, height: 1 },
  overdueCorner: { position: 'absolute', top: 0, right: 0, width: 0, height: 0, borderTopWidth: 8, borderLeftWidth: 8, borderLeftColor: 'transparent' },
})
