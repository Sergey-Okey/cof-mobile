import { dateKey, newId, pointsFor, type TaskType } from './product'
import {
  canAddTask,
  habitDoneToday,
  type Board,
  type Reward,
  type Task,
  type Workspace,
} from './workspace'

export type TimiAction = {
  kind: string
  payload?: Record<string, unknown>
}

const TASK_TYPES = new Set<TaskType>([
  'HABIT',
  'TASK_DAY',
  'TASK_WEEK',
  'TASK_MONTH',
  'TASK_YEAR',
  'PURCHASE',
])

const LOCAL_KINDS = new Set([
  'createTask',
  'createHabit',
  'completeTask',
  'updateTask',
  'deleteTask',
  'deleteTasks',
  'createReward',
  'updateBoard',
])

function text(value: unknown): string {
  return typeof value === 'string' ? value.trim() : ''
}

function asType(value: unknown, fallback: TaskType): TaskType {
  const next = text(value).toUpperCase()
  return TASK_TYPES.has(next as TaskType) ? (next as TaskType) : fallback
}

function findTask(tasks: Task[], payload: Record<string, unknown>): Task | undefined {
  const id = text(payload.id)
  if (id) return tasks.find((item) => item.id === id)
  const title = text(payload.title).toLowerCase()
  if (!title) return undefined
  return tasks.find((item) => item.title.toLowerCase() === title && !item.archivedAt)
}

function pushTask(data: Workspace, task: Task): Workspace {
  const boards = data.branches?.boards ?? []
  const board = boards.find((item) => item.id === data.branches?.activeBoardId) ?? boards[0]
  const branch = board?.branches?.[0]
  let branches = data.branches
  if (branches && board && branch) {
    const nextBranch = {
      ...branch,
      taskIds: [...(branch.taskIds ?? []), task.id],
      directTaskIds: [...(branch.directTaskIds ?? []), task.id],
    }
    branches = {
      ...branches,
      boards: boards.map((item) =>
        item.id === board.id
          ? {
              ...item,
              branches: (item.branches ?? []).map((entry) =>
                entry.id === branch.id ? nextBranch : entry,
              ),
            }
          : item,
      ),
    }
  }
  return {
    ...data,
    branches,
    tasks: { ...(data.tasks ?? {}), tasks: [...(data.tasks?.tasks ?? []), task] },
  }
}

function complete(data: Workspace, task: Task, now: number): Workspace {
  const tasks = [...(data.tasks?.tasks ?? [])]
  const index = tasks.findIndex((item) => item.id === task.id)
  if (index < 0) return data
  const item = tasks[index]
  const log = [...(data.tasks?.completionLog ?? [])]
  const user = { ...(data.user ?? {}) }
  const gain = pointsFor(item.type) * Math.max(1, item.tagIds?.length ?? 0)
  if (item.type === 'HABIT') {
    if (habitDoneToday(item, now)) return data
    tasks[index] = { ...item, lastCompletedAt: now, updatedAt: now }
  } else {
    if (item.done) return data
    tasks[index] = { ...item, done: true, completedAt: now, updatedAt: now }
    user.completedTasksCount = (user.completedTasksCount ?? 0) + 1
  }
  if (item.type !== 'PURCHASE') {
    log.push({ id: newId('log'), at: now, taskId: item.id, type: item.type, title: item.title })
  }
  user.leaguePoints = (user.leaguePoints ?? 0) + gain
  return {
    ...data,
    user,
    tasks: { ...(data.tasks ?? {}), tasks, completionLog: log.slice(-3000) },
  }
}

export function applyTimiActions(
  source: Workspace,
  actions: TimiAction[],
): { next: Workspace; notes: string[] } {
  let data = source
  const notes: string[] = []
  let deferred = 0
  const now = Date.now()

  for (const action of actions) {
    const payload = action.payload ?? {}
    if (!LOCAL_KINDS.has(action.kind)) {
      deferred += 1
      continue
    }
    const tasks = data.tasks?.tasks ?? []
    if (action.kind === 'createTask' || action.kind === 'createHabit') {
      const title = text(payload.title)
      if (!title) continue
      const type = action.kind === 'createHabit' ? 'HABIT' : asType(payload.type, 'TASK_DAY')
      const archived = payload.archived === true || !canAddTask(tasks, type)
      const task: Task = {
        id: newId('task'),
        title,
        type,
        tagIds: [],
        done: false,
        createdAt: now,
        targetDate: text(payload.dueDate) || undefined,
        archivedAt: archived ? now : undefined,
      }
      data = pushTask(data, task)
      notes.push(archived ? `В архив: «${title}»` : `Добавлено: «${title}»`)
      continue
    }
    if (action.kind === 'completeTask') {
      const task = findTask(tasks, payload)
      if (!task) continue
      data = complete(data, task, now)
      notes.push(`Отмечено: «${task.title}»`)
      continue
    }
    if (action.kind === 'updateTask') {
      const task = findTask(tasks, payload)
      const newTitle = text(payload.newTitle)
      const type = text(payload.type).toUpperCase()
      const due = text(payload.dueDate)
      if (!task) continue
      data = {
        ...data,
        tasks: {
          ...(data.tasks ?? {}),
          tasks: tasks.map((item) =>
            item.id === task.id
              ? {
                  ...item,
                  title: newTitle || item.title,
                  type: TASK_TYPES.has(type as TaskType) ? type : item.type,
                  targetDate: due || item.targetDate,
                  updatedAt: now,
                }
              : item,
          ),
        },
      }
      notes.push(`Обновлено: «${newTitle || task.title}»`)
      continue
    }
    if (action.kind === 'deleteTask') {
      const id = text(payload.id)
      const task = tasks.find((item) => item.id === id)
      if (!task) continue
      data = {
        ...data,
        tasks: {
          ...(data.tasks ?? {}),
          tasks: tasks.filter((item) => item.id !== id),
          deletedTasks: [...(data.tasks?.deletedTasks ?? []), { ...task, archivedAt: now }],
        },
      }
      notes.push(`Удалено: «${task.title}»`)
      continue
    }
    if (action.kind === 'deleteTasks') {
      const except = new Set(
        Array.isArray(payload.exceptTypes)
          ? payload.exceptTypes.filter((item): item is string => typeof item === 'string')
          : ['HABIT'],
      )
      const includeArchived = payload.includeArchived === true
      const removed = tasks.filter(
        (task) => !task.done && !except.has(task.type) && (includeArchived || !task.archivedAt),
      )
      if (!removed.length) continue
      const ids = new Set(removed.map((task) => task.id))
      data = {
        ...data,
        tasks: {
          ...(data.tasks ?? {}),
          tasks: tasks.filter((task) => !ids.has(task.id)),
          deletedTasks: [...(data.tasks?.deletedTasks ?? []), ...removed],
        },
      }
      notes.push(`Удалено задач: ${removed.length}`)
      continue
    }
    if (action.kind === 'createReward') {
      const title = text(payload.title)
      if (!title) continue
      const reward: Reward = {
        id: newId('reward'),
        title,
        description: text(payload.description) || undefined,
        purchased: false,
        completed: false,
      }
      data = {
        ...data,
        rewards: {
          ...(data.rewards ?? {}),
          rewards: [...(data.rewards?.rewards ?? []), reward],
        },
      }
      notes.push(`Награда: «${title}»`)
      continue
    }
    if (action.kind === 'updateBoard') {
      const id = text(payload.id)
      const name = text(payload.name)
      const board = (data.branches?.boards ?? []).find((item) => item.id === id)
      if (!board || !name || board.role === 'viewer' || board.role === 'copy') continue
      data = {
        ...data,
        branches: {
          ...(data.branches ?? {}),
          boards: (data.branches?.boards ?? []).map((item: Board) =>
            item.id === id ? { ...item, name } : item,
          ),
        },
      }
      notes.push(`Доска: «${name}»`)
    }
  }

  if (deferred) notes.push('Шаги со схемой доски остаются на сайте: граф этапов живёт там.')
  return { next: data, notes }
}

export function workspaceSnapshot(data: Workspace | null) {
  const tasks = data?.tasks?.tasks ?? []
  const boards = data?.branches?.boards ?? []
  const active = boards.find((board) => board.id === data?.branches?.activeBoardId) ?? boards[0]
  const now = new Date()
  const today = dateKey(now)
  const weekAgo = now.getTime() - 6 * 24 * 60 * 60 * 1000
  const log = data?.tasks?.completionLog ?? []
  return {
    activeBoard: active ? { id: active.id, name: active.name } : null,
    activeBoardBranches: (active?.branches ?? []).map((branch) => ({
      id: branch.id,
      name: branch.displayName,
    })),
    nowLocal: `${today}T${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`,
    timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
    boards: boards.slice(0, 8).map((board) => ({
      id: board.id,
      name: board.name,
      branches: (board.branches ?? []).length,
      stages: (board.branches ?? []).flatMap((branch) =>
        (branch.milestones ?? []).slice(0, 6).map((stage) => ({
          id: stage.id,
          title: stage.name,
          branch: branch.displayName,
        })),
      ),
    })),
    tasks: tasks
      .filter((task) => !task.archivedAt)
      .slice(0, 40)
      .map((task) => ({
        id: task.id,
        title: task.title,
        type: task.type,
        done: task.done,
        due: task.targetDate,
      })),
    habits: tasks
      .filter((task) => task.type === 'HABIT' && !task.archivedAt)
      .slice(0, 20)
      .map((task) => ({ id: task.id, title: task.title })),
    stats: {
      doneToday: log.filter((entry) => dateKey(entry.at) === today).length,
      doneWeek: log.filter((entry) => entry.at >= weekAgo).length,
    },
  }
}
