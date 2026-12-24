import { MenuActionRow } from '@/components/ui/MenuActionRow'
import { Alert } from '@/lib/alert'
import { useState, type ReactNode } from 'react'
import { Pressable, StyleSheet, Text, View } from 'react-native'
import Calendar from 'lucide-react-native/icons/calendar'
import ChevronLeft from 'lucide-react-native/icons/chevron-left'
import ChevronRight from 'lucide-react-native/icons/chevron-right'
import Ellipsis from 'lucide-react-native/icons/ellipsis'
import Flame from 'lucide-react-native/icons/flame'
import Archive from 'lucide-react-native/icons/archive'
import Pencil from 'lucide-react-native/icons/pencil'
import RotateCcw from 'lucide-react-native/icons/rotate-ccw'
import Trash from 'lucide-react-native/icons/trash-2'
import { EditorSheet } from '@/components/forms/EditorSheet'
import { LiquidButton } from '@/components/ui/LiquidButton'
import { CompletionMark } from '@/components/ui/CompletionMark'
import { TimiAvatar } from '@/components/timi/TimiAvatar'
import { radius, space, type, weight } from '@/constants/theme'
import { formatDateKey, habitDayCounts, habitStats, isArchivedTask, typeLabels, dateKey } from '@/lib/product'
import { habitWeek, taskCardSchedule, taskCardActions } from '@/lib/taskCardPresentation'
import { useTheme } from '@/lib/theme'
import { colorMix } from '@/components/timi/timiTheme'
import type { CompletionLogEntry, TaskTag } from '@/lib/types'
import type { Task } from '@/lib/workspace'
import { habitCompletedOnDate } from '@/lib/habitDailyCompletion'

export function TaskRow({ task, completionLog, tags, onToggle, onHabitDate, onArchive, onEdit, onDelete, onRestore, onAsk, habitMarkBusy = false }: {
  task: Task
  completionLog?: CompletionLogEntry[]
  tags?: Record<string, TaskTag>
  onToggle: (task: Task) => void
  onHabitDate?: (task: Task, dateKey: string) => void
  onArchive?: (task: Task) => void
  onEdit?: (task: Task, originY?: number) => void
  onDelete?: (task: Task) => void
  onRestore?: (task: Task) => void
  onAsk?: (task: Task) => void
  habitMarkBusy?: boolean
}) {
  const { palette } = useTheme()
  const [dateOpen, setDateOpen] = useState(false)
  const [actionsOpen, setActionsOpen] = useState(false)
  const [tagsExpanded, setTagsExpanded] = useState(false)

  const archived = isArchivedTask(task)
  const deleted = Boolean('deletedAt' in task && task.deletedAt)
  const habit = task.type === 'HABIT'
  const todayKey = dateKey(new Date())
  const completedDays = habit ? habitDayCounts(completionLog ?? [], task.id) : undefined
  const habitDone = habit && habitCompletedOnDate(task, completionLog ?? [], todayKey)
  if (habit && completedDays && task.lastCompletedAt) {
    const legacyKey = dateKey(task.lastCompletedAt)
    if (!completedDays.has(legacyKey) && habitCompletedOnDate(task, completionLog ?? [], legacyKey)) completedDays.set(legacyKey, 1)
  }
  const completed = !habit && task.done
  const overdue = !archived && !deleted && !completed && !habit && !!task.targetDate && task.targetDate < todayKey
  const stat = habit && completionLog ? habitStats(completionLog, task.id, todayKey) : undefined
  const taskTags = task.tags?.length ? task.tags :
    (task.tagIds ?? []).map(id => tags?.[id]).filter((tag): tag is TaskTag => Boolean(tag))
  const schedule = habit ? '' : taskCardSchedule(task, todayKey, formatDateKey)
  const canEdit = Boolean(onEdit && !deleted)
  const restorable = Boolean(onRestore)
  const actions = taskCardActions({ habit, completed, archived, deleted, edit: Boolean(onEdit), archive: Boolean(onArchive), ask: Boolean(onAsk), remove: Boolean(onDelete) })
  const titleColor = completed || deleted ? palette.textSecondary : palette.text
  const hasHorizon = !habit && (archived || deleted || completed || task.type === 'PURCHASE')
  const description = task.description?.trim().replace(/\s+/g, ' ')
  const week = habit && completedDays ? habitWeek(todayKey, completedDays) : []
  const lastMark = habit && !habitDone && completedDays ? [...completedDays.keys()].filter(key => key < todayKey).sort().at(-1) : undefined
  const streak = stat?.streak || (habitDone ? 1 : 0)
  const showWeek = habit && week.some(day => day.done) && !deleted
  const tagNames = taskTags.map(tag => tag.name).join(' · ')
  const handleCheck = () => {
    if (restorable) onRestore?.(task)
    else if (habit && onHabitDate) setDateOpen(true)
    else if (!completed) onToggle(task)
  }
  const actionDelayed = (run: () => void) => {
    setActionsOpen(false)
    // Native Modal has to dismiss before presenting another sheet or alert.
    setTimeout(run, 120)
  }
  const remove = () => {
    if (deleted) {
      Alert.alert('Удалить навсегда?', 'Эту задачу нельзя будет восстановить.', [
        { text: 'Отмена', style: 'cancel' },
        { text: 'Удалить', style: 'destructive', onPress: () => onDelete?.(task) },
      ])
    } else onDelete?.(task)
  }
  const menuRow = (title: string, icon: ReactNode, onPress: () => void, danger = false) => (
    <MenuActionRow title={title} icon={icon} danger={danger} onPress={onPress} />
  )
  return (
    <View testID={'task-card-' + task.id} style={[styles.card, { backgroundColor: habitDone ? colorMix(palette.success, palette.surface2, 8) : palette.surface2 }]}>
      <View style={styles.main}>
        <View style={styles.checkWrap}>
          <LiquidButton surface="plain" style={styles.control}
            accessibilityRole={restorable ? 'button' : 'checkbox'}
            accessibilityLabel={restorable ? 'Вернуть: ' + task.title : (habit ? 'Дата выполнения: ' : 'Выполнить: ') + task.title}
            accessibilityState={restorable ? undefined : { checked: habitDone || completed, disabled: archived || completed || deleted || (habit && habitMarkBusy) }}
            disabled={!restorable && (archived || completed || deleted || (habit && habitMarkBusy))} onPress={handleCheck}>
            {restorable ? <RotateCcw size={23} color={palette.success} /> : <CompletionMark done={habitDone || completed} size={24} />}
          </LiquidButton>
        </View>
        <View style={styles.copy}>
          <Pressable disabled={!canEdit} hitSlop={6} accessibilityRole={canEdit ? 'button' : undefined}
            accessibilityLabel={canEdit ? 'Редактировать: ' + task.title : task.title}
            onPress={event => onEdit?.(task, event.nativeEvent.pageY)}>
            <Text style={[styles.title, { color: titleColor }, completed && styles.done]}
              numberOfLines={1} ellipsizeMode="tail">{task.title}</Text>
          </Pressable>
          {(lastMark || streak > 0 || showWeek || schedule || hasHorizon || overdue || taskTags.length > 0) ? (
            <View style={styles.metaLine}>
              {habit ? (!!lastMark && <View style={styles.metaItem} accessible accessibilityLabel={'Последняя отметка ' + formatDateKey(lastMark)}>
                <Calendar size={13} color={palette.textSecondary} /><Text style={[styles.metaText, { color: palette.textSecondary }]} numberOfLines={1}>{formatDateKey(lastMark)}</Text>
              </View>) : <>
                {!!schedule && <View style={styles.metaItem}>
                  <Calendar size={13} color={overdue ? palette.danger : palette.textSecondary} />
                  <Text style={[styles.metaText, { color: overdue ? palette.danger : palette.textSecondary }]} numberOfLines={1}>{schedule}</Text>
                </View>}
                {!!hasHorizon && <Text style={[styles.metaText, { color: palette.textSecondary }]} numberOfLines={1}>{typeLabels[task.type]}</Text>}
                {!!overdue && <Text style={[styles.metaText, { color: palette.danger }]} numberOfLines={1}>Просрочено</Text>}
              </>}
              {streak > 0 && <View style={styles.metaItem} accessible accessibilityLabel={'Серия ' + streak + ' дней'}>
                <Flame size={14} color={palette.warning} /><Text style={[styles.metaText, { color: palette.warning }]}>{streak}</Text>
              </View>}
              {!!taskTags.length && <Pressable style={styles.tagsToggle} hitSlop={6} accessibilityRole="button"
                accessibilityLabel={'Теги: ' + tagNames} accessibilityState={{ expanded: tagsExpanded }}
                onPress={() => setTagsExpanded(value => !value)}>
                {taskTags.slice(0, 4).map(tag => <View key={tag.id} style={[styles.tagMarker, habit && styles.habitTagMarker, { backgroundColor: tag.color || palette.accent }]} />)}
                {taskTags.length > 4 && <Text style={[styles.metaText, { color: palette.textSecondary }]}>+{taskTags.length - 4}</Text>}
              </Pressable>}
              {showWeek && <View style={styles.weekMini} accessible
                accessibilityLabel={'Последние семь дней: ' + week.map(day => day.label + ' ' + (day.done ? 'выполнено' : 'не отмечено')).join(', ')}>
                {week.map(day => <View key={day.key} style={[styles.dayMark, { backgroundColor: day.done ? palette.success : palette.surface3 },
                  day.today && !day.done && { borderWidth: StyleSheet.hairlineWidth, borderColor: palette.accent }]} />)}
              </View>}
            </View>
          ) : !!description && <Text style={[styles.description, { color: palette.textSecondary }]} numberOfLines={1} ellipsizeMode="tail">{description}</Text>}
          {tagsExpanded && !!tagNames && <Text style={[styles.tagNames, { color: palette.textSecondary }]} numberOfLines={2}>{tagNames}</Text>}
        </View>
        {actions.length > 0 && <View style={styles.checkWrap}>
          <LiquidButton surface="plain" style={styles.control} accessibilityRole="button"
            accessibilityLabel={'Действия: ' + task.title} accessibilityState={{ expanded: actionsOpen }}
            onPress={() => setActionsOpen(true)}>
            <Ellipsis size={22} color={palette.textSecondary} />
          </LiquidButton>
        </View>}
      </View>
      {actionsOpen && <EditorSheet title={task.title} icon={<Ellipsis size={20} color={palette.textSecondary} />} onClose={() => setActionsOpen(false)} testID="cof-task-actions">
        <View style={styles.actionList}>
        {actions.includes('edit') && menuRow('Редактировать', <Pencil size={18} color={palette.textSecondary} />,
          () => actionDelayed(() => onEdit?.(task)))}
        {actions.includes('ask') && menuRow('Спросить Тими', <TimiAvatar size={20} />, () => actionDelayed(() => onAsk?.(task)))}
        {actions.includes('archive') && menuRow('Перенести в архив', <Archive size={18} color={palette.textSecondary} />,
          () => actionDelayed(() => onArchive?.(task)))}
        {actions.includes('delete') && menuRow(deleted ? 'Удалить навсегда' : 'Удалить', <Trash size={18} color={palette.danger} />,
          () => actionDelayed(remove), true)}
        </View>
      </EditorSheet>}
      {onHabitDate && dateOpen && <HabitDateSheet title={task.title} todayKey={todayKey}
        completedDays={completedDays} onClose={() => setDateOpen(false)}
        onPick={key => { setDateOpen(false); onHabitDate(task, key) }} />}
    </View>
  )
}

function HabitDateSheet({ title, todayKey, completedDays, onClose, onPick }: {

  title: string
  todayKey: string
  completedDays?: Map<string, number>
  onClose: () => void
  onPick: (key: string) => void
}) {
  const { palette } = useTheme()
  const [calendarOpen, setCalendarOpen] = useState(false)
  const [month, setMonth] = useState(() => new Date(todayKey + 'T12:00:00'))
  const yesterday = new Date(todayKey + 'T12:00:00')
  yesterday.setDate(yesterday.getDate() - 1)
  const first = new Date(month.getFullYear(), month.getMonth(), 1)
  const blanks = (first.getDay() + 6) % 7
  const total = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate()
  const allowed = (key: string) => key <= todayKey && !completedDays?.has(key)
  const button = (label: string, key: string) => <LiquidButton surface="neutral" style={styles.dateOption}
    accessibilityRole="button" accessibilityState={{ disabled: !allowed(key) }} disabled={!allowed(key)}
    onPress={() => onPick(key)}><Text style={{ color: allowed(key) ? palette.text : palette.textMuted, fontSize: type.sm }}>{label}</Text></LiquidButton>
  return (
    <EditorSheet title="Дата выполнения" icon={<Calendar size={20} color={palette.textSecondary} />} onClose={onClose} testID="cof-habit-date">
      <View style={styles.sheetBody}>

        <Text style={[styles.description, { color: palette.textSecondary }]} numberOfLines={2}>{title}</Text>
        <View style={styles.dateOptions}>
          {button('Сегодня', todayKey)}
          {button('Вчера', dateKey(yesterday))}
          <LiquidButton surface="neutral" style={styles.dateOption} accessibilityRole="button" accessibilityState={{ expanded: calendarOpen }}
            onPress={() => setCalendarOpen(value => !value)}>
            <Calendar size={15} color={palette.text}/><Text style={{ color: palette.text, fontSize: type.xs }}>Календарь</Text>
          </LiquidButton>
        </View>
        {calendarOpen && <>
          <View style={styles.monthNav}>
            <LiquidButton surface="plain" style={styles.control} accessibilityLabel="Предыдущий месяц" accessibilityRole="button"
              onPress={() => setMonth(new Date(month.getFullYear(), month.getMonth() - 1, 1))}><ChevronLeft color={palette.text} size={18}/></LiquidButton>
            <Text style={[styles.title, { color: palette.text }]}>{month.toLocaleDateString('ru-RU', { month: 'long', year: 'numeric' })}</Text>
            <LiquidButton surface="plain" style={styles.control} accessibilityLabel="Следующий месяц" accessibilityRole="button"
              disabled={dateKey(new Date(month.getFullYear(), month.getMonth() + 1, 1)) > todayKey}
              onPress={() => setMonth(new Date(month.getFullYear(), month.getMonth() + 1, 1))}><ChevronRight color={palette.text} size={18}/></LiquidButton>
          </View>
          <View style={styles.calendarGrid}>
            {['Пн','Вт','Ср','Чт','Пт','Сб','Вс'].map(day => <View key={day} style={styles.cell}>
              <Text style={{ fontSize: type.xs, color: palette.textMuted }}>{day}</Text></View>)}
            {Array.from({ length: blanks }, (_, index) => <View key={'blank' + index} style={styles.cell}/>)}
            {Array.from({ length: total }, (_, index) => {
              const key = dateKey(new Date(month.getFullYear(), month.getMonth(), index + 1))
              const done = completedDays?.has(key)
              return <Pressable key={key} style={styles.cell} disabled={!allowed(key)} accessibilityRole="button"
                accessibilityLabel={key + (done ? ', выполнено' : '')} accessibilityState={{ disabled: !allowed(key) }} onPress={() => onPick(key)}>
                <Text style={{ color: done ? palette.success : allowed(key) ? palette.text : palette.textMuted, fontSize: type.sm }}>{index + 1}</Text>
              </Pressable>
            })}
          </View>
        </>}
      </View>
    </EditorSheet>
  )
}

const styles = StyleSheet.create({
  // The section owns the optical layer and its outline; these inner cards
  // stay tinted by the existing surface2 token without redundant borders.
  card: { minHeight: 76, justifyContent: 'center', paddingVertical: space[2], paddingHorizontal: space[1], borderRadius: radius.card - space[3] },
  main: { minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: space[1] },
  checkWrap: { flexShrink: 0 },
  control: { width: 44, height: 44, flexShrink: 0, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center' },
  copy: { flex: 1, minWidth: 0, gap: 3, justifyContent: 'center' },
  title: { fontSize: type.md, fontWeight: weight.semibold, lineHeight: 21, includeFontPadding: false },
  done: { textDecorationLine: 'line-through' },
  description: { fontSize: type.xs, lineHeight: 17 },
  metaLine: { minWidth: 0, flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: space[2] + 2, rowGap: space[1] },
  metaItem: { flexDirection: 'row', alignItems: 'center', gap: 3, flexShrink: 1, minWidth: 0 },
  metaText: { fontSize: type.xs, lineHeight: 17, flexShrink: 1, includeFontPadding: false },
  tagsToggle: { flexDirection: 'row', alignItems: 'center', gap: 5, minHeight: 18, flexShrink: 1 },
  tagMarker: { width: 11, height: 11, borderRadius: 2 },
  habitTagMarker: { borderRadius: radius.pill },
  tagNames: { fontSize: type.xs, lineHeight: 18 },
  weekMini: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', minHeight: 18, gap: 2 },
  dayMark: { width: 6, height: 6, borderRadius: radius.pill },
  actionList: { gap: space[1] },

  sheetBody: { gap: space[2] },
  dateOptions: { flexDirection: 'row', gap: space[2] },
  dateOption: { flex: 1, minHeight: 44, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center', gap: 2 },
  monthNav: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  calendarGrid: { flexDirection: 'row', flexWrap: 'wrap' },
  cell: { width: '14.28%', height: 36, alignItems: 'center', justifyContent: 'center' },
})
