// Математика календаря — 1:1 порт carbon-core/utils/calendarMath.ts и taskTone.ts.
// Только Date и массивы месяцев: Intl в Hermes есть, но формат веба зависит
// от локали, а маска должна совпадать буква в букву.
import type { CompletionLogEntry, Task } from './types'

export type CalendarDay = {
  key: string
  date: Date
  day: number
  inMonth: boolean
  isToday: boolean
  isWeekend: boolean
}

export type DayLoad = {
  planned: number
  done: number
  habits: number
  workload: number
  total: number
}

export type YearDay = {
  key: string
  day: number
  weekday: number
  total: number
  level: 0 | 1 | 2 | 3 | 4
}

export type YearMonthSummary = {
  year: number
  month: number
  label: string
  shortLabel: string
  leadingBlanks: number
  eventCount: number
  days: YearDay[]
}

export const WEEKDAYS_RU = ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'] as const

export const MONTHS_RU = [
  'Январь',
  'Февраль',
  'Март',
  'Апрель',
  'Май',
  'Июнь',
  'Июль',
  'Август',
  'Сентябрь',
  'Октябрь',
  'Ноябрь',
  'Декабрь',
] as const

const MONTHS_SHORT_RU = [
  'янв',
  'фев',
  'мар',
  'апр',
  'май',
  'июн',
  'июл',
  'авг',
  'сен',
  'окт',
  'ноя',
  'дек',
] as const

const MONTHS_GENITIVE_RU = [
  'января',
  'февраля',
  'марта',
  'апреля',
  'мая',
  'июня',
  'июля',
  'августа',
  'сентября',
  'октября',
  'ноября',
  'декабря',
] as const

const DATE_KEY_PATTERN = /^\d{4}-\d{2}-\d{2}$/

function pad2(value: number): string {
  return String(value).padStart(2, '0')
}

export function getDateKey(date: Date): string {
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`
}

export function isDateKey(value: unknown): value is string {
  if (typeof value !== 'string' || !DATE_KEY_PATTERN.test(value) || value.startsWith('0000')) {
    return false
  }
  const date = new Date(`${value}T12:00:00`)
  return Number.isFinite(date.getTime()) && getDateKey(date) === value
}

export function dateFromKey(key: string): Date {
  const [year, month, day] = key.split('-').map(Number)
  return new Date(year || 1970, (month || 1) - 1, day || 1, 12)
}

export function toDateKey(year: number, month: number, day: number): string {
  return getDateKey(new Date(year, month, day))
}

export function shiftDateKey(key: string, days: number): string {
  const date = dateFromKey(key)
  date.setDate(date.getDate() + days)
  return getDateKey(date)
}

// Отметка привычки: явный dateKey важнее отметки времени.
function completionDateKey(entry: CompletionLogEntry): string | null {
  if (isDateKey(entry.dateKey)) return entry.dateKey
  if (!Number.isFinite(entry.at)) return null
  const date = new Date(entry.at)
  if (!Number.isFinite(date.getTime())) return null
  return getDateKey(date)
}

export function buildMonthMatrix(
  year: number,
  month: number,
  weekStartsOn = 1,
  todayKey = getDateKey(new Date()),
): CalendarDay[][] {
  const first = new Date(year, month, 1)
  const offset = (first.getDay() - weekStartsOn + 7) % 7
  const matrix: CalendarDay[][] = []

  for (let row = 0; row < 6; row += 1) {
    const days: CalendarDay[] = []
    for (let column = 0; column < 7; column += 1) {
      const date = new Date(
        first.getFullYear(),
        first.getMonth(),
        first.getDate() - offset + row * 7 + column,
      )
      const key = getDateKey(date)
      days.push({
        key,
        date,
        day: date.getDate(),
        inMonth:
          date.getFullYear() === first.getFullYear() && date.getMonth() === first.getMonth(),
        isToday: key === todayKey,
        isWeekend: date.getDay() === 0 || date.getDay() === 6,
      })
    }
    matrix.push(days)
  }

  return matrix
}

export function dayIntensity(total: number, average: number): 0 | 1 | 2 | 3 | 4 {
  if (total <= 0) return 0
  if (average <= 0) return 1
  if (total < average) return 1
  if (total < average * 1.5) return 2
  if (total < average * 2.5) return 3
  return 4
}

export function buildYearMatrix(
  year: number,
  tasks: Task[] = [],
  habitLog: CompletionLogEntry[] = [],
  todayKey = getDateKey(new Date()),
): YearMonthSummary[] {
  const taskCountByDay = new Map<string, number>()
  const habitIds = new Set<string>()

  for (const task of tasks) {
    if (task.type === 'HABIT') {
      if (!(task.archivedAt && !task.done)) habitIds.add(task.id)
      continue
    }
    if (task.type === 'PURCHASE') continue
    if (task.archivedAt && !task.done) continue
    if (!isDateKey(task.targetDate)) continue
    taskCountByDay.set(task.targetDate, (taskCountByDay.get(task.targetDate) ?? 0) + 1)
  }

  const habitDoneByDay = new Map<string, Set<string>>()
  for (const entry of habitLog) {
    if (!habitIds.has(entry.taskId)) continue
    const key = completionDateKey(entry)
    if (!key) continue
    const done = habitDoneByDay.get(key) ?? new Set<string>()
    done.add(entry.taskId)
    habitDoneByDay.set(key, done)
  }

  return Array.from({ length: 12 }, (_, month) => {
    const daysInMonth = new Date(year, month + 1, 0).getDate()
    const firstWeekday = (new Date(year, month, 1).getDay() + 6) % 7
    const rawDays = Array.from({ length: daysInMonth }, (_, index) => {
      const day = index + 1
      const key = toDateKey(year, month, day)
      const completedHabits = habitDoneByDay.get(key)?.size ?? 0
      const expectedHabits =
        key === todayKey ? Math.max(0, habitIds.size - completedHabits) : 0
      const scheduledTasks = taskCountByDay.get(key) ?? 0
      return {
        key,
        day,
        weekday: (firstWeekday + index) % 7,
        total: scheduledTasks + completedHabits + expectedHabits,
        events: scheduledTasks + completedHabits,
      }
    })

    const average =
      rawDays.reduce((sum, day) => sum + day.total, 0) / Math.max(rawDays.length, 1)
    const days: YearDay[] = rawDays.map((day) => ({
      key: day.key,
      day: day.day,
      weekday: day.weekday,
      total: day.total,
      level: dayIntensity(day.total, average),
    }))

    return {
      year,
      month,
      label: MONTHS_RU[month],
      shortLabel: MONTHS_SHORT_RU[month],
      leadingBlanks: firstWeekday,
      eventCount: rawDays.reduce((sum, day) => sum + day.events, 0),
      days,
    }
  })
}

export function dayLoad(
  dayKey: string,
  tasks: Task[],
  habitLog: CompletionLogEntry[],
  todayKey = getDateKey(new Date()),
): DayLoad {
  const habitIds = new Set<string>()
  for (const task of tasks) {
    if (task.type !== 'HABIT') continue
    if (task.archivedAt && !task.done) continue
    habitIds.add(task.id)
  }

  let planned = 0
  let done = 0
  for (const task of tasks) {
    if (task.targetDate !== dayKey) continue
    if (task.type === 'HABIT' || task.type === 'PURCHASE') continue
    if (task.archivedAt && !task.done) continue
    if (task.done) done += 1
    else planned += 1
  }

  const doneHabits = new Set<string>()
  for (const entry of habitLog) {
    if (!habitIds.has(entry.taskId)) continue
    if (completionDateKey(entry) !== dayKey) continue
    doneHabits.add(entry.taskId)
  }

  const habits = doneHabits.size
  const expected = dayKey === todayKey ? Math.max(0, habitIds.size - habits) : 0

  return {
    planned: planned + expected,
    done,
    habits,
    workload: planned + done,
    total: planned + done + habits + expected,
  }
}

export function monthAverage(
  matrix: CalendarDay[][],
  tasks: Task[],
  habitLog: CompletionLogEntry[],
  todayKey = getDateKey(new Date()),
): number {
  const days = matrix.flat().filter((day) => day.inMonth)
  if (!days.length) return 0
  const total = days.reduce(
    (sum, day) => sum + dayLoad(day.key, tasks, habitLog, todayKey).workload,
    0,
  )
  return total / days.length
}

export function overloadThreshold(average: number): number {
  return Math.max(4, average * 1.5)
}

export function isOverloaded(load: DayLoad, threshold: number): boolean {
  return load.workload >= threshold
}

export function formatMonthRu(date: Date): string {
  return `${MONTHS_RU[date.getMonth()]} ${date.getFullYear()}`
}

export function formatYearRu(year: number): string {
  return String(year)
}

export function formatDayRu(date: Date): string {
  return `${date.getDate()} ${MONTHS_GENITIVE_RU[date.getMonth()]}`
}

// Палитра задач/привычек без тега — та же, что в аналитике веба (taskTone.ts).
export const TASK_FALLBACK_TONES = [
  '#4caf7f',
  '#f59e0b',
  '#c9b06a',
  '#c08a52',
  '#ff4d4d',
  '#d6d6d6',
]

export function hashToneIndex(input: string): number {
  let hash = 0
  for (let index = 0; index < input.length; index += 1) {
    hash = (hash * 31 + input.charCodeAt(index)) >>> 0
  }
  return hash % TASK_FALLBACK_TONES.length
}

export function taskFallbackTone(id: string): string {
  return TASK_FALLBACK_TONES[hashToneIndex(id)]
}
