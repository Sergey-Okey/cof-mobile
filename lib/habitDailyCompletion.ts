import type { CompletionLogEntry, Task } from './types'
import { dateKey } from './product'

/** Explicit completion dates are authoritative. Only a legacy habit without
 * journal entries may use its old lastCompletedAt marker. In particular a
 * backdated entry's recording timestamp must never mark the current day. */
export function habitCompletedOnDate(task: Task, log: CompletionLogEntry[], day: string): boolean {
  const entries = log.filter(entry => entry.taskId === task.id && entry.type === 'HABIT')
  if (entries.length) return entries.some(entry => (entry.dateKey || dateKey(entry.at)) === day)
  return Boolean(task.lastCompletedAt && dateKey(task.lastCompletedAt) === day)
}

export function habitDailyCompletion(tasks: Task[], log: CompletionLogEntry[], day: string) {
  const active = tasks.filter(task => task.type === 'HABIT' && !task.archivedAt)
  const complete = active.filter(task => habitCompletedOnDate(task, log, day)).length
  return { total: active.length, complete, allComplete: active.length > 0 && complete === active.length }
}

/** A local, explicit mark today can be the final missing habit. No historical
 * marks, repeat taps, deletions, refreshes or filtered lists qualify. */
export function isFinalHabitMark(tasks: Task[], log: CompletionLogEntry[], taskId: string, markedDay: string, today: string): boolean {
  if (markedDay !== today) return false
  const habit = tasks.find(task => task.id === taskId && task.type === 'HABIT' && !task.archivedAt)
  if (!habit || habitCompletedOnDate(habit, log, today)) return false
  return tasks.filter(task => task.type === 'HABIT' && !task.archivedAt && task.id !== taskId)
    .every(task => habitCompletedOnDate(task, log, today))
}

/** lastCompletedAt is the actual day completed, not when a past entry was
 * entered. Retain the latest timestamp when marking an earlier day. */
export function latestHabitCompletion(previous: number | undefined, markedDay: string, now: number): number {
  const completion = markedDay === dateKey(now) ? now : new Date(markedDay + 'T12:00:00').getTime()
  return Math.max(previous ?? 0, Number.isFinite(completion) ? completion : 0)
}
