import { boardTaskIds, HORIZON_TYPES } from './product'
import type { BoardDoc, Task, Workspace } from './types'

function isPersonalBoard(board: BoardDoc): boolean {
  return !board.shared && (!board.role || board.role === 'owner')
}

/** No fallback to a different board. Habits are account-wide and have a different context type. */
export function timiTaskPickerScope(data: Workspace | null) {
  const boards = data?.branches?.boards ?? []
  const board = boards.find(item => item.id === data?.branches?.activeBoardId)
  if (!board || !isPersonalBoard(board)) return { board: null, tasks: [] as Task[] }
  const boardIds = boardTaskIds(board)
  const restricted = new Set(boards.filter(item => !isPersonalBoard(item)).flatMap(item => [
    ...boardTaskIds(item), ...(item.tasks ?? []).map(task => task.id),
  ]))
  const deleted = new Set((data?.tasks?.deletedTasks ?? []).map(task => task.id))
  const seen = new Set<string>()
  const tasks: Task[] = []

  for (const task of data?.tasks?.tasks ?? []) {
    if (!task.id || !task.title.trim() || seen.has(task.id) || deleted.has(task.id) || restricted.has(task.id) || task.sharedBoardIds?.length || task.archivedAt || task.done) continue

    if (HORIZON_TYPES.includes(task.type) && boardIds.has(task.id)) tasks.push(task)
    else continue
    seen.add(task.id)
  }
  return { board, tasks }
}

export function filterTimiPickerTasks(tasks: readonly Task[], query: string): Task[] {
  const normal = (text: string) => text.trim().toLocaleLowerCase('ru').replace(/ё/g, 'е')
  const words = normal(query).split(/\s+/).filter(Boolean)
  return tasks.filter(task => { const title = normal(task.title); return words.every(word => title.includes(word)) })
}
