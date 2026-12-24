type ScheduleTask = { type: string, targetDate?: string, targetTime?: string }
export function taskCardSchedule(task: ScheduleTask, today: string, format: (value: string) => string): string {
  const time = task.type === 'TASK_DAY' ? task.targetTime || '' : ''
  if (task.targetDate && task.targetDate !== today) return [format(task.targetDate), time].filter(Boolean).join(' · ')
  return time || (task.targetDate ? 'Сегодня' : '')
}

const days = ['Вс', 'Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб']
export function habitWeek(today: string, completedDays: ReadonlyMap<string, number>) {
  const end = new Date(today + 'T12:00:00')
  return Array.from({ length: 7 }, (_, index) => {
    const day = new Date(end)
    day.setDate(day.getDate() - 6 + index)
    const key = String(day.getFullYear()) + '-' + String(day.getMonth() + 1).padStart(2, '0') + '-' + String(day.getDate()).padStart(2, '0')
    return { key, label: days[day.getDay()], done: (completedDays.get(key) ?? 0) > 0, today: index === 6 }
  })
}

type Action = 'edit' | 'ask' | 'archive' | 'delete'
type State = { habit: boolean, completed: boolean, archived: boolean, deleted: boolean, edit: boolean, archive: boolean, ask: boolean, remove: boolean }
export function taskCardActions(state: State): Action[] {
  const actions: Action[] = []
  if (state.edit && !state.completed && !state.deleted) actions.push('edit')
  if (state.ask && !state.deleted && !state.habit) actions.push('ask')
  if (state.archive && !state.habit && !state.completed && !state.archived && !state.deleted) actions.push('archive')
  if (state.remove && (!state.completed || state.deleted)) actions.push('delete')
  return actions
}
