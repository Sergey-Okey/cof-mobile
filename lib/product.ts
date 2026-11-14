export type TaskType =
  | 'HABIT'
  | 'TASK_DAY'
  | 'TASK_WEEK'
  | 'TASK_MONTH'
  | 'TASK_YEAR'
  | 'PURCHASE'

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

export function pointsFor(type: string): number {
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
