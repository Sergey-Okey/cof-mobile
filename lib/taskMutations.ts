// Мутации задач как чистые редьюсеры workspace: используются экраном списка
// и календарём, чтобы одна операция меняла данные одинаково в обоих местах.
import { habitDayCounts, isArchivedTask, newId, pointsFor } from './product'
import type { Branch, Tag, Task, Workspace } from './types'

/** Привязка задачи к первой ветке активной доски (веб: linkTaskToActiveBoard). */
export function linkTaskToActiveBoard(draft: Workspace, taskId: string): Workspace {
  const slice = draft.branches
  const boardsSlice = slice?.boards ?? []
  const board = boardsSlice.find((item) => item.id === slice?.activeBoardId) ?? boardsSlice[0]
  if (!slice || !board) return draft
  // Привычки глобальные — не привязываем (как в вебе).
  const created = (draft.tasks?.tasks ?? []).find((item) => item.id === taskId)
  if (created?.type === 'HABIT') return draft
  const branch = board.branches?.[0]
  if (!branch) return created ? createBranchForTask(draft, taskId, created.title, created.description ?? '') : draft
  const nextBranch: Branch = {
    ...branch,
    taskIds: [...(branch.taskIds ?? []), taskId],
    directTaskIds: [...(branch.directTaskIds ?? []), taskId],
  }
  const nextBoards = boardsSlice.map((item) =>
    item.id === board.id
      ? {
          ...item,
          branches: (item.branches ?? []).map((entry) =>
            entry.id === branch.id ? nextBranch : entry,
          ),
        }
      : item,
  )
  return {
    ...draft,
    branches: {
      ...slice,
      boards: nextBoards,
      branches: (slice.branches ?? []).map((entry) =>
        entry.id === branch.id ? nextBranch : entry,
      ),
    },
  }
}

/** Создание ветки по задаче (веб: branchesStore.addBranch). */
export function createBranchForTask(
  draft: Workspace,
  taskId: string,
  title: string,
  description: string,
): Workspace {
  const slice = draft.branches
  const boardsSlice = slice?.boards ?? []
  const board = boardsSlice.find((item) => item.id === slice?.activeBoardId) ?? boardsSlice[0]
  if (!slice || !board) return draft
  const branch = {
    id: newId('branch'),
    displayName: title,
    icon: 'help-circle',
    description,
    taskIds: [taskId],
    directTaskIds: [taskId],
    milestones: [],
    order: (board.branches ?? []).length,
    position: { x: 100, y: 100 + (board.branches ?? []).length * 220 },
  }
  const nextBoards = boardsSlice.map((item) =>
    item.id === board.id ? { ...item, branches: [...(item.branches ?? []), branch] } : item,
  )
  return {
    ...draft,
    branches: {
      ...slice,
      boards: nextBoards,
      branches: [...(slice.branches ?? []), branch],
    },
  }
}

/**
 * Отметка привычки на конкретную дату (веб: toggleTask → completeTask).
 * Как и веб, повторная отметка той же даты — no-op: возвращаем null.
 */
export function completeHabitOnDate(
  draft: Workspace,
  task: Task,
  dayKey: string,
  now = Date.now(),
): Workspace | null {
  if (isArchivedTask(task)) return null
  const slice = draft.tasks ?? {}
  const completionLog = slice.completionLog ?? []
  if (habitDayCounts(completionLog, task.id).has(dayKey)) return null

  const gain = pointsFor('HABIT') * Math.max(1, (task.tagIds ?? []).length)
  const tasks = (slice.tasks ?? []).map((item) =>
    item.id === task.id && (!item.lastCompletedAt || now >= item.lastCompletedAt)
      ? { ...item, lastCompletedAt: now, updatedAt: now }
      : item,
  )
  const log = [
    ...completionLog,
    {
      id: newId('log'),
      at: now,
      dateKey: dayKey,
      taskId: task.id,
      type: task.type,
      title: task.title,
    },
  ]
  const history = [...(slice.completedTasksHistory ?? [])]
  const rowIndex = history.findIndex((row) => row.date === dayKey)
  if (rowIndex >= 0) history[rowIndex] = { ...history[rowIndex], count: history[rowIndex].count + 1 }
  else history.push({ date: dayKey, count: 1 })

  const userSlice = { ...(draft.user ?? {}) }
  userSlice.leaguePoints = (userSlice.leaguePoints ?? 0) + gain

  return {
    ...draft,
    user: userSlice,
    tasks: { ...slice, tasks, completionLog: log, completedTasksHistory: history },
  }
}

/** Перенос всех просроченных задач на выбранную дату (веб: moveOverdueTo). */
export function moveOverdueTo(draft: Workspace, todayKey: string, dateKey: string): Workspace {
  const slice = draft.tasks ?? {}
  const now = Date.now()
  const overdue = (slice.tasks ?? []).filter(
    (task) =>
      task.type !== 'HABIT' &&
      task.type !== 'PURCHASE' &&
      !task.done &&
      !isArchivedTask(task) &&
      task.targetDate &&
      task.targetDate < todayKey,
  )
  if (!overdue.length) return draft
  const ids = new Set(overdue.map((task) => task.id))
  return {
    ...draft,
    tasks: {
      ...slice,
      tasks: (slice.tasks ?? []).map((task) =>
        ids.has(task.id) ? { ...task, targetDate: dateKey, updatedAt: now } : task,
      ),
    },
  }
}

/** Создание тега из формы задачи (веб: tagsStore.addTag через TaskForm). */
export function createTagInWorkspace(draft: Workspace, name: string, color: string): Tag {
  const tags = draft.tags?.tags ?? []
  const tag: Tag = { id: newId('tag'), name, color, branchId: '', order: tags.length }
  return tag
}

export function withTag(draft: Workspace, tag: Tag): Workspace {
  return {
    ...draft,
    tags: { ...(draft.tags ?? {}), tags: [...(draft.tags?.tags ?? []), tag] },
  }
}
