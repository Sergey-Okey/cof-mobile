import type { ReactNode } from 'react'
import { Pressable, StyleSheet, Text, View } from 'react-native'
import AlertTriangle from 'lucide-react-native/icons/alert-triangle'
import Clock from 'lucide-react-native/icons/clock'
import ChevronRight from 'lucide-react-native/icons/chevron-right'
import Flame from 'lucide-react-native/icons/flame'
import { CalendarAgendaSection } from './CalendarAgendaSection'
import { CompletionMark } from '@/components/ui/CompletionMark'
import { LiquidButton } from '@/components/ui/LiquidButton'
import { radius, space, type, weight } from '@/constants/theme'
import type { DayLoad } from '@/lib/calendar'
import { HORIZON_TYPES, typeLabels } from '@/lib/product'
import type { CalendarHabitEntry } from '@/lib/calendarData'
import { useTheme } from '@/lib/theme'
import type { Tag, Task } from '@/lib/types'

export function CalendarDayPanel({
  dateKey, date, todayKey, tasks, habits, isToday, overdueCount, globalOverdueCount,
  tagsById, onOpenTask, onAddTask, onToggleHabit, onMoveOverdue, onToggleTask, eventsSection,
}: {
  dateKey: string
  date: Date
  todayKey: string
  tasks: Task[]
  habits: CalendarHabitEntry[]
  load: DayLoad
  isToday: boolean
  isTomorrow: boolean
  isOverloaded: boolean
  overdueCount: number
  globalOverdueCount: number
  tagsById: Map<string, Tag>
  onOpenTask: (id: string, originY?: number) => void
  onAddTask: (dateKey: string, originY?: number) => void
  onToggleHabit: (taskId: string, dateKey: string) => void
  onMoveOverdue: (dateKey: string) => void
  onToggleTask?: (id: string) => void
  eventsSection?: ReactNode
}) {
  const { palette } = useTheme()
  const overdueToMove = isToday ? globalOverdueCount : overdueCount
  const label = date.toLocaleDateString('ru-RU', { day: 'numeric', month: 'long' })
  const weekday = date.toLocaleDateString('ru-RU', { weekday: 'long' })
  const muted = { color: palette.textSecondary }
  return (
    <View style={styles.panel}>
      <View style={styles.head} accessibilityRole="header">
        <Text style={[styles.date, { color: palette.text }]}>{label}</Text>
        <Text style={[styles.weekday, muted]}>{weekday}</Text>
      </View>
      <CalendarAgendaSection title="Задачи" order={2} actionLabel="Добавить задачу" onAction={event => onAddTask(dateKey, event.nativeEvent.pageY)}>
        {!tasks.length && <Text style={[styles.note, muted]}>На этот день задач нет</Text>}
        {tasks.map((task, index) => {
          const overdue = !task.done && dateKey < todayKey
          const tags = task.tags?.length ? task.tags : (task.tagIds ?? []).map(id => tagsById.get(id)).filter(Boolean) as Tag[]
          return (
            <View key={task.id} style={[styles.row, index > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: palette.uiBorder }]}>
              <Pressable disabled={task.done || !onToggleTask} accessibilityRole="checkbox"
                accessibilityLabel={task.title} accessibilityState={{ checked: task.done, disabled: task.done || !onToggleTask }}
                style={styles.check} onPress={() => onToggleTask?.(task.id)}>
                <CompletionMark done={task.done} size={20} />
              </Pressable>
              <Pressable accessibilityRole="button" accessibilityLabel={`Открыть задачу «${task.title}»`}
                style={styles.content} onPress={event => onOpenTask(task.id, event.nativeEvent.pageY)}>
                <View style={styles.taskCopy}>
                  <Text style={[styles.title, { color: task.done ? palette.textSecondary : palette.text },
                    task.done && styles.done]} numberOfLines={1} ellipsizeMode="tail">{task.title}</Text>
                  {(!!task.targetTime || overdue || tags.length > 0 || HORIZON_TYPES.includes(task.type)) && <View style={styles.meta}>
                    {!!task.targetTime && <View style={styles.metaItem}><Clock size={16} color={palette.textSecondary}/><Text style={[styles.note, muted]}>{task.targetTime}</Text></View>}
                    {overdue && <View style={styles.metaItem}><AlertTriangle size={16} color={palette.danger}/><Text style={[styles.note, { color: palette.danger }]}>Просрочена</Text></View>}
                    {HORIZON_TYPES.includes(task.type) && <Text style={[styles.note, muted]}>{typeLabels[task.type]}</Text>}
                    {tags.slice(0, 4).map(tag => <View key={tag.id} accessible accessibilityLabel={tag.name}
                      style={[styles.dot, { backgroundColor: tag.color || palette.accent }]} />)}
                    {tags.length > 4 && <Text style={[styles.note, muted]}>+{tags.length - 4}</Text>}
                  </View>}
                </View>
                <View style={styles.rowEnd}><ChevronRight size={16} color={palette.textSecondary} /></View>
              </Pressable>
            </View>
          )
        })}
        {overdueToMove > 0 && <View style={styles.hint}>
          <View style={styles.meta}><AlertTriangle size={16} color={palette.danger} />
            <Text style={[styles.note, muted]}>Есть просроченные задачи</Text></View>
          <LiquidButton surface="glass" tint={palette.surface3} style={styles.fullButton} accessibilityRole="button" onPress={() => onMoveOverdue(dateKey)}>
            <Text style={[styles.buttonText, { color: palette.text }]}>Перенести на эту дату</Text>
          </LiquidButton>
        </View>}
      </CalendarAgendaSection>
      {eventsSection}
      {habits.length > 0 && <CalendarAgendaSection title="Привычки" order={4}>
        {dateKey !== todayKey && <Text style={[styles.habitDate, muted]}>{weekday.charAt(0).toUpperCase() + weekday.slice(1)}, {label}</Text>}
        {dateKey > todayKey && <Text style={[styles.note, muted]}>Отметить привычки можно в выбранный день.</Text>}
        {habits.map((habit, index) => {
          const disabled = habit.done || dateKey > todayKey
          return <Pressable key={habit.id} onPress={() => onToggleHabit(habit.id, dateKey)} disabled={disabled}
            accessibilityRole="checkbox" accessibilityLabel={`${habit.title}, ${weekday}, ${label}`}
            accessibilityState={{ checked: habit.done, disabled }}
            style={({ pressed }) => [styles.habitRow, index > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: palette.uiBorder }, pressed && styles.pressed]}>
            <View style={styles.check}><CompletionMark done={habit.done} size={20} /></View>
            <Text numberOfLines={1} ellipsizeMode="tail" style={[styles.title, styles.habit,
              { color: disabled ? palette.textSecondary : palette.text }, habit.done && styles.done]}>{habit.title}</Text>
            {habit.streak > 0 && <View style={styles.meta}><Flame size={14} color={palette.warning} />
              <Text style={[styles.note, { color: palette.warning }]}>{habit.streak}</Text></View>}
          </Pressable>
        })}
      </CalendarAgendaSection>}
    </View>
  )
}

const styles = StyleSheet.create({
  panel: { gap: space[3] },
  head: { flexDirection: 'row', alignItems: 'baseline', gap: space[2], flexWrap: 'wrap', paddingTop: space[2], paddingHorizontal: space[2] },
  date: { fontSize: type['2xl'], fontWeight: weight.semibold, lineHeight: 30 },
  weekday: { fontSize: type.md },
  habitDate: { padding: space[2], fontSize: type.xs, fontWeight: weight.medium, lineHeight: 16 },
  note: { fontSize: type.sm, flexShrink: 1, lineHeight: 20, includeFontPadding: false },
  row: { minHeight: 52, paddingVertical: space[1], flexDirection: 'row', alignItems: 'center', gap: space[1] },
  habitRow: { minHeight: 48, paddingVertical: space[1], flexDirection: 'row', alignItems: 'center', gap: space[1] },
  check: { width: 44, height: 44, flexShrink: 0, alignItems: 'center', justifyContent: 'center' },
  content: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: space[1] },
  taskCopy: { flex: 1, minWidth: 0, gap: 3, justifyContent: 'center' },
  rowEnd: { width: 44, height: 44, flexShrink: 0, alignItems: 'center', justifyContent: 'center' },
  title: { fontWeight: weight.medium, fontSize: type.md, lineHeight: 21, includeFontPadding: false },
  habit: { flex: 1, minWidth: 0 },
  done: { textDecorationLine: 'line-through' },
  dot: { width: 7, height: 7, borderRadius: 4 },
  meta: { minWidth: 0, flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: space[2] },
  metaItem: { flexDirection: 'row', alignItems: 'center', gap: space[1] },
  hint: { gap: space[2] },
  fullButton: { width: '100%', minHeight: 44, borderRadius: radius.sm, alignItems: 'center', justifyContent: 'center' },
  buttonText: { fontSize: type.sm, fontWeight: weight.semibold },
  pressed: { opacity: 0.72 },
})
