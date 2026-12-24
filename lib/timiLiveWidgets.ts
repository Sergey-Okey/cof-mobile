import { mergeActivityCounts } from './analytics'
import { dateFromKey, shiftDateKey } from './calendar'
import type { Task, Workspace } from './types'

export const TIMI_WIDGET_TITLES = {
  tasks: 'Задачи',
  habits: 'Привычки',
  calendar: 'Календарь',
  stats: 'Статистика',
  boards: 'Доски',
} as const

export type TimiLiveWidgetKind = keyof typeof TIMI_WIDGET_TITLES
export type TimiTool = TimiLiveWidgetKind | 'files'
export function isTimiLiveWidgetKind(value: unknown): value is TimiLiveWidgetKind {
  return typeof value === 'string' && Object.hasOwn(TIMI_WIDGET_TITLES, value)
}
export type TimiTaskFilter = 'today' | 'open' | 'overdue' | 'done'

const commands: Record<TimiTool, readonly string[]> = {
  tasks: ['задачи', 'мои задачи', 'список задач', 'задачи на сегодня', 'открытые задачи'],
  habits: ['привычки', 'мои привычки', 'список привычек', 'привычки на сегодня'],
  calendar: ['календарь', 'мой календарь', 'расписание', 'мой график'],
  stats: ['статистика', 'моя статистика', 'аналитика', 'моя активность', 'статистику', 'аналитику'],
  boards: ['доски', 'мои доски', 'прогресс досок', 'прогресс по доскам'],
  files: ['вложения', 'файл', 'фото', 'загрузить файл', 'прикрепить файл', 'добавить вложение', 'выбрать файл', 'выбрать фото', 'добавить фото', 'прикрепить фото'],
}

export function matchTimiTool(input: string): TimiTool | null {
  const clean = input.trim().toLocaleLowerCase('ru').replace(/[.!?]+$/, '').replace(/\s+/g, ' ')
    .replace(/^(?:тими[, ]+)?(?:покажи(?:те)?|открой(?:те)?|посмотреть|показать|открыть) +/, '')
  return (Object.keys(commands) as TimiTool[]).find((key) => commands[key].includes(clean)) ?? null
}

export function liveTasks(tasks: Task[], filter: TimiTaskFilter, today: string): Task[] {
  return tasks.filter((task) => task.type.startsWith('TASK_') && !task.archivedAt && (
    filter === 'today' ? task.targetDate === today : filter === 'done' ? task.done
      : !task.done && (filter !== 'overdue' || (!!task.targetDate && task.targetDate < today))
  )).sort(compareTimiTasks)
}

export function calendarTimiTasks(tasks: Task[], day: string): Task[] {
  return tasks.filter((task) => task.type.startsWith('TASK_') && !task.archivedAt && task.targetDate === day).sort(compareTimiTasks)
}

function compareTimiTasks(a: Task, b: Task): number {
  return Number(a.done) - Number(b.done)
    || (a.targetDate ?? '9999').localeCompare(b.targetDate ?? '9999')
    || (a.targetTime ?? '99:99').localeCompare(b.targetTime ?? '99:99')
    || a.title.localeCompare(b.title, 'ru')
}

export function timiWeekDays(selected: string): string[] {
  const backToMonday = (dateFromKey(selected).getDay() + 6) % 7
  return Array.from({ length: 7 }, (_, index) => shiftDateKey(selected, index - backToMonday))
}

export function timiActivity(data: Workspace, today: string, range: number) {
  const counts = mergeActivityCounts({
    log: data.tasks?.completionLog,
    history: data.tasks?.completedTasksHistory,
    tasks: data.tasks?.tasks,
  })
  return Array.from({ length: range }, (_, index) => {
    const day = shiftDateKey(today, index - range + 1)
    return { day, count: counts.get(day) ?? 0 }
  })
}
