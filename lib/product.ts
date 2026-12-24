import type { BoardDoc, CompletionLogEntry, Tag, Task, TaskType } from './types'

export type { TaskType } from './types'

// Горизонты с лимитом «3 активных задачи» (веб: TASK_*).
export const HORIZON_TYPES: TaskType[] = ['TASK_DAY', 'TASK_WEEK', 'TASK_MONTH', 'TASK_YEAR']

// Буквенные бейджи типа — как в веб-карточке TaskCard.vue.
export const typeLetters: Record<string, string> = {
  HABIT: 'П',
  TASK_DAY: 'Д',
  TASK_WEEK: 'Н',
  TASK_MONTH: 'М',
  TASK_YEAR: 'Г',
  PURCHASE: 'К',
}

const MONTHS_SHORT = ['янв', 'фев', 'мар', 'апр', 'май', 'июн', 'июл', 'авг', 'сен', 'окт', 'ноя', 'дек']

// 'YYYY-MM-DD' → '5 мар' (ручной разбор: Date парсит ключ как UTC).
export function formatDateKey(key: string): string {
  const [year, month, day] = key.split('-').map(Number)
  if (!year || !month || !day) return key
  return `${day} ${MONTHS_SHORT[month - 1] ?? ''}${year === new Date().getFullYear() ? '' : ' ' + year}`
}

export const TASK_TYPES: TaskType[] = [
  'TASK_DAY',
  'TASK_WEEK',
  'TASK_MONTH',
  'TASK_YEAR',
  'HABIT',
  'PURCHASE',
]

export const typeLabels: Record<string, string> = {
  TASK_DAY: 'День',
  TASK_WEEK: 'Неделя',
  TASK_MONTH: 'Месяц',
  TASK_YEAR: 'Год',
  HABIT: 'Привычка',
  PURCHASE: 'Покупка',
}

export function dateKey(value: number | Date): string {
  const date = value instanceof Date ? value : new Date(value)
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${date.getFullYear()}-${month}-${day}`
}

export function newId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`
}

export function leagueName(points: number): string {
  if (points < 1000) return 'Бронза'
  if (points < 3000) return 'Серебро'
  if (points < 6000) return 'Золото'
  return 'Платина'
}

export function levelFrom(completed: number): number {
  return Math.floor(Math.max(0, completed) / 20) + 1
}

// XP за тип задачи — сверено с вебом carbon-core (stores/tasks.store.ts,
// completeTask): HABIT=25, TASK_*=50, PURCHASE=250, всегда × max(1, tags).
// Поле task.xpReward веб в расчёте не использует.
export function pointsFor(type: TaskType | string): number {
  if (type === 'HABIT') return 25
  if (type === 'PURCHASE') return 250
  return 50
}

export function plural(count: number, one: string, few: string, many: string): string {
  const mod10 = count % 10
  const mod100 = count % 100
  if (mod10 === 1 && mod100 !== 11) return one
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return few
  return many
}

// ---------- Лимиты горизонтов (веб: tasks.store.canAddTask) ----------

export function isArchivedTask(task: Task): boolean {
  return Boolean(task.archivedAt) && !task.done
}

// Активные задачи горизонта: не done, не архив. Веб дополнительно требует
// принадлежность активной доске — она приходит параметром activeBoardTaskIds.
export function activeHorizonTasks(
  tasks: Task[],
  type: TaskType,
  activeBoardTaskIds?: Set<string>,
): Task[] {
  return tasks.filter(
    (task) =>
      task.type === type &&
      !task.done &&
      !isArchivedTask(task) &&
      (!activeBoardTaskIds || activeBoardTaskIds.has(task.id)),
  )
}

export function canAddTask(
  tasks: Task[],
  type: TaskType,
  activeBoardTaskIds?: Set<string>,
): boolean {
  if (!type.startsWith('TASK_')) return true
  return activeHorizonTasks(tasks, type, activeBoardTaskIds).length < 3
}

// Счётчики Д/Н/М/Г x/3 для шапки: завершённые в текущем периоде (веб: StatsOverview).
export function completedInPeriod(
  tasks: Task[],
  type: TaskType,
  periodStart: number,
): number {
  return tasks.filter(
    (task) => task.type === type && task.done && task.completedAt && task.completedAt >= periodStart,
  ).length
}

// ---------- Привычки (веб: utils/habitStats.ts) ----------

// Map dateKey → число отметок привычки за день.
export function habitDayCounts(
  log: CompletionLogEntry[],
  taskId: string,
): Map<string, number> {
  const days = new Map<string, number>()
  for (const entry of log) {
    if (entry.taskId !== taskId) continue
    const key = entry.dateKey || dateKey(entry.at)
    days.set(key, (days.get(key) ?? 0) + 1)
  }
  return days
}

export interface HabitStat {
  completions: number
  streak: number
}

// Серия до сегодня: сегодня + подряд идущие дни назад (веб: computeStreak).
export function habitStats(
  completionLog: CompletionLogEntry[],
  taskId: string,
  todayKey: string,
): HabitStat {
  const days = habitDayCounts(completionLog, taskId)
  const completions = [...days.values()].reduce((sum, count) => sum + count, 0)

  const todayCount = days.get(todayKey) ?? 0
  let streak = todayCount > 0 ? 1 : 0
  if (streak) {
    // Идём от вчера назад, пока есть отметки.
    const cursor = new Date(`${todayKey}T12:00:00`)
    for (;;) {
      cursor.setDate(cursor.getDate() - 1)
      const count = days.get(dateKey(cursor))
      if (!count) break
      streak += 1
    }
  }
  return { completions, streak }
}

// ---------- Ветки и доски (веб: branches.store) ----------

// Все задачи, привязанные к доске: taskIds + directTaskIds + milestones,
// без привычек (привычки глобальные — веб: collectBoardLinkedTaskIds).
export function boardTaskIds(board: BoardDoc): Set<string> {
  const ids = new Set<string>()
  for (const branch of board.branches ?? []) {
    for (const id of branch.taskIds ?? []) ids.add(id)
    for (const id of branch.directTaskIds ?? []) ids.add(id)
    for (const milestone of branch.milestones ?? []) {
      for (const id of milestone.taskIds ?? []) ids.add(id)
    }
  }
  return ids
}

// Ключ фильтра по тегу (веб: getTagFilterKey).
export function tagFilterKey(tag: Pick<Tag, 'branchId' | 'name'>): string {
  return `${tag.branchId ?? ''}:${tag.name.trim().toLowerCase()}`
}
