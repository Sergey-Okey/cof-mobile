import { useMemo, useState } from 'react'
import { ScrollView, StyleSheet, Text, View } from 'react-native'

import { CalendarDayPanel } from '@/components/calendar/CalendarDayPanel'
import { CalendarMonthGrid } from '@/components/calendar/CalendarMonthGrid'
import { CalendarYearGrid } from '@/components/calendar/CalendarYearGrid'
import { Screen } from '@/components/ui/Screen'
import { useTabInset } from '@/components/ui/tabInset'
import { radius, space, type, weight } from '@/constants/theme'
import { dateFromKey, getDateKey, isOverloaded } from '@/lib/calendar'
import { useCalendarData } from '@/lib/calendarData'
import { type Palette, useThemedStyles } from '@/lib/themedStyles'
import type { CompletionLogEntry, Tag, Task } from '@/lib/types'

const tags: Tag[] = [
  { id: 't1', name: 'Работа', color: '#4caf7f', branchId: '', order: 0 },
  { id: 't2', name: 'Здоровье', color: '#5b9bd5', branchId: '', order: 1 },
]

const now = Date.now()

const tasks: Task[] = [
  { id: 'a1', title: 'Созвон по проекту', type: 'TASK_DAY', tagIds: ['t1'], done: false, createdAt: now, targetDate: getDateKey(new Date()), targetTime: '14:30' },
  { id: 'a2', title: 'Подготовить отчёт', type: 'TASK_DAY', tagIds: ['t1'], done: false, createdAt: now, targetDate: getDateKey(new Date()), targetTime: '11:00' },
  { id: 'a3', title: 'Прогулка', type: 'TASK_DAY', tagIds: ['t2'], done: true, createdAt: now, targetDate: getDateKey(new Date()) },
  { id: 'h1', title: 'Зарядка 10 минут', type: 'HABIT', tagIds: ['t2'], done: false, createdAt: now },
  { id: 'h2', title: 'Читать 20 страниц', type: 'HABIT', tagIds: [], done: false, createdAt: now },
]

const completionLog: CompletionLogEntry[] = [
  { id: 'l1', at: now, dateKey: getDateKey(new Date()), taskId: 'h1', type: 'HABIT', title: 'Зарядка 10 минут' },
]

export default function CalendarPreview() {
  const styles = useThemedStyles(createStyles)
  const tabInset = useTabInset()
  const calendar = useCalendarData(tasks, completionLog, tags)
  const [mode, setMode] = useState<'month' | 'year'>('month')
  const [selectedKey, setSelectedKey] = useState(calendar.todayKey)

  const selectedDate = useMemo(() => dateFromKey(selectedKey), [selectedKey])
  const selectedTasks = calendar.tasksByDay.get(selectedKey) ?? []
  const selectedHabits =
    calendar.habitsByDay.get(selectedKey) ?? calendar.habitEntriesForDay(selectedKey)
  const selectedLoad = calendar.loadByDay.get(selectedKey) ?? calendar.loadForDay(selectedKey)
  const selectedIsOverloaded = isOverloaded(selectedLoad, calendar.overload)
  const tagsById = useMemo(() => new Map(tags.map((tag) => [tag.id, tag])), [])

  return (
    <Screen safeTop={false}>
      <ScrollView contentContainerStyle={[styles.scroll, tabInset]} showsVerticalScrollIndicator={false} showsHorizontalScrollIndicator={false}>
        <View style={styles.pageHead}>
          <Text style={styles.greeting}>ПЛАН НА ПЕРИОД</Text>
          <Text style={styles.pageTitle}>Календарь</Text>
        </View>

        <View style={styles.actions}>
          <View style={styles.todayPill}>
            <Text style={styles.todayPillText}>Сегодня</Text>
          </View>
          <View style={styles.arrows}>
            <View style={styles.iconButton}><Text style={styles.iconText}>‹</Text></View>
            <View style={styles.iconButton}><Text style={styles.iconText}>›</Text></View>
          </View>
        </View>

        <View style={styles.toolbar}>
          <Text style={styles.periodTitle}>{mode === 'month' ? calendar.monthTitle : calendar.yearTitle}</Text>
          <View style={styles.segmented}>
            {(['month', 'year'] as const).map((item) => {
              const on = mode === item
              return (
                <View key={item} style={[styles.segment, on && styles.segmentOn]}>
                  <Text style={[styles.segmentText, on && styles.segmentTextOn]}>
                    {item === 'month' ? 'Месяц' : 'Год'}
                  </Text>
                </View>
              )
            })}
          </View>
        </View>

        <View style={styles.attention}>
          <Text style={styles.attentionTitle}>Требует внимания сегодня</Text>
          <Text style={styles.attentionLabel}>2 просроченные задачи</Text>
          <Text style={styles.attentionLabel}>Сегодня перегружено задач: 5</Text>
        </View>

        {mode === 'month' ? (
          <>
            <CalendarMonthGrid
              matrix={calendar.monthMatrix}
              loadByDay={calendar.loadByDay}
              dotsByDay={calendar.dotsByDay}
              tasksByDay={calendar.tasksByDay}
              overdueByDay={calendar.overdueByDay}
              selectedKey={selectedKey}
              overload={calendar.overload}
              onSelect={setSelectedKey}
            />
            <CalendarDayPanel
              dateKey={selectedKey}
              date={selectedDate}
              todayKey={calendar.todayKey}
              tasks={selectedTasks}
              habits={selectedHabits}
              load={selectedLoad}
              isToday={selectedKey === calendar.todayKey}
              isTomorrow={false}
              isOverloaded={selectedIsOverloaded}
              overdueCount={0}
              globalOverdueCount={2}
              tagsById={tagsById}
              onOpenTask={() => undefined}
              onAddTask={() => undefined}
              onToggleHabit={() => undefined}
              onMoveOverdue={() => undefined}
            />
          </>
        ) : (
          <CalendarYearGrid months={calendar.yearMatrix} activeMonth={calendar.viewMonth} onSelectMonth={() => setMode('month')} />
        )}
      </ScrollView>
    </Screen>
  )
}

const createStyles = (palette: Palette) =>
  StyleSheet.create({
    scroll: { paddingTop: space[3], gap: space[4], paddingBottom: space[4] },
    pageHead: { gap: space[1] },
    greeting: { color: palette.textMuted, fontSize: type.xs, fontWeight: weight.semibold, letterSpacing: 1.6 },
    pageTitle: { color: palette.text, fontSize: 34, lineHeight: 40, fontWeight: weight.bold, letterSpacing: -0.8 },
    actions: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space[3] },
    todayPill: {
      minHeight: 44,
      paddingHorizontal: space[5],
      borderRadius: radius.pill,
      borderWidth: 1,
      borderColor: palette.uiBorder,
      backgroundColor: palette.surface,
      alignItems: 'center',
      justifyContent: 'center',
    },
    todayPillText: { color: palette.text, fontSize: type.sm, fontWeight: weight.semibold },
    arrows: { flexDirection: 'row', gap: space[2] },
    iconButton: {
      width: 44,
      height: 44,
      borderRadius: radius.pill,
      borderWidth: 1,
      borderColor: palette.uiBorder,
      backgroundColor: palette.surface,
      alignItems: 'center',
      justifyContent: 'center',
    },
    iconText: { color: palette.text, fontSize: type.xl },
    toolbar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space[3] },
    periodTitle: { flexShrink: 1, color: palette.text, fontSize: type.xl, fontWeight: weight.bold, letterSpacing: -0.3 },
    segmented: {
      flexDirection: 'row',
      padding: 3,
      borderRadius: radius.pill,
      borderWidth: 1,
      borderColor: palette.uiBorder,
      backgroundColor: palette.surface,
    },
    segment: { minHeight: 36, paddingHorizontal: space[4], borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center' },
    segmentOn: { backgroundColor: palette.accent },
    segmentText: { color: palette.textSecondary, fontSize: type.xs, fontWeight: weight.semibold },
    segmentTextOn: { color: palette.background },
    attention: {
      borderWidth: 1,
      borderRadius: radius.lg,
      borderColor: `${palette.warning}47`,
      backgroundColor: `${palette.warning}12`,
      padding: space[3],
      gap: space[2],
    },
    attentionTitle: { color: palette.warning, fontSize: type.xs, fontWeight: weight.semibold },
    attentionLabel: { color: palette.text, fontSize: type.sm, fontWeight: weight.medium },
  })
