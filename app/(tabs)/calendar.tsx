import { Alert } from '@/lib/alert'
import { useCallback, useMemo, useState } from 'react'
import { RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native'
import ChevronLeft from 'lucide-react-native/dist/esm/icons/chevron-left.mjs'
import ChevronRight from 'lucide-react-native/dist/esm/icons/chevron-right.mjs'
import Undo2 from 'lucide-react-native/icons/undo-2'

import { CalendarDayPanel } from '@/components/calendar/CalendarDayPanel'
import { CalendarEvents } from '@/components/calendar/CalendarEvents'
import { CalendarHolidays, useCalendarHolidays } from '@/components/calendar/CalendarHolidays'
import { CalendarMonthGrid } from '@/components/calendar/CalendarMonthGrid'
import { CalendarYearGrid } from '@/components/calendar/CalendarYearGrid'
import { TaskForm, type NewTagData, type TaskFormData } from '@/components/tasks/TaskForm'
import { inkFor } from '@/components/timi/timiTheme'
import { LiquidButton } from '@/components/ui/LiquidButton'
import { PageBlock } from '@/components/ui/WorkspaceMotion'
import { Screen } from '@/components/ui/Screen'
import { useTabInset } from '@/components/ui/tabInset'
import { radius, space, type, weight } from '@/constants/theme'
import { dateFromKey, getDateKey, isOverloaded, shiftDateKey } from '@/lib/calendar'
import { useCalendarData } from '@/lib/calendarData'
import { newId } from '@/lib/product'
import {
  completeHabitOnDate,
  createBranchForTask,
  linkTaskToActiveBoard,
  moveOverdueTo,
} from '@/lib/taskMutations'
import { completionFeedback } from '@/lib/uiFeedback'
import { useTheme } from '@/lib/theme'
import { type Palette, useThemedStyles } from '@/lib/themedStyles'
import type { Tag, Task, Workspace } from '@/lib/types'
import { useWorkspace } from '@/lib/workspace'

type CalendarMode = 'month' | 'year'

export default function CalendarScreen() {
  const { data, loading, refresh, applyPatch, toggleTask } = useWorkspace()
  const { palette, accent } = useTheme()
  const styles = useThemedStyles(createStyles)
  const tabInset = useTabInset()


  const tasks = useMemo(() => data?.tasks?.tasks ?? [], [data])
  const completionLog = useMemo(() => data?.tasks?.completionLog ?? [], [data])
  const tags = useMemo<Tag[]>(() => data?.tags?.tags ?? [], [data])
  const tagsById = useMemo(() => {
    const map = new Map<string, Tag>()
    for (const tag of tags) map.set(tag.id, tag)
    return map
  }, [tags])

  const calendar = useCalendarData(tasks, completionLog, tags)
  const holidays = useCalendarHolidays(calendar.viewYear)
  const events = useMemo(() => data?.calendarEvents?.events ?? [], [data?.calendarEvents])
  const eventDates = useMemo(() => new Set(events.map((event) => event.dateKey)), [events])

  const [mode, setMode] = useState<CalendarMode>('month')
  const [selectedKey, setSelectedKey] = useState(() => getDateKey(new Date()))
  const [formOpen, setFormOpen] = useState(false)
  const [editing, setEditing] = useState<Task | undefined>(undefined)
  const [formDate, setFormDate] = useState<string | undefined>(undefined)

  const selectedDate = useMemo(() => dateFromKey(selectedKey), [selectedKey])
  const selectedTasks = calendar.tasksByDay.get(selectedKey) ?? []
  const selectedHabits =
    calendar.habitsByDay.get(selectedKey) ?? calendar.habitEntriesForDay(selectedKey)
  const selectedLoad = calendar.loadByDay.get(selectedKey) ?? calendar.loadForDay(selectedKey)
  const selectedIsOverloaded = isOverloaded(selectedLoad, calendar.overload)
  const isSelectedToday = selectedKey === calendar.todayKey
  const isSelectedTomorrow = selectedKey === shiftDateKey(calendar.todayKey, 1)
  const selectedOverdueCount = selectedTasks.filter(
    (task) => !task.done && selectedKey < calendar.todayKey,
  ).length

  const step = (direction: number) => {
    const currentDay = selectedDate.getDate()
    if (mode === 'year') calendar.shiftYear(direction)
    else calendar.shiftMonth(direction)

    // Стрелка — явный переход: выбранный день переезжает на то же число
    // целевого месяца (в режиме года месяц не меняется).
    const view = new Date(calendar.viewYear, calendar.viewMonth + (mode === 'month' ? direction : 0), 1)
    const targetYear = mode === 'year' ? calendar.viewYear + direction : view.getFullYear()
    const targetMonth = view.getMonth()
    const daysInMonth = new Date(targetYear, targetMonth + 1, 0).getDate()
    setSelectedKey(
      getDateKey(new Date(targetYear, targetMonth, Math.min(currentDay, daysInMonth))),
    )
  }

  const selectToday = () => {
    calendar.goToToday()
    setSelectedKey(calendar.todayKey)
    setMode('month')
  }

  const handleSelect = (key: string) => {
    setSelectedKey(key)
    const date = dateFromKey(key)
    if (date.getFullYear() !== calendar.viewYear || date.getMonth() !== calendar.viewMonth) {
      calendar.setView(date.getFullYear(), date.getMonth())
    }
  }

  const openMonth = (month: number) => {
    const currentDay = selectedDate.getDate()
    calendar.setView(calendar.viewYear, month)
    const daysInMonth = new Date(calendar.viewYear, month + 1, 0).getDate()
    setSelectedKey(
      getDateKey(new Date(calendar.viewYear, month, Math.min(currentDay, daysInMonth))),
    )
    setMode('month')
  }

  const openTask = (id: string) => {
    const task = tasks.find((item) => item.id === id)
    if (!task) return
    setEditing(task)
    setFormDate(undefined)
    setFormOpen(true)
  }

  const openCreateForDate = (dateKey: string) => {
    setEditing(undefined)
    setFormDate(dateKey)
    setFormOpen(true)
  }

  const createTag = (input: NewTagData): Tag | null => {
    const name = input.name.trim()
    if (!name) return null
    const existing = tags.find((tag) => tag.name.trim().toLowerCase() === name.toLowerCase())
    if (existing) return existing
    const tag: Tag = {
      id: newId('tag'),
      name,
      color: input.color,
      branchId: '',
      order: tags.length,
    }
    void applyPatch((current) => ({
      ...current,
      tags: { ...(current.tags ?? {}), tags: [...(current.tags?.tags ?? []), tag] },
    })).catch(() => undefined)
    return tag
  }

  const saveForm = useCallback(
    async (form: TaskFormData) => {
      const editingTask = editing
      if (editingTask) {
        await applyPatch((current) => {
          const slice = current.tasks ?? {}
          return {
            ...current,
            tasks: {
              ...slice,
              tasks: (slice.tasks ?? []).map((item) =>
                item.id === editingTask.id
                  ? {
                      ...item,
                      title: form.title,
                        type: form.type,
                      description: form.description || undefined,
                      targetDate: form.targetDate || undefined,
                      targetTime: form.targetTime || undefined,
                      tagIds: form.tagIds,
                      updatedAt: Date.now(),
                    }
                  : item,
              ),
            },
          }
        })
        return
      }

      // Задача из календаря привязана к дате, а не к лимиту активных задач периода.
      const id = newId('task')
      const created: Task = {
        id,
        title: form.title,
        description: form.description || undefined,
        type: form.type,
        tagIds: form.tagIds,
        done: false,
        createdAt: Date.now(),
        targetDate: form.targetDate || formDate || undefined,
        targetTime: form.targetTime || undefined,
        ...(form.archivedAt ? { archivedAt: form.archivedAt } : {}),
      }
      await applyPatch((current) => {
        const slice = current.tasks ?? {}
        let draft: Workspace = {
          ...current,
          tasks: { ...slice, tasks: [...(slice.tasks ?? []), created] },
        }
        if (form.createBranch) draft = createBranchForTask(draft, id, form.title, form.description)
        else draft = linkTaskToActiveBoard(draft, id)
        return draft
      })
    },
    [applyPatch, editing, formDate],
  )

  const toggleHabit = (taskId: string, dateKey: string) => {
    const task = tasks.find((item) => item.id === taskId)
    if (!task) return
    let changed = false
    void applyPatch((current) => {
      const next = completeHabitOnDate(current, task, dateKey)
      changed = !!next
      return next ?? current
    }).then(() => { if (changed) completionFeedback() }).catch(() => undefined)
  }

  const moveOverdue = (dateKey: string) => {
    const today = calendar.todayKey
    const overdue = tasks.filter(
      (task) =>
        task.type !== 'HABIT' &&
        task.type !== 'PURCHASE' &&
        !task.done &&
        !(task.archivedAt && !task.done) &&
        task.targetDate &&
        task.targetDate < today,
    )
    if (!overdue.length) return
    Alert.alert(
      'Перенос задач',
      `Перенести просроченные задачи (${overdue.length}) на выбранную дату?`,
      [
        { text: 'Отмена', style: 'cancel' },
        {
          text: 'Перенести',
          onPress: () => {
            void applyPatch((current) => moveOverdueTo(current, today, dateKey)).catch(
              () => undefined,
            )
          },
        },
      ],
    )
  }

  return (
    <Screen safeTop={false}>
      <View style={styles.root}>
        <ScrollView
          showsVerticalScrollIndicator={false}
          refreshControl={
            <RefreshControl refreshing={loading} onRefresh={() => void refresh()} tintColor={palette.text} />
          }
          contentContainerStyle={[styles.scroll, tabInset]} showsHorizontalScrollIndicator={false}
        >
          <PageBlock style={styles.toolbar}>
            <Text accessibilityRole="header" style={styles.periodTitle}>
              {mode === 'month' ? calendar.monthTitle : calendar.yearTitle}
            </Text>
            <View style={styles.modeTrack}>{(["month", "year"] as const).map(value => (<LiquidButton key={value} surface="plain" accessibilityRole="button" accessibilityState={{ selected: mode === value }} onPress={() => setMode(value)} style={[styles.modeButton, mode === value && { backgroundColor: accent }]}><Text style={[styles.modeText, { color: mode === value ? inkFor(accent) : palette.textSecondary }]}>{value === "month" ? "Месяц" : "Год"}</Text></LiquidButton>))}</View>
            <View style={styles.arrows}>
              <LiquidButton surface="glass" tint={palette.surface2} accessibilityRole="button" onPress={() => step(-1)}
                accessibilityLabel={mode === 'year' ? 'Предыдущий год' : 'Предыдущий месяц'} style={styles.iconButton}>
                <ChevronLeft size={16} color={palette.text} />
              </LiquidButton>
              <LiquidButton surface="glass" tint={palette.surface2} accessibilityRole="button" onPress={() => step(1)}
                accessibilityLabel={mode === 'year' ? 'Следующий год' : 'Следующий месяц'} style={styles.iconButton}>
                <ChevronRight size={16} color={palette.text} />
              </LiquidButton>
              <LiquidButton surface="glass" tint={palette.surface2} accessibilityRole="button" onPress={selectToday}
                accessibilityLabel="Сброс календаря на сегодня"
                disabled={mode === 'month' && selectedKey === calendar.todayKey}
                style={[styles.iconButton, mode === 'month' && selectedKey === calendar.todayKey && styles.disabled]}>
                <Undo2 size={16} color={palette.text} />
                <Text style={styles.resetText}>Сброс</Text>
              </LiquidButton>
            </View>
          </PageBlock>
          {mode === 'month' ? (
            <>
              <CalendarMonthGrid key={calendar.monthTitle}
                eventDates={eventDates}
                holidayDates={holidays.holidayDates}
                matrix={calendar.monthMatrix}
                loadByDay={calendar.loadByDay}
                dotsByDay={calendar.dotsByDay}
                tasksByDay={calendar.tasksByDay}
                overdueByDay={calendar.overdueByDay}
                selectedKey={selectedKey}
                overload={calendar.overload}
                onSelect={handleSelect}
              />
              <CalendarDayPanel
                dateKey={selectedKey}
                date={selectedDate}
                todayKey={calendar.todayKey}
                tasks={selectedTasks}
                habits={selectedHabits}
                load={selectedLoad}
                isToday={isSelectedToday}
                isTomorrow={isSelectedTomorrow}
                isOverloaded={selectedIsOverloaded}
                overdueCount={selectedOverdueCount}
                globalOverdueCount={calendar.monthSummary.overdue}
                tagsById={tagsById}
                eventsSection={<CalendarEvents dateKey={selectedKey} events={events} onSelect={handleSelect} />}
                onToggleTask={(id) => {
                  const task = tasks.find(item => item.id === id)
                  if (task && !task.done) void toggleTask(task).catch(() => undefined)
                }}
                onOpenTask={openTask}
                onAddTask={openCreateForDate}
                onToggleHabit={toggleHabit}
                onMoveOverdue={moveOverdue} />
              <CalendarHolidays year={calendar.viewYear} month={calendar.viewMonth} state={holidays.active} retry={holidays.retry} />
            </>
          ) : (
            <CalendarYearGrid key={calendar.yearTitle}
              months={calendar.yearMatrix}
              activeMonth={calendar.viewMonth}
              onSelectMonth={openMonth}
            />
          )}
        </ScrollView>

      </View>

      <TaskForm
        visible={formOpen}
        task={editing}
        defaultType="TASK_DAY"
        defaultDate={formDate}
        allTags={tags}
        onClose={() => setFormOpen(false)}
        onSave={saveForm}
        onCreateTag={createTag}
      />
    </Screen>
  )
}

const createStyles = (palette: Palette) =>
  StyleSheet.create({
    root: { flex: 1 },
    scroll: { paddingTop: space[3], gap: space[3], paddingBottom: space[4] },
    toolbar: { gap: space[3] },
    modeTrack: { flexDirection: 'row', borderRadius: radius.md, padding: 2, backgroundColor: palette.surface2, borderWidth: StyleSheet.hairlineWidth, borderColor: palette.uiBorder },
    modeButton: { flex: 1, minWidth: 0, minHeight: 44, alignItems: 'center', justifyContent: 'center', borderRadius: radius.md - 2 },
    modeText: { fontSize: type.sm, fontWeight: weight.semibold },
    arrows: { flexDirection: 'row', gap: space[2] },
    iconButton: { flex: 1, minWidth: 0, minHeight: 44, borderRadius: radius.sm, borderWidth: StyleSheet.hairlineWidth, borderColor: palette.uiBorder,
      flexDirection: 'row', gap: space[1], alignItems: 'center', justifyContent: 'center' },
    resetText: { color: palette.text, fontSize: type.sm, fontWeight: weight.semibold },
    disabled: { opacity: 0.45 },
    periodTitle: { color: palette.text, fontSize: type.xl, fontWeight: weight.semibold, lineHeight: 25 },
  })
