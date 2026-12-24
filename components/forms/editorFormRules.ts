import { dateFromKey, isDateKey } from '../../lib/calendar'

export function compactEditorDate(value: string) {
  if (!isDateKey(value)) return 'Дата'
  const day = dateFromKey(value)
  return [String(day.getDate()).padStart(2, '0'), String(day.getMonth() + 1).padStart(2, '0'), day.getFullYear()].join('.')
}

export function formatEditorTimeInput(text: string) {
  const digits = text.replace(/\D/g, '').slice(0, 4)
  return digits.length > 2 ? digits.slice(0, 2) + ':' + digits.slice(2) : digits
}

export function isEditorTime(value: string) {
  return /^([01]\d|2[0-3]):[0-5]\d$/.test(value)
}

/** A habit is never a scheduled task. Only daily tasks have a clock time. */
export function taskScheduleFields(taskType: string, date: string, time: string) {
  return { targetDate: taskType === 'HABIT' ? '' : date.trim(), targetTime: taskType === 'TASK_DAY' ? time.trim() : '' }
}
