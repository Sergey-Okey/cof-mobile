// Метрики нативного экрана вычисляются из синхронизированного рабочего пространства.
// Даты используют локальный календарь, период не изменяет историю.

import { dateKey as getLocalDateKey } from './product'
import type { Branch, CompletionLogEntry, Tag, Task, TaskType } from './types'

export { getLocalDateKey }

export type TrendDir = 'up' | 'down' | 'flat'

export type ActivityTrend = {
  dir: TrendDir
  label: string
  pct: number
}

export type AnalyticsRangeDays = 7 | 14 | 30

export type ActivityDayPoint = {
  date: string
  label: string
  shortLabel: string
  count: number
  isToday: boolean
}

export type AnalyticsCompletionEvent = {
  at: number
  taskId: string
  type: TaskType | string
  title: string
}

export type TaskTypeStat = {
  key: TaskType
  label: string
  count: number
  percent: number
}

export type BranchStat = {
  id: string
  name: string
  color: string
  total: number
  done: number
  progress: number
}

export type HabitStatItem = {
  id: string
  title: string
  activeToday: boolean
  color?: string
  label: string
  completions: number
  streak: number
  longest: number
}

export type TagStat = {
  id: string
  name: string
  color: string
  total: number
  done: number
  percent: number
  share: number
}

export type FocusMetric = { key: string; label: string; value: number }

const TASK_TYPE_LABELS: Record<string, string> = {
  HABIT: 'Привычки',
  TASK_DAY: 'День',
  TASK_WEEK: 'Неделя',
  TASK_MONTH: 'Месяц',
  TASK_YEAR: 'Год',
  PURCHASE: 'Покупки',
}

const ANALYTICS_TASK_TYPES: TaskType[] = [
  'HABIT',
  'TASK_DAY',
  'TASK_WEEK',
  'TASK_MONTH',
  'TASK_YEAR',
]

export function computeActivityTrend(counts: number[]): ActivityTrend {
  if (counts.length < 4) {
    return { dir: 'flat', label: 'Мало данных для тренда', pct: 0 }
  }

  const mid = Math.floor(counts.length / 2)
  const firstAvg = counts.slice(0, mid).reduce((sum, value) => sum + value, 0) / Math.max(mid, 1)
  const secondAvg =
    counts.slice(mid).reduce((sum, value) => sum + value, 0) / Math.max(counts.length - mid, 1)

  if (firstAvg <= 0 && secondAvg <= 0) {
    return { dir: 'flat', label: 'Без изменений', pct: 0 }
  }
  if (firstAvg <= 0) {
    return { dir: 'up', label: 'Рост к концу периода', pct: 100 }
  }

  const pct = Math.round(((secondAvg - firstAvg) / firstAvg) * 100)
  if (pct > 3) return { dir: 'up', label: `Рост на ${pct}%`, pct }
  if (pct < -3) return { dir: 'down', label: `Снижение на ${Math.abs(pct)}%`, pct }
  return { dir: 'flat', label: 'Стабильный темп', pct }
}

export function milestoneProgressWeight(input: {
  linkedDone: number
  linkedTotal: number
  status?: string
  achieved?: boolean
}): number {
  if (input.linkedTotal > 0) return input.linkedDone / input.linkedTotal
  if (input.status === 'completed' || input.achieved) return 1
  if (input.status === 'active') return 0.5
  return 0
}

export function branchProgressPercent(weights: number[]): number {
  if (!weights.length) return 0
  const sum = weights.reduce((total, value) => total + value, 0)
  return Math.round((sum / weights.length) * 100)
}

export function weightedBranchesScore(
  branches: { progress: number; total: number }[],
): number {
  const withMilestones = branches.filter((branch) => branch.total > 0)
  if (!withMilestones.length) return 0
  const totalWeight = withMilestones.reduce((sum, branch) => sum + branch.total, 0)
  if (!totalWeight) return 0
  const weighted = withMilestones.reduce(
    (sum, branch) => sum + branch.progress * branch.total,
    0,
  )
  return Math.round(weighted / totalWeight)
}

export function computeStreak(
  history: Map<string, number>,
  todayKey: string,
): { current: number; longest: number } {
  let current = 0
  const cursor = new Date(`${todayKey}T12:00:00`)
  const todayCount = history.get(todayKey) ?? 0
  if (todayCount > 0) current += 1
  cursor.setDate(cursor.getDate() - 1)
  for (;;) {
    const key = getLocalDateKey(cursor)
    const count = history.get(key)
    if (count === undefined || count <= 0) break
    current += 1
    cursor.setDate(cursor.getDate() - 1)
  }

  const sortedDates = [...history.entries()].sort((a, b) => a[0].localeCompare(b[0]))
  let longest = 0
  let run = 0
  let prevDate: string | null = null
  for (const [date, count] of sortedDates) {
    if (count > 0) {
      if (prevDate) {
        const prev = new Date(`${prevDate}T12:00:00`)
        prev.setDate(prev.getDate() + 1)
        run = getLocalDateKey(prev) === date ? run + 1 : 1
      } else {
        run = 1
      }
      longest = Math.max(longest, run)
      prevDate = date
    } else {
      run = 0
      prevDate = null
    }
  }

  return { current, longest: Math.max(longest, current) }
}

// ---------- Журнал завершений (веб: utils/analyticsMath.ts) ----------

function isPurchase(type?: string): boolean {
  return type === 'PURCHASE'
}

function bumpCount(map: Map<string, number>, date: string, delta = 1): void {
  if (!date || !delta) return
  map.set(date, (map.get(date) || 0) + delta)
}

export function collectTaskCompletionEvents(tasks: Task[]): AnalyticsCompletionEvent[] {
  const events: AnalyticsCompletionEvent[] = []
  const seen = new Set<string>()

  const push = (task: Task, at: number | undefined) => {
    if (!task.id || !at) return
    const key = `${task.id}:${at}`
    if (seen.has(key)) return
    seen.add(key)
    events.push({
      at,
      taskId: task.id,
      type: task.type || 'TASK_DAY',
      title: task.title || 'Задача',
    })
  }

  for (const task of tasks) {
    if (isPurchase(task.type)) continue
    if (task.done && task.completedAt) push(task, task.completedAt)
    if (task.type === 'HABIT' && task.lastCompletedAt) push(task, task.lastCompletedAt)
  }

  return events
}

export function mergeActivityCounts(input: {
  history?: { date: string; count: number }[]
  log?: CompletionLogEntry[]
  tasks?: Task[]
}): Map<string, number> {
  const historyMap = new Map<string, number>()
  for (const item of input.history || []) {
    if (!item?.date) continue
    historyMap.set(item.date, Math.max(historyMap.get(item.date) || 0, item.count || 0))
  }

  const logMap = new Map<string, number>()
  for (const entry of input.log || []) {
    if (!entry?.at) continue
    bumpCount(logMap, getLocalDateKey(new Date(entry.at)))
  }

  const taskMap = new Map<string, number>()
  for (const event of collectTaskCompletionEvents(input.tasks || [])) {
    bumpCount(taskMap, getLocalDateKey(new Date(event.at)))
  }

  const merged = new Map<string, number>()
  const dates = new Set([...historyMap.keys(), ...logMap.keys(), ...taskMap.keys()])
  for (const date of dates) {
    merged.set(
      date,
      Math.max(historyMap.get(date) || 0, logMap.get(date) || 0, taskMap.get(date) || 0),
    )
  }
  return merged
}

export function mergeCompletionEvents(input: {
  log?: CompletionLogEntry[]
  tasks?: Task[]
}): AnalyticsCompletionEvent[] {
  const fromLog: AnalyticsCompletionEvent[] = []
  const seen = new Set<string>()
  for (const entry of input.log || []) {
    if (!entry?.at || !entry.taskId) continue
    const key = `${entry.taskId}:${entry.at}`
    if (seen.has(key)) continue
    seen.add(key)
    fromLog.push({
      at: entry.at,
      taskId: entry.taskId,
      type: entry.type || 'TASK_DAY',
      title: entry.title || 'Задача',
    })
  }

  const extra = collectTaskCompletionEvents(input.tasks || []).filter(
    (event) => !seen.has(`${event.taskId}:${event.at}`),
  )
  return [...fromLog, ...extra].sort((a, b) => b.at - a.at)
}

// ---------- Привычки (веб: utils/habitStats.ts) ----------

export function computeHabitStat(
  log: CompletionLogEntry[],
  taskId: string,
  todayKey = getLocalDateKey(new Date()),
): { completions: number; streak: number; longest: number } {
  const days = new Map<string, number>()
  for (const entry of log) {
    if (entry.taskId !== taskId) continue
    const key = entry.dateKey || getLocalDateKey(new Date(entry.at))
    days.set(key, (days.get(key) || 0) + 1)
  }
  const completions = [...days.values()].reduce((sum, count) => sum + count, 0)
  const streak = computeStreak(days, todayKey)
  return { completions, streak: streak.current, longest: streak.longest }
}

// ---------- Производные метрики (веб: useAnalyticsMetrics) ----------

function createDateRange(daysCount: number, todayKey: string): { key: string; label: string; shortLabel: string }[] {
  const today = new Date(todayKey + 'T12:00:00')
  return Array.from({ length: daysCount }, (_, index) => {
    const date = new Date(today)
    date.setDate(today.getDate() - (daysCount - 1 - index))
    return {
      key: getLocalDateKey(date),
      label: date.toLocaleDateString('ru-RU', {
        day: '2-digit',
        month: 'short',
        weekday: 'short',
      }),
      shortLabel: date.toLocaleDateString('ru-RU', { day: '2-digit', month: 'short' }),
    }
  })
}

function isSameLocalDay(timestamp: number | undefined, todayKey: string): boolean {
  return Boolean(timestamp) && getLocalDateKey(new Date(timestamp as number)) === todayKey
}

// Все метрики сразу по воркспейсу за диапазон. В вебе это computed-ы
// useAnalyticsMetrics; здесь один чистый вызов — экрану хватит useMemo.
export function buildAnalytics(input: {
  workspace: WorkspaceLike
  rangeDays: AnalyticsRangeDays
  todayKey?: string
}): AnalyticsModel {
  const { workspace, rangeDays } = input
  const todayKey = input.todayKey ?? getLocalDateKey(new Date())

  const allTasks = workspace.tasks?.tasks ?? []
  const analyticsTasks = allTasks.filter((task) => task.type !== 'PURCHASE')
  const log = (workspace.tasks?.completionLog ?? []).filter(entry => entry.type !== 'PURCHASE')
  const history = workspace.tasks?.completedTasksHistory ?? []
  const tags = workspace.tags?.tags ?? []

  const habitsCount = analyticsTasks.filter((task) => task.type === 'HABIT').length

  const activityByDate = mergeActivityCounts({ history, log, tasks: analyticsTasks })

  const buildSeries = (daysCount: number): ActivityDayPoint[] =>
    createDateRange(daysCount, todayKey).map((date) => ({
      date: date.key,
      label: date.label,
      shortLabel: date.shortLabel,
      count: activityByDate.get(date.key) ?? 0,
      isToday: date.key === todayKey,
    }))

  const activitySeries = buildSeries(rangeDays)
  const heatmapDays = buildSeries(30)

  const periodTotal = activitySeries.reduce((sum, day) => sum + day.count, 0)
  const periodAverage = activitySeries.length
    ? (periodTotal / activitySeries.length).toFixed(1)
    : '0'
  const activityTrend = computeActivityTrend(activitySeries.map((day) => day.count))

  const streakInfo = computeStreak(activityByDate, todayKey)

  const completionEvents = mergeCompletionEvents({ log, tasks: analyticsTasks })
    .filter((entry) => {
      const startKey = activitySeries[0]?.date
      const date = getLocalDateKey(new Date(entry.at))
      return (!startKey || date >= startKey) && date <= todayKey
    })
    .map((entry) => ({
      ...entry,
      title: entry.title || allTasks.find((task) => task.id === entry.taskId)?.title || 'Задача',
    }))

  const hours = Array.from({ length: 24 }, (_, hour) => ({
    key: `${hour}`,
    label: `${String(hour).padStart(2, '0')}:00`,
    value: 0,
  }))
  for (const event of completionEvents) {
    hours[new Date(event.at).getHours()].value += 1
  }
  const maxHour = Math.max(...hours.map((item) => item.value), 1)
  const hourBarStats = hours
    .filter((hour) => hour.value > 0)
    .sort((a, b) => b.value - a.value)
    .slice(0, 8)
    .map((hour) => ({
      key: hour.key,
      label: hour.label,
      value: hour.value,
      percent: Math.round((hour.value / maxHour) * 100),
    }))

  const taskTypeStats: TaskTypeStat[] = ANALYTICS_TASK_TYPES.map((type) => {
    const count = analyticsTasks.filter((task) => task.type === type).length
    return {
      key: type,
      label: TASK_TYPE_LABELS[type] ?? type,
      count,
      percent: Math.round((count / Math.max(analyticsTasks.length, 1)) * 100),
    }
  })

  // Ветки: сначала этапы с привязанными задачами, иначе прямые связи (веб: branchStats).
  const branches = workspace.branches?.branches ?? []
  const branchStats: BranchStat[] = branches.map(
    (branch) => {
      const milestones = branch.milestones ?? []
      if (milestones.length > 0) {
        const weights = milestones.map((milestone) => {
          const linked = (milestone.taskIds ?? [])
            .map((id) => allTasks.find((task) => task.id === id))
            .filter(Boolean)
          return milestoneProgressWeight({
            linkedDone: linked.filter((task) => task?.done).length,
            linkedTotal: linked.length,
            status: milestone.status,
            achieved: milestone.achieved,
          })
        })
        return {
          id: branch.id,
          name: branch.displayName,
          color: branch.markerColor || '#d6d6d6',
          total: milestones.length,
          done: weights.filter((value) => value >= 1).length,
          progress: branchProgressPercent(weights),
        }
      }

      const linkedIds = new Set([...(branch.taskIds ?? []), ...(branch.directTaskIds ?? [])])
      const linked = allTasks.filter(
        (task) => linkedIds.has(task.id) && task.type !== 'PURCHASE',
      )
      const done = linked.filter((task) =>
        task.type === 'HABIT' ? Boolean(task.lastCompletedAt) : task.done,
      ).length
      const total = linked.length
      return {
        id: branch.id,
        name: branch.displayName,
        color: branch.markerColor || '#d6d6d6',
        total,
        done,
        progress: total ? Math.round((done / total) * 100) : 0,
      }
    },
  )
  const branchesProgressScore = weightedBranchesScore(branchStats)

  const habitStats: HabitStatItem[] = analyticsTasks
    .filter((task) => task.type === 'HABIT')
    .map((habit) => {
      const detail = computeHabitStat(log, habit.id, todayKey)
      const activeToday = isSameLocalDay(habit.lastCompletedAt, todayKey)
      return {
        id: habit.id,
        title: habit.title,
        activeToday,
        color: (habit.tagIds ?? []).map(id => tags.find(tag => tag.id === id)?.color).find(color => typeof color === 'string') ?? habit.tags?.find(tag => !!tag.color)?.color,
        label: activeToday ? 'сегодня' : 'ожидает',
        completions: detail.completions,
        streak: detail.streak,
        longest: detail.longest,
      }
    })

  const activeHabitsToday = habitStats.filter((habit) => habit.activeToday).length

  // Historical period and habit composition use the same local-day clock as the chart.
  const dayCounts = new Map<string, number>()
  const habitCounts = new Map<string, number>()
  const habitLogKeys = new Set<string>()
  const countHabit = (id: string, date: string) => {
    const key = id + ':' + date
    if (habitLogKeys.has(key)) return
    habitLogKeys.add(key)
    dayCounts.set(date, (dayCounts.get(date) ?? 0) + 1)
    if (date >= (activitySeries[0]?.date ?? todayKey) && date <= todayKey) {
      habitCounts.set(id, (habitCounts.get(id) ?? 0) + 1)
    }
  }
  for (const entry of log) {
    if (entry.type === 'HABIT' && entry.at) countHabit(entry.taskId, entry.dateKey || getLocalDateKey(new Date(entry.at)))
  }
  for (const habit of analyticsTasks) {
    if (habit.type === 'HABIT' && habit.lastCompletedAt) countHabit(habit.id, getLocalDateKey(new Date(habit.lastCompletedAt)))
  }
  const habitTrendSeries = activitySeries.map(day => ({ ...day, count: dayCounts.get(day.date) ?? 0 }))
  const habitTones = ['#4caf7f','#6f9bff','#f59e0b','#c08a52','#a58cf5','#ff7373']
  const habitMixItems = habitStats.map(item => {
    const task = analyticsTasks.find(task => task.id === item.id)
    const taggedColor = tags.find(tag => task?.tagIds?.includes(tag.id))?.color
    return { key: item.id, label: item.title, value: habitCounts.get(item.id) ?? 0, color: taggedColor }
  }).filter(item => item.value > 0).sort((a,b) => b.value - a.value).map((item, index) => ({
    ...item, color: typeof item.color === 'string' && /^#[0-9a-f]{6}$/i.test(item.color) ? item.color : habitTones[index % habitTones.length],
  }))

  const habitWeekDays = createDateRange(7, todayKey).map((date) => {
    const doneIds = new Set<string>()
    for (const entry of log) {
      if (entry.type !== 'HABIT') continue
      if (getLocalDateKey(new Date(entry.at)) !== date.key) continue
      doneIds.add(entry.taskId)
    }
    for (const habit of analyticsTasks) {
      if (habit.type !== 'HABIT') continue
      if (
        habit.lastCompletedAt &&
        getLocalDateKey(new Date(habit.lastCompletedAt)) === date.key
      ) {
        doneIds.add(habit.id)
      }
    }
    const weekday = new Date(`${date.key}T12:00:00`).toLocaleDateString('ru-RU', {
      weekday: 'short',
    })
    return {
      key: date.key,
      label: weekday.replace('.', ''),
      count: doneIds.size,
      total: Math.max(habitsCount, 1),
      done: doneIds.size > 0,
      isToday: date.key === todayKey,
    }
  })

  const nonHabits = analyticsTasks.filter((task) => task.type !== 'HABIT')
  const tasksTotal = nonHabits.length
  const tasksDone = nonHabits.filter((task) => task.done).length
  const tasksRate = tasksTotal ? Math.round((tasksDone / tasksTotal) * 100) : 0
  const habitsRate = habitsCount ? Math.round((activeHabitsToday / habitsCount) * 100) : 0
  const branchProgress = branchStats.length
    ? Math.round(
        branchStats.reduce((sum, branch) => sum + branch.progress, 0) / branchStats.length,
      )
    : 0
  const milestoneTotal = branchStats.reduce((sum, branch) => sum + branch.total, 0)
  const milestoneDone = branchStats.reduce((sum, branch) => sum + branch.done, 0)
  const milestonesRate = milestoneTotal ? Math.round((milestoneDone / milestoneTotal) * 100) : 0
  const productiveDays = activitySeries.filter((day) => day.count > 0).length
  const paceRate = Math.round((productiveDays / Math.max(rangeDays, 1)) * 100)
  const maxDaily = Math.max(...activitySeries.map((day) => day.count), 1)
  const avgDaily = activitySeries.length ? periodTotal / activitySeries.length : 0
  const activityRate = Math.min(100, Math.round((avgDaily / maxDaily) * 100))

  const focusMetrics: FocusMetric[] = [
    { key: 'activity', label: 'Активность', value: activityRate },
    { key: 'tasks', label: 'Задачи', value: tasksRate },
    { key: 'habits', label: 'Привычки', value: habitsRate },
    { key: 'branches', label: 'Ветки', value: branchProgress },
    { key: 'milestones', label: 'Этапы', value: milestonesRate },
    { key: 'pace', label: 'Темп', value: paceRate },
  ]
  const focusScore = Math.round(
    focusMetrics.reduce((sum, metric) => sum + metric.value, 0) / Math.max(focusMetrics.length, 1),
  )

  const tagged = tags
    .map((tag) => {
      const tasks = analyticsTasks.filter((task) => (task.tagIds ?? []).includes(tag.id))
      const total = tasks.length
      const done = tasks.filter(
        (task) =>
          task.done || (task.type === 'HABIT' && isSameLocalDay(task.lastCompletedAt, todayKey)),
      ).length
      return {
        id: tag.id,
        name: tag.name,
        color: tag.color || '#d6d6d6',
        total,
        done,
        percent: total ? Math.round((done / total) * 100) : 0,
      }
    })
    .filter((tag) => tag.total > 0)
    .sort((a, b) => b.total - a.total)
    .slice(0, 8)
  const taggedTotal = Math.max(tagged.reduce((sum, tag) => sum + tag.total, 0), 1)
  const tagStats: TagStat[] = tagged.map((tag) => ({
    ...tag,
    share: Math.round((tag.total / taggedTotal) * 100),
  }))

  return {
    analyticsTasks,
    activitySeries,
    heatmapDays,
    periodTotal,
    periodAverage,
    activityTrend,
    hasActivityData: periodTotal > 0,
    currentStreak: streakInfo.current,
    longestStreak: streakInfo.longest,
    hourBarStats,
    taskTypeStats,
    branchStats,
    topBranchStats: [...branchStats]
      .filter((branch) => branch.total > 0)
      .sort((a, b) => b.progress - a.progress || b.done - a.done || b.total - a.total)
      .slice(0, 6),
    branchesProgressScore,
    habitsCount,
    habitStats,
    activeHabitsToday,
    habitWeekDays,
    habitTrendSeries,
    habitMixItems,
    focusMetrics,
    focusScore,
    tagStats,
  }
}

// Форма входа: достаточно слайсов воркспейса (структурно совместим с Workspace).
type WorkspaceLike = {
  tasks?: {
    tasks?: Task[]
    completionLog?: CompletionLogEntry[]
    completedTasksHistory?: { date: string; count: number }[]
  }
  branches?: {
    boards?: { id: string; branches?: Branch[] }[]
    branches?: Branch[]
  }
  tags?: { tags?: Tag[] }
}

export type AnalyticsModel = {
  analyticsTasks: Task[]
  activitySeries: ActivityDayPoint[]
  heatmapDays: ActivityDayPoint[]
  periodTotal: number
  periodAverage: string
  activityTrend: ActivityTrend
  hasActivityData: boolean
  currentStreak: number
  longestStreak: number
  hourBarStats: { key: string; label: string; value: number; percent: number }[]
  taskTypeStats: TaskTypeStat[]
  branchStats: BranchStat[]
  topBranchStats: BranchStat[]
  branchesProgressScore: number
  habitsCount: number
  habitStats: HabitStatItem[]
  activeHabitsToday: number
  habitWeekDays: {
    key: string
    label: string
    count: number
    total: number
    done: boolean
    isToday: boolean
  }[]
  habitTrendSeries: ActivityDayPoint[]
  habitMixItems: {key:string;label:string;value:number;color:string}[]
  focusMetrics: FocusMetric[]
  focusScore: number
  tagStats: TagStat[]
}
