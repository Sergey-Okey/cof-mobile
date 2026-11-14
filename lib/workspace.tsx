import {
  createContext,
  ReactNode,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react'

import { apiRequest } from './api'
import { dateKey, newId, pointsFor, type TaskType } from './product'
import { useSession } from './session'

export type Task = {
  id: string
  title: string
  description?: string
  type: string
  done: boolean
  completedAt?: number
  targetDate?: string
  targetTime?: string
  lastCompletedAt?: number
  tagIds?: string[]
  createdAt: number
  updatedAt?: number
  archivedAt?: number
  purchaseRewardId?: string
}

export type CompletionEntry = {
  id?: string
  at: number
  taskId: string
  type: string
  title: string
}

export type Milestone = {
  id: string
  name: string
  status?: string
  taskIds?: string[]
}

export type Branch = {
  id: string
  displayName: string
  icon?: string
  taskIds?: string[]
  directTaskIds?: string[]
  milestones?: Milestone[]
}

export type Board = {
  id: string
  name: string
  icon?: string
  branches?: Branch[]
  shared?: boolean
  markerColor?: string
  role?: string
}

export type Reward = {
  id: string
  title: string
  description?: string
  purchased: boolean
  purchasedAt?: number
  completed: boolean
  completedAt?: number
  effect?: { leaguePoints?: number }
}

export type UserSlice = {
  leaguePoints?: number
  completedTasksCount?: number
  profile?: { name?: string; bio?: string; email?: string; avatar?: string }
}

export type Workspace = {
  tasks?: {
    tasks?: Task[]
    deletedTasks?: Task[]
    completionLog?: CompletionEntry[]
    completedTasksHistory?: { date: string; count: number }[]
  }
  branches?: {
    boards?: Board[]
    branches?: Branch[]
    activeBoardId?: string
  }
  rewards?: { rewards?: Reward[] }
  settings?: Record<string, unknown>
  tags?: Record<string, unknown>
  ui?: Record<string, unknown>
  user?: UserSlice
}

type WorkspaceValue = {
  data: Workspace | null
  loading: boolean
  error: string | null
  refresh: () => Promise<void>
  toggleTask: (task: Task) => Promise<void>
  addTask: (input: { title: string; type: TaskType; targetTime?: string }) => Promise<string | null>
  archiveTask: (task: Task) => Promise<void>
  purchaseReward: (reward: Reward) => Promise<void>
  applyPatch: (recipe: (current: Workspace) => Workspace) => Promise<void>
}

const WorkspaceContext = createContext<WorkspaceValue | null>(null)

function bumpHistory(
  history: { date: string; count: number }[] | undefined,
  key: string,
  delta: number,
) {
  const next = [...(history ?? [])]
  const row = next.find((item) => item.date === key)
  if (row) row.count = Math.max(0, row.count + delta)
  else if (delta > 0) next.push({ date: key, count: delta })
  return next.filter((item) => item.count > 0)
}

function linkToActiveBoard(data: Workspace, taskId: string): Workspace {
  const slice = data.branches
  const boards = slice?.boards ?? []
  const board = boards.find((item) => item.id === slice?.activeBoardId) ?? boards[0]
  const branch = board?.branches?.[0]
  if (!slice || !board || !branch) return data
  const nextBranch: Branch = {
    ...branch,
    taskIds: [...(branch.taskIds ?? []), taskId],
    directTaskIds: [...(branch.directTaskIds ?? []), taskId],
  }
  const nextBoards = boards.map((item) =>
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
    ...data,
    branches: {
      ...slice,
      boards: nextBoards,
      branches: (slice.branches ?? []).map((entry) =>
        entry.id === branch.id ? nextBranch : entry,
      ),
    },
  }
}

export function openTasks(tasks: Task[]): Task[] {
  return tasks.filter((task) => !task.done && !task.archivedAt)
}

export function habitDoneToday(task: Task, now = Date.now()): boolean {
  return Boolean(task.lastCompletedAt && dateKey(task.lastCompletedAt) === dateKey(now))
}

export function canAddTask(tasks: Task[], type: string): boolean {
  if (!type.startsWith('TASK_')) return true
  return openTasks(tasks).filter((task) => task.type === type).length < 3
}

export function useWorkspace(): WorkspaceValue {
  const value = useContext(WorkspaceContext)
  if (!value) throw new Error('WorkspaceProvider is missing')
  return value
}

export function WorkspaceProvider({ children }: { children: ReactNode }) {
  const { user } = useSession()
  const [data, setData] = useState<Workspace | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const refresh = useCallback(async () => {
    if (!user) return
    setLoading(true)
    setError(null)
    try {
      setData(await apiRequest<Workspace>('/api/sync'))
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Не удалось загрузить данные')
    } finally {
      setLoading(false)
    }
  }, [user])

  useEffect(() => {
    if (user) void refresh()
    else setData(null)
  }, [user, refresh])

  const applyPatch = useCallback(
    async (recipe: (current: Workspace) => Workspace) => {
      if (!user || !data) return
      const previous = data
      const next = recipe(data)
      setData(next)
      try {
        await apiRequest('/api/sync', {
          method: 'POST',
          body: JSON.stringify({ userId: user.id, ...next }),
        })
      } catch (cause) {
        setData(previous)
        setError(cause instanceof Error ? cause.message : 'Не удалось сохранить')
        throw cause
      }
    },
    [data, user],
  )

  const toggleTask = useCallback(
    async (task: Task) => {
      const now = Date.now()
      const today = dateKey(now)
      await applyPatch((current) => {
        const slice = current.tasks ?? {}
        const tasks = [...(slice.tasks ?? [])]
        const index = tasks.findIndex((item) => item.id === task.id)
        if (index < 0) return current
        const item = tasks[index]
        let log = [...(slice.completionLog ?? [])]
        let history = slice.completedTasksHistory
        const userSlice = { ...(current.user ?? {}) }
        const gain = pointsFor(item.type) * Math.max(1, item.tagIds?.length ?? 0)

        if (item.type === 'HABIT') {
          const done = habitDoneToday(item, now)
          tasks[index] = {
            ...item,
            lastCompletedAt: done ? undefined : now,
            updatedAt: now,
          }
          if (done) {
            log = log.filter((entry) => !(entry.taskId === item.id && dateKey(entry.at) === today))
            history = bumpHistory(history, today, -1)
            userSlice.leaguePoints = Math.max(0, (userSlice.leaguePoints ?? 0) - gain)
          } else {
            log.push({
              id: newId('log'),
              at: now,
              taskId: item.id,
              type: item.type,
              title: item.title,
            })
            history = bumpHistory(history, today, 1)
            userSlice.leaguePoints = (userSlice.leaguePoints ?? 0) + gain
          }
        } else if (item.done) {
          tasks[index] = { ...item, done: false, completedAt: undefined, updatedAt: now }
          log = log.filter((entry) => !(entry.taskId === item.id && entry.at === item.completedAt))
          if (item.completedAt) history = bumpHistory(history, dateKey(item.completedAt), -1)
          userSlice.leaguePoints = Math.max(0, (userSlice.leaguePoints ?? 0) - gain)
          userSlice.completedTasksCount = Math.max(0, (userSlice.completedTasksCount ?? 0) - 1)
        } else {
          tasks[index] = { ...item, done: true, completedAt: now, updatedAt: now }
          if (item.type !== 'PURCHASE') {
            log.push({
              id: newId('log'),
              at: now,
              taskId: item.id,
              type: item.type,
              title: item.title,
            })
            history = bumpHistory(history, today, 1)
          }
          userSlice.leaguePoints = (userSlice.leaguePoints ?? 0) + gain
          userSlice.completedTasksCount = (userSlice.completedTasksCount ?? 0) + 1
        }

        return {
          ...current,
          user: userSlice,
          tasks: { ...slice, tasks, completionLog: log.slice(-3000), completedTasksHistory: history },
        }
      })
    },
    [applyPatch],
  )

  const addTask = useCallback(
    async (input: { title: string; type: TaskType; targetTime?: string }) => {
      const title = input.title.trim()
      if (!title || !data) return null
      const existing = data.tasks?.tasks ?? []
      if (!canAddTask(existing, input.type)) {
        setError('На этот период уже три открытые задачи')
        return null
      }
      const id = newId('task')
      const task: Task = {
        id,
        title,
        type: input.type,
        tagIds: [],
        done: false,
        createdAt: Date.now(),
        targetTime: input.targetTime?.trim() || undefined,
      }
      await applyPatch((current) =>
        linkToActiveBoard(
          {
            ...current,
            tasks: {
              ...(current.tasks ?? {}),
              tasks: [...(current.tasks?.tasks ?? []), task],
            },
          },
          id,
        ),
      )
      return id
    },
    [applyPatch, data],
  )

  const archiveTask = useCallback(
    async (task: Task) => {
      const now = Date.now()
      await applyPatch((current) => ({
        ...current,
        tasks: {
          ...(current.tasks ?? {}),
          tasks: (current.tasks?.tasks ?? []).map((item) =>
            item.id === task.id ? { ...item, archivedAt: now, updatedAt: now } : item,
          ),
        },
      }))
    },
    [applyPatch],
  )

  const purchaseReward = useCallback(
    async (reward: Reward) => {
      const now = Date.now()
      await applyPatch((current) => {
        const rewards = (current.rewards?.rewards ?? []).map((item) =>
          item.id === reward.id
            ? {
                ...item,
                purchased: !item.purchased,
                purchasedAt: item.purchased ? undefined : now,
              }
            : item,
        )
        const userSlice = { ...(current.user ?? {}) }
        const points = reward.effect?.leaguePoints ?? 0
        if (points) {
          userSlice.leaguePoints = Math.max(
            0,
            (userSlice.leaguePoints ?? 0) + (reward.purchased ? -points : points),
          )
        }
        return { ...current, user: userSlice, rewards: { ...(current.rewards ?? {}), rewards } }
      })
    },
    [applyPatch],
  )

  const value = useMemo(
    () => ({
      data,
      loading,
      error,
      refresh,
      toggleTask,
      addTask,
      archiveTask,
      purchaseReward,
      applyPatch,
    }),
    [data, loading, error, refresh, toggleTask, addTask, archiveTask, purchaseReward, applyPatch],
  )

  return <WorkspaceContext.Provider value={value}>{children}</WorkspaceContext.Provider>
}
