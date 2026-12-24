// Данные календаря — порт carbon-core/composables/useCalendarData.ts.
// Чистый расчёт из срезов workspace: никакой загрузки, всё уже пришло с синком.
import { useMemo, useState } from 'react'

import {
  buildMonthMatrix,
  buildYearMatrix,
  dateFromKey,
  dayLoad,
  formatMonthRu,
  isDateKey,
  monthAverage,
  overloadThreshold,
  taskFallbackTone,
  type DayLoad,
} from './calendar'
import { dateKey as keyOf, habitStats } from './product'
import type { CompletionLogEntry, Tag, Task } from './types'

export type CalendarHabitEntry = {
  id: string
  title: string
  done: boolean
  streak: number
}

export type CalendarMonthSummary = {
  tasks: number
  habits: number
  overdue: number
  streak: number
}

function compareTasks(a: Task, b: Task): number {
  const timeCompare = (a.targetTime || '99:99').localeCompare(b.targetTime || '99:99')
  if (timeCompare !== 0) return timeCompare
  return a.title.localeCompare(b.title, 'ru')
}

export function useCalendarData(tasks: Task[], completionLog: CompletionLogEntry[], tags: Tag[]) {
  // «Сегодня» фиксируется на момент монтирования: Date.now() в рендере запрещён.
  const [todayKey] = useState(() => keyOf(Date.now()))
  const [view, setViewState] = useState(() => {
    const now = new Date()
    return { year: now.getFullYear(), month: now.getMonth() }
  })

  const tagsById = useMemo(() => {
    const map = new Map<string, Tag>()
    for (const tag of tags) map.set(tag.id, tag)
    return map
  }, [tags])

  const monthTitle = useMemo(
    () => formatMonthRu(new Date(view.year, view.month, 1)),
    [view],
  )

  const habitTasks = useMemo(
    () => tasks.filter((task) => task.type === 'HABIT' && !(task.archivedAt && !task.done)),
    [tasks],
  )

  const habitLogByDay = useMemo(() => {
    const habitIds = new Set(habitTasks.map((task) => task.id))
    const map = new Map<string, Set<string>>()
    for (const entry of completionLog) {
      if (!habitIds.has(entry.taskId)) continue
      const key = isDateKey(entry.dateKey) ? entry.dateKey : keyOf(entry.at)
      const done = map.get(key) ?? new Set<string>()
      done.add(entry.taskId)
      map.set(key, done)
    }
    return map
  }, [habitTasks, completionLog])

  const habitStreakById = useMemo(() => {
    const map = new Map<string, number>()
    for (const habit of habitTasks) {
      map.set(habit.id, habitStats(completionLog, habit.id, todayKey).streak)
    }
    return map
  }, [habitTasks, completionLog, todayKey])

  const monthMatrix = useMemo(
    () => buildMonthMatrix(view.year, view.month, 1, todayKey),
    [view, todayKey],
  )

  const yearMatrix = useMemo(
    () => buildYearMatrix(view.year, tasks, completionLog, todayKey),
    [view.year, tasks, completionLog, todayKey],
  )

  const tasksByDay = useMemo(() => {
    const map = new Map<string, Task[]>()
    for (const task of tasks) {
      if (task.type === 'HABIT' || task.type === 'PURCHASE') continue
      if (task.archivedAt && !task.done) continue
      const key = task.targetDate
      if (!isDateKey(key)) continue
      const list = map.get(key) ?? []
      list.push(task)
      map.set(key, list)
    }
    for (const list of map.values()) list.sort(compareTasks)
    return map
  }, [tasks])

  const loadForDay = (dayKey: string): DayLoad =>
    dayLoad(dayKey, tasks, completionLog, todayKey)

  const loadByDay = useMemo(() => {
    const keys = new Set(monthMatrix.flat().map((day) => day.key))
    keys.add(todayKey)
    const map = new Map<string, DayLoad>()
    for (const key of keys) map.set(key, dayLoad(key, tasks, completionLog, todayKey))
    return map
  }, [monthMatrix, tasks, completionLog, todayKey])

  const habitEntriesForDay = (dayKey: string): CalendarHabitEntry[] => {
    const done = habitLogByDay.get(dayKey) ?? new Set<string>()
    return habitTasks
      .filter((habit) => dayKey === todayKey || done.has(habit.id))
      .map((habit) => ({
        id: habit.id,
        title: habit.title,
        done: done.has(habit.id),
        streak: habitStreakById.get(habit.id) ?? 0,
      }))
  }

  const habitsByDay = useMemo(() => {
    const doneMap = habitLogByDay
    const map = new Map<string, CalendarHabitEntry[]>()
    for (const day of monthMatrix.flat()) {
      const done = doneMap.get(day.key) ?? new Set<string>()
      map.set(
        day.key,
        habitTasks
          .filter((habit) => day.key === todayKey || done.has(habit.id))
          .map((habit) => ({
            id: habit.id,
            title: habit.title,
            done: done.has(habit.id),
            streak: habitStreakById.get(habit.id) ?? 0,
          })),
      )
    }
    const todayDone = doneMap.get(todayKey) ?? new Set<string>()
    map.set(
      todayKey,
      habitTasks.map((habit) => ({
        id: habit.id,
        title: habit.title,
        done: todayDone.has(habit.id),
        streak: habitStreakById.get(habit.id) ?? 0,
      })),
    )
    return map
  }, [monthMatrix, habitTasks, habitLogByDay, habitStreakById, todayKey])

  const overload = useMemo(() => {
    const average = monthAverage(monthMatrix, tasks, completionLog, todayKey)
    return overloadThreshold(average)
  }, [monthMatrix, tasks, completionLog, todayKey])

  const overdueTasks = useMemo(
    () =>
      tasks
        .filter(
          (task) =>
            task.type !== 'HABIT' &&
            task.type !== 'PURCHASE' &&
            !task.done &&
            !(task.archivedAt && !task.done) &&
            isDateKey(task.targetDate) &&
            task.targetDate < todayKey,
        )
        .sort(compareTasks),
    [tasks, todayKey],
  )

  const overdueByDay = useMemo(() => {
    const map = new Map<string, number>()
    for (const task of overdueTasks) {
      if (!task.targetDate) continue
      map.set(task.targetDate, (map.get(task.targetDate) ?? 0) + 1)
    }
    return map
  }, [overdueTasks])

  const todayLoad = useMemo(
    () => dayLoad(todayKey, tasks, completionLog, todayKey),
    [todayKey, tasks, completionLog],
  )

  const monthSummary = useMemo<CalendarMonthSummary>(() => {
    const keys = new Set(monthMatrix.flat().filter((day) => day.inMonth).map((day) => day.key))
    let taskCount = 0
    let habitCount = 0
    for (const key of keys) {
      taskCount += tasksByDay.get(key)?.length ?? 0
      habitCount += habitLogByDay.get(key)?.size ?? 0
    }
    let streak = 0
    for (const habit of habitTasks) {
      streak = Math.max(streak, habitStreakById.get(habit.id) ?? 0)
    }
    return { tasks: taskCount, habits: habitCount, overdue: overdueTasks.length, streak }
  }, [monthMatrix, tasksByDay, habitLogByDay, habitTasks, habitStreakById, overdueTasks])

  // Цвет точки: цвет тега задачи/привычки или детерминированный тон по id.
  const dotsByDay = useMemo(() => {
    const taskTone = (task: Pick<Task, 'id' | 'tagIds' | 'tags'>): string => {
      for (const tagId of task.tagIds || []) {
        const tag = tagsById.get(tagId)
        if (tag?.color) return tag.color
      }
      const embedded = task.tags?.find((tag) => tag.color)?.color
      return embedded || taskFallbackTone(task.id)
    }


    const map = new Map<string, string[]>()
    for (const day of monthMatrix.flat()) {
      const tones: string[] = []
      const dayTasks = tasksByDay.get(day.key) ?? []
      for (const task of dayTasks) {
        if (task.done) tones.push(taskTone(task))
      }
      const doneHabits = habitLogByDay.get(day.key)
      if (doneHabits) {
        for (const habit of habitTasks) {
          if (doneHabits.has(habit.id)) tones.push(taskTone(habit))
        }
      }
      for (const task of dayTasks) {
        if (!task.done) tones.push(taskTone(task))
      }
      map.set(day.key, tones.slice(0, 5))
    }
    return map
  }, [monthMatrix, tasksByDay, habitLogByDay, habitTasks, tagsById])

  function setView(year: number, month: number) {
    setViewState({ year, month })
  }

  function shiftMonth(delta: number) {
    setViewState((current) => {
      const date = new Date(current.year, current.month + delta, 1)
      return { year: date.getFullYear(), month: date.getMonth() }
    })
  }

  function shiftYear(delta: number) {
    setViewState((current) => ({ ...current, year: current.year + delta }))
  }

  function goToToday() {
    const today = dateFromKey(todayKey)
    setViewState({ year: today.getFullYear(), month: today.getMonth() })
  }

  return {
    todayKey,
    viewYear: view.year,
    viewMonth: view.month,
    monthTitle,
    yearTitle: String(view.year),
    monthMatrix,
    yearMatrix,
    tasksByDay,
    loadByDay,
    dotsByDay,
    habitsByDay,
    overload,
    overdueByDay,
    todayLoad,
    monthSummary,
    loadForDay,
    habitEntriesForDay,
    setView,
    shiftMonth,
    shiftYear,
    goToToday,
  }
}
