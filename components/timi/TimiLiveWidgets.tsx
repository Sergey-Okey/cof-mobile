import { useEffect, useRef, useState } from 'react'
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native'
import BarChart2 from 'lucide-react-native/icons/bar-chart-2'
import CalendarDays from 'lucide-react-native/icons/calendar-days'
import ChevronLeft from 'lucide-react-native/icons/chevron-left'
import ChevronRight from 'lucide-react-native/icons/chevron-right'
import ClipboardList from 'lucide-react-native/icons/clipboard-list'
import LayoutGrid from 'lucide-react-native/icons/layout-grid'
import Repeat from 'lucide-react-native/icons/repeat'
import X from 'lucide-react-native/icons/x'

import { CompletionMark } from '@/components/ui/CompletionMark'
import { LiquidButton } from '@/components/ui/LiquidButton'
import { radius, space, type, weight } from '@/constants/theme'
import { dateFromKey, shiftDateKey, WEEKDAYS_RU } from '@/lib/calendar'
import { boardTaskIds, dateKey, formatDateKey, habitStats, plural } from '@/lib/product'
import {
  calendarTimiTasks, liveTasks, TIMI_WIDGET_TITLES, timiActivity, timiWeekDays,
  type TimiLiveWidgetKind, type TimiTaskFilter,
} from '@/lib/timiLiveWidgets'
import { widgetTaskLocked } from '@/lib/timiWidgetLayout'
import { selectionFeedback } from '@/lib/uiFeedback'
import { useTheme } from '@/lib/theme'
import type { Task } from '@/lib/types'
import { habitDoneToday, useWorkspace } from '@/lib/workspace'
import { useThemedStyles, type Palette } from '@/lib/themedStyles'
import { TimiWidgetElement, TimiWidgetSurface } from './TimiWidgetSurface'
import { colorMix, glassButtonInk } from './timiTheme'

const ICONS = { tasks: ClipboardList, habits: Repeat, calendar: CalendarDays, stats: BarChart2, boards: LayoutGrid }
const FILTERS = [{ id: 'today', label: 'Сегодня' }, { id: 'open', label: 'Открытые' }, { id: 'overdue', label: 'Просрочены' }, { id: 'done', label: 'Готовые' }] as const
const RANGES = [7, 14, 30] as const
const PAGE_SIZE = 6

export function TimiLiveWidgets({ kind, onClose, externalTitle = false }: { kind: TimiLiveWidgetKind; onClose: () => void; externalTitle?: boolean }) {
  const { data, toggleTask } = useWorkspace()
  const { palette, accent } = useTheme()
  const styles = useThemedStyles(createStyles)
  const [anchor, setAnchor] = useState(() => Date.now())
  useEffect(() => {
    const interval = setInterval(() => setAnchor(Date.now()), 60_000)
    return () => clearInterval(interval)
  }, [])
  const today = dateKey(anchor)
  const [filter, setFilter] = useState<TimiTaskFilter>('today')
  const [pickedDay, setPickedDay] = useState<string | null>(null)
  const selected = pickedDay ?? today
  const [range, setRange] = useState<(typeof RANGES)[number]>(7)
  const [inspected, setInspected] = useState<string | null>(null)
  const [limit, setLimit] = useState(PAGE_SIZE)
  const [pending, setPending] = useState<string | null>(null)
  const [error, setError] = useState('')
  const busy = useRef(false)
  const tasks = data?.tasks?.tasks ?? []
  const habits = tasks.filter(task => task.type === 'HABIT' && !task.archivedAt)
  const log = data?.tasks?.completionLog ?? []
  const events = data?.calendarEvents?.events ?? []
  const boards = data?.branches?.boards ?? []
  const activeBoard = boards.find(board => board.id === data?.branches?.activeBoardId) ?? boards[0]
  const activeIds = activeBoard ? boardTaskIds(activeBoard) : new Set<string>()
  const restrictedBoards = boards.filter(board => board.role === 'viewer' || board.role === 'copy')
  const restrictedBoardIds = new Set(restrictedBoards.map(board => board.id))
  const restrictedTaskIds = new Set(restrictedBoards.flatMap(board => [
    ...boardTaskIds(board), ...(board.tasks ?? []).map(task => task.id),
  ]))
  const locked = (task: Task) => widgetTaskLocked(task.id, task.sharedBoardIds, activeBoard?.id, restrictedBoardIds, restrictedTaskIds)
  const [pickedBoardId, setPickedBoardId] = useState<string | null>(null)
  const selectedBoard = boards.find(board => board.id === (pickedBoardId ?? activeBoard?.id)) ?? boards[0]
  const boardIds = selectedBoard ? boardTaskIds(selectedBoard) : new Set<string>()
  const boardTasks = tasks.filter(task => boardIds.has(task.id) && !task.archivedAt && task.type.startsWith('TASK_'))
  const boardDone = boardTasks.filter(task => task.done).length
  const dayEvents = events.filter(item => item.dateKey === selected).sort((a, b) => (a.time ?? '99:99').localeCompare(b.time ?? '99:99'))
  const taskRows = kind === 'habits' ? habits : kind === 'calendar' ? calendarTimiTasks(tasks, selected)
    : liveTasks(tasks.filter(task => activeIds.has(task.id)), filter, today)
  const points = kind === 'stats' && data ? timiActivity(data, today, range) : []
  const max = Math.max(1, ...points.map(({ count }) => count))
  const total = points.reduce((sum, item) => sum + item.count, 0)
  const inspectedPoint = points.find(item => item.day === inspected)
  const Icon = ICONS[kind]
  const markedDays = new Set([
    ...events.map(item => item.dateKey),
    ...tasks.filter(task => task.type.startsWith('TASK_') && !task.archivedAt).map(task => task.targetDate),
  ])
  const resetRows = () => { setLimit(PAGE_SIZE); setError('') }
  const chooseDay = (day: string) => { setPickedDay(day); resetRows() }
  const toggle = async (task: Task) => {
    if (busy.current || locked(task)) return
    busy.current = true
    setPending(task.id)
    setError('')
    try {
      await toggleTask(task)
    } catch {
      setError('Не удалось сохранить. Повтори попытку.')
    } finally {
      busy.current = false
      setPending(null)
    }
  }
  const tone = colorMix(accent, palette.text, 72)
  const activated = { backgroundColor: tone }
  const activeInk = glassButtonInk(tone)

  const chip = (label: string, selected: boolean, onPress: () => void, key = label) => (
    <LiquidButton key={key} surface="plain"
      accessibilityRole="button" aria-selected={selected} accessibilityState={{ selected }} onPress={onPress}
      style={({ pressed }) => [styles.chip, selected && activated, pressed && styles.pressed]}>
      <Text style={[styles.label, styles.centerText, selected && { color: activeInk, fontWeight: weight.semibold }]}>{label}</Text>
    </LiquidButton>
  )

  return (
    <TimiWidgetSurface testID={'timi-live-' + kind} embedded style={styles.widget}>
      <View style={[styles.heading, externalTitle && styles.externalHeading]}>
        {!externalTitle && <>
          <View pointerEvents="none" style={styles.headingIcon}><Icon size={20} color={tone} /></View>
          <Text testID="timi-live-widget-title" style={styles.headingText} accessibilityRole="header">{TIMI_WIDGET_TITLES[kind]}</Text>
        </>}
        <LiquidButton surface="plain" accessibilityRole="button" accessibilityLabel="Закрыть виджет" style={styles.iconButton} onPress={onClose}>
          <X size={17} color={palette.textSecondary} />
        </LiquidButton>
      </View>
      {!data && <View style={styles.stateRow}><ActivityIndicator size="small" color={palette.textSecondary}/><Text accessibilityLiveRegion="polite" style={styles.hint}>Данные ещё загружаются.</Text></View>}

      {data && kind === 'tasks' && <View style={{gap:space[1]}}>
        {[FILTERS.slice(0,2), FILTERS.slice(2,4)].map((pair,index) => <View key={index} style={styles.filterPair}>{pair.map(({ id, label }) => chip(label, filter === id, () => { setFilter(id); resetRows() }))}</View>)}
      </View>}

      {data && kind === 'calendar' && <>
        <View style={styles.heading}>
          <LiquidButton surface="plain" accessibilityRole="button" accessibilityLabel="Предыдущая неделя" onPress={() => chooseDay(shiftDateKey(selected, -7))} style={styles.iconButton}>
            <ChevronLeft size={17} color={palette.text} />
          </LiquidButton>
          <Text style={styles.dateTitle}>{formatDateKey(selected)}{selected === today ? ' · сегодня' : ''}</Text>
          <LiquidButton surface="plain" accessibilityRole="button" accessibilityLabel="Следующая неделя" onPress={() => chooseDay(shiftDateKey(selected, 7))} style={styles.iconButton}>
            <ChevronRight size={17} color={palette.text} />
          </LiquidButton>
        </View>
        <View style={styles.week}>
          {timiWeekDays(selected).map((day, index) => {
            const active = day === selected
            return <LiquidButton key={day} surface="plain"
              accessibilityRole="button" accessibilityLabel={formatDateKey(day)} aria-selected={active} accessibilityState={{ selected: active }} onPress={() => chooseDay(day)} style={[styles.day, active && activated]}>
              <Text style={[styles.dayLabel, active && {color: activeInk}]}>{WEEKDAYS_RU[index]}</Text>
              <Text style={[styles.label, styles.dayNumber, active && {color: activeInk}]}>{dateFromKey(day).getDate()}</Text>
              <View style={[styles.dot, { backgroundColor: markedDays.has(day) ? active ? activeInk : tone : 'transparent' }]} />
            </LiquidButton>
          })}
        </View>
        {dayEvents.slice(0, limit).map(item => <TimiWidgetElement key={item.id} style={styles.row}>
          <CalendarDays size={16} color={palette.textSecondary} />
          <Text style={[styles.label, styles.rowCopy]}>{item.title}</Text>
          {!!item.time && <Text style={styles.hint}>{item.time}</Text>}
        </TimiWidgetElement>)}
      </>}

      {data && kind === 'stats' && <>
        <View style={styles.chips}>{RANGES.map(days => chip(days + ' дней', days === range, () => { setRange(days); setInspected(null) }))}</View>
        <View style={styles.stats}>
          <TimiWidgetElement style={[styles.metric, styles.centerMetric]}><Text style={[styles.metricNumber, styles.centerText]}>{total}</Text><Text style={[styles.hint, styles.centerText]}>Выполнено</Text></TimiWidgetElement>
          <TimiWidgetElement style={[styles.metric, styles.centerMetric]}><Text style={[styles.metricNumber, styles.centerText]}>{points.filter(item => item.count > 0).length}</Text><Text style={[styles.hint, styles.centerText]}>Активных дней</Text></TimiWidgetElement>
          <TimiWidgetElement style={[styles.metric, styles.centerMetric]}><Text style={[styles.metricNumber, styles.centerText]}>{liveTasks(tasks, 'open', today).length}</Text><Text style={[styles.hint, styles.centerText]}>Открытых задач</Text></TimiWidgetElement>
        </View>
        <ScrollView horizontal nestedScrollEnabled showsHorizontalScrollIndicator={false} testID="timi-stats-chart"
          style={styles.chart} contentContainerStyle={styles.chartContent} showsVerticalScrollIndicator={false}>
          {points.map(({ day, count }) => (
            <Pressable key={day} accessibilityRole="button" accessibilityLabel={formatDateKey(day) + ': ' + count}
              aria-selected={inspected === day} accessibilityState={{ selected: inspected === day }}
              onPress={() => { selectionFeedback(); setInspected(day) }}
              style={[styles.barSlot, inspected === day && activated]}>
              <View style={[styles.bar, { height: count ? Math.max(4, 66 * count / max) : 4, backgroundColor: count ? inspected === day ? activeInk : tone : palette.textMuted, opacity: !inspected || inspected === day ? 1 : 0.65 }]} />
            </Pressable>
          ))}
        </ScrollView>
        <Text style={styles.hint} accessibilityLiveRegion="polite">
          {inspectedPoint ? formatDateKey(inspectedPoint.day) + ' · ' + inspectedPoint.count + ' ' + plural(inspectedPoint.count, 'выполнение', 'выполнения', 'выполнений') : 'Нажми на столбик для деталей'}
        </Text>
      </>}

      {data && kind === 'boards' && (selectedBoard ? <>
        <View style={styles.chips}>{boards.map(board => chip(board.name, board.id === selectedBoard.id, () => setPickedBoardId(board.id), board.id))}</View>
        <TimiWidgetElement style={styles.metric}>
          <Text style={styles.label}>{boardDone} из {boardTasks.length} выполнено</Text>
          <View accessibilityRole="progressbar" accessibilityValue={{min:0,max:Math.max(1,boardTasks.length),now:boardDone,text:boardDone+' из '+boardTasks.length}} style={styles.track}>
            <View style={{ width: boardTasks.length ? (boardDone / boardTasks.length * 100) + '%' : 0, height: space[2], backgroundColor: palette.success, borderRadius: radius.pill }} />
          </View>
        </TimiWidgetElement>
      </> : <Text style={styles.hint}>Пока нет досок.</Text>)}

      {data && kind !== 'stats' && kind !== 'boards' && <>
        {!taskRows.length && (kind !== 'calendar' || !dayEvents.length) && <Text style={styles.hint}>
          {kind === 'habits' ? 'Пока нет привычек.' : kind === 'calendar' ? 'Нет планов на этот день.' : filter === 'done' ? 'Нет выполненных задач.' : 'Нет задач в этом списке.'}
        </Text>}
        {taskRows.slice(0, limit).map(task => {
          const done = kind === 'habits' ? habitDoneToday(task, anchor) : task.done
          const streak = kind === 'habits' ? habitStats(log, task.id, today).streak : 0
          const note = kind === 'habits' ? (streak ? 'Серия: ' + streak + ' ' + plural(streak, 'день', 'дня', 'дней') : null)
            : task.targetTime || (kind === 'tasks' && task.targetDate ? formatDateKey(task.targetDate) : null)
          const readOnly = locked(task)
          return <LiquidButton surface="plain" feedback={false} key={task.id} testID={'timi-task-' + task.id} accessibilityRole="checkbox"
            accessibilityLabel={task.title} aria-checked={done} accessibilityState={{ checked: done, disabled: !!pending || readOnly, busy: pending === task.id }}
            disabled={!!pending || readOnly} onPress={() => void toggle(task)} style={({ pressed }) => [styles.row, readOnly && styles.disabled, pressed && styles.pressed]}>
            <View style={styles.check}>
              {pending === task.id ? <ActivityIndicator size="small" color={palette.textSecondary} /> : <CompletionMark done={done} />}
            </View>
            <View style={styles.rowCopy}>
              <Text style={[styles.label, done && styles.done]}>{task.title}</Text>
              {!!note && <Text style={styles.hint}>{note}</Text>}
            </View>
          </LiquidButton>
        })}
        {!!error && <Text style={[styles.hint, { color: palette.danger }]} accessibilityRole="alert">{error}</Text>}
        {(taskRows.length > limit || (kind === 'calendar' && dayEvents.length > limit)) && (
          <LiquidButton surface="plain" accessibilityRole="button" onPress={() => setLimit(value => value + PAGE_SIZE)} style={styles.more}>
            <Text style={styles.label}>Показать ещё</Text>
          </LiquidButton>
        )}
      </>}
    </TimiWidgetSurface>
  )
}

const createStyles = (palette: Palette) => StyleSheet.create({
  widget: { gap: space[3], paddingVertical: space[2], paddingHorizontal: space[1] },
  stateRow: { flexDirection: 'row', alignItems: 'center', gap: space[2], minHeight: space[11] },
  heading: { flexDirection: 'row', alignItems: 'center', gap: space[1] },
  externalHeading: { justifyContent: 'flex-end' },
  headingText: { flex: 1, minWidth: 0, textAlign: 'left', fontWeight: weight.semibold, fontSize: type.md, lineHeight: type.md * 1.25, color: palette.text },
  headingIcon: { width: space[8], height: space[8], alignItems: 'center', justifyContent: 'center' },
  iconButton: { width: space[11], height: space[11], flexShrink: 0, alignItems: 'center', justifyContent: 'center', borderRadius: radius.pill, backgroundColor: palette.surface2 },
  hint: { color: palette.textSecondary, fontSize: type.xs, lineHeight: type.xs * 1.5 },
  label: { color: palette.text, fontSize: type.sm, lineHeight: type.sm * 1.5 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space[1] },
  filterPair: { flexDirection: 'row', gap: space[1], alignItems: 'stretch' },
  chip: { minHeight: space[11], justifyContent: 'center', alignItems: 'center', flexGrow: 1, flexShrink: 1, maxWidth: '100%', paddingHorizontal: space[2], paddingVertical: space[2], borderRadius: radius.md, backgroundColor: palette.surface2 },
  row: { minHeight: space[11], flexDirection: 'row', alignItems: 'center', gap: space[2], borderRadius: radius.sm, padding: space[2] },
  rowCopy: { flex: 1, minWidth: 0 },
  check: { width: space[6], height: space[6], alignItems: 'center', justifyContent: 'center' },
  done: { color: palette.textMuted, textDecorationLine: 'line-through' },
  dateTitle: { flex: 1, minWidth: 0, textAlign: 'center', color: palette.text, fontSize: type.sm },
  week: { flexDirection: 'row', gap: 2 },
  day: { flex: 1, minWidth: 0, minHeight: 58, borderRadius: radius.sm, alignItems: 'center', justifyContent: 'center', gap: space[1], paddingVertical: space[1], backgroundColor: palette.surface2 },
  dayLabel: { color: palette.textSecondary, fontSize: type.xs, lineHeight:16, textAlign:'center' },
  dayNumber:{fontWeight:weight.semibold,fontVariant:['tabular-nums']},
  dot: { width: space[1], height: space[1], borderRadius: radius.pill },
  stats: { flexDirection: 'row', gap: space[1] },
  metric: { flex: 1, minWidth: 0, gap: space[1], paddingHorizontal: space[1], paddingVertical:space[2] },
  centerMetric: { alignItems: 'center', justifyContent: 'center' },
  centerText: { textAlign: 'center' },
  metricNumber: { color: palette.text, fontWeight: weight.semibold, fontSize: type['2xl'], lineHeight: type['2xl'] * 1.25, fontVariant:['tabular-nums'] },
  chart: { flexGrow: 0, height: 80 },
  chartContent: { flexGrow: 1, gap: space[1], alignItems: 'stretch' },
  barSlot: { minWidth: space[8], flexGrow: 1, justifyContent: 'flex-end', alignItems: 'center', padding: space[1], borderRadius: radius.md, backgroundColor: palette.surface2 },
  bar: { width: '100%', maxWidth: space[6], borderRadius: radius.xs },
  track: { height: space[2], borderRadius: radius.pill, backgroundColor: palette.surface3, overflow: 'hidden' },
  more: { minHeight: space[11], alignItems: 'center', justifyContent: 'center', borderRadius: radius.md, backgroundColor: palette.surface2 },
  pressed: { opacity: 0.76 },
  disabled: { opacity: 0.82 },
})
