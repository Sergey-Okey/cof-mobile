import {
  createContext,
  ReactNode,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react'

import { apiRead, apiRequest } from './api'
import { createDevWorkspace } from './devMode'
import { completionFeedback, selectionFeedback } from './uiFeedback'
import { dateKey, newId, pointsFor, type TaskType } from './product'
import { useSession } from './session'
import type {
  BoardDoc,
  Branch,
  CompletionLogEntry,
  FocusSlice,
  Milestone,
  Reward,
  Task,
  UserSlice,
  Workspace,
} from './types'

// Псевдонимы для обратной совместимости: Board — документ доски синка.
export type Board = BoardDoc

export type {
  Branch,
  CompletionLogEntry,
  FocusSlice,
  Milestone,
  Reward,
  Task,
  UserSlice,
  Workspace,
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
  if (row) {
    row.count = Math.max(0, row.count + delta)
    if (row.count === 0) return next.filter((item) => item.date !== key)
  } else if (delta > 0) next.push({ date: key, count: delta })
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
  const nextBoards: BoardDoc[] = boards.map((item) =>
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

export function canAddTask(tasks: Task[], type: TaskType | string): boolean {
  if (!type.startsWith('TASK_')) return true
  return openTasks(tasks).filter((task) => task.type === type).length < 3
}

// Индекс последней записи, подходящей под фильтр (как в вебе — reverse().findIndex).
function lastLogIndex(log: CompletionLogEntry[], match: (entry: CompletionLogEntry) => boolean): number {
  for (let index = log.length - 1; index >= 0; index -= 1) {
    if (match(log[index])) return index
  }
  return -1
}

export function useWorkspace(): WorkspaceValue {
  const value = useContext(WorkspaceContext)
  if (!value) throw new Error('WorkspaceProvider is missing')
  return value
}

export function WorkspaceProvider({ children }: { children: ReactNode }) {
  const { user, devMode } = useSession()
  const userId = user?.id ?? null
  const [accountData, setData] = useState<Workspace | null>(null)
  const [devData, setDevData] = useState<Workspace | null>(null)
  const data = devMode ? devData : accountData
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const pending = useRef<AbortController | null>(null)
  const owner = useRef(userId)

  const refresh = useCallback(async () => {
    if (devMode || !userId || owner.current !== userId || pending.current) return
    const request = new AbortController()
    pending.current = request
    setLoading(true)
    setError(null)
    try {
      const snapshot = await apiRead<Workspace>('/api/sync', request)
      if (!snapshot || typeof snapshot !== 'object' || Array.isArray(snapshot)) {
        throw new Error('Некорректный ответ сервера')
      }
      if (pending.current === request) setData(snapshot)
    } catch {
      if (pending.current === request) {
        setError(request.signal.aborted ? 'Сервер не ответил вовремя' : 'Не удалось загрузить данные')
      }
    } finally {
      if (pending.current === request) {
        pending.current = null
        setLoading(false)
      }
    }
  }, [devMode, userId])

  useEffect(() => {
    owner.current = userId
    const initial = setTimeout(() => {
      setDevData(devMode ? createDevWorkspace() : null)
      setData(null)
      setError(null)
      if (userId && !devMode) void refresh()
      else setLoading(false)
    }, 0)
    return () => {
      clearTimeout(initial)
      owner.current = null
      pending.current?.abort()
      pending.current = null
    }
  }, [devMode, userId, refresh])

  const applyPatch = useCallback(
    async (recipe: (current: Workspace) => Workspace) => {
      if (devMode) {
        setDevData((current) => current ? recipe(current) : current)
        return
      }
      if (!userId || !data || owner.current !== userId) return
      const previous = data
      const next = recipe(data)
      setData(next)
      setError(null)
      try {
        // Сервер заменяет состояние целиком. Шлём слайсы, которые RN
        // редактирует (tags — тоже: тег создаётся в нативном форме),
        // а ui/settings веба возвращаем пасс-тру из загруженного снимка,
        // иначе они затрутся пустыми значениями.
        const result = await apiRequest<{ persisted: boolean }>('/api/sync', {
          method: 'POST',
          body: JSON.stringify({
            userId,
            user: next.user,
            tasks: next.tasks,
            calendarEvents: next.calendarEvents,
            branches: next.branches,
            rewards: next.rewards,
            tags: next.tags,
            ...(previous.ui ? { ui: previous.ui } : {}),
            ...(previous.settings ? { settings: previous.settings } : {}),
          }),
        })
        if (!result?.persisted) throw new Error('Сервер не подтвердил сохранение. Обновите данные.')
      } catch (cause) {
        if (owner.current !== userId) return
        setData(previous)
        setError(cause instanceof Error ? cause.message : 'Не удалось сохранить')
        throw cause
      }
    },
    [data, devMode, userId],
  )

  const toggleTask = useCallback(
    async (task: Task) => {
      const feedback: { result: 'none' | 'undo' | 'complete' } = { result: 'none' }
      const now = Date.now()
      const today = dateKey(now)
      await applyPatch((current) => {
        const slice = current.tasks ?? {}
        const tasks = [...(slice.tasks ?? [])]
        const index = tasks.findIndex((item) => item.id === task.id)
        if (index < 0) return current
        const item = tasks[index]
        feedback.result = (item.type === 'HABIT' ? habitDoneToday(item, now) : item.done) ? 'undo' : 'complete'
        let log = [...(slice.completionLog ?? [])]
        let history = slice.completedTasksHistory
        const userSlice = { ...(current.user ?? {}) }
        const gain = pointsFor(item.type) * Math.max(1, item.tagIds.length)

        if (item.type === 'HABIT') {
          // Как в вебе (completeTask): привычка не блокируется на день,
          // отменяем только последнюю отметку этого дня.
          const done = habitDoneToday(item, now)
          if (!done) {
            tasks[index] = {
              ...item,
              lastCompletedAt: now,
              updatedAt: now,
            }
            log.push({
              id: newId('log'),
              at: now,
              dateKey: today,
              taskId: item.id,
              type: item.type,
              title: item.title,
            })
            history = bumpHistory(history, today, 1)
            userSlice.leaguePoints = (userSlice.leaguePoints ?? 0) + gain
          } else {
            // Откат последней отметки этого дня (веб ищет с конца).
            const logIndex = lastLogIndex(
              log,
              (entry) => entry.taskId === item.id && dateKey(entry.at) === today,
            )
            if (logIndex >= 0) {
              const removed = log.splice(logIndex, 1)[0]
              const removedDay = removed.dateKey || dateKey(removed.at)
              history = bumpHistory(history, removedDay, -1)
            } else {
              history = bumpHistory(history, today, -1)
            }
            // Как в вебе (moveHabitCompletion): lastCompletedAt = последняя запись в логе.
            const latest = log
              .filter((entry) => entry.taskId === item.id && entry.type === 'HABIT')
              .reduce((max, entry) => Math.max(max, entry.at), 0)
            tasks[index] = {
              ...item,
              lastCompletedAt: latest || undefined,
              updatedAt: now,
            }
            userSlice.leaguePoints = Math.max(0, (userSlice.leaguePoints ?? 0) - gain)
          }
        } else if (item.done) {
          // Reopen: как в вебе — откат по completedAt.
          tasks[index] = { ...item, done: false, completedAt: undefined, updatedAt: now }
          if (item.completedAt) {
            const reopenDay = dateKey(item.completedAt)
            const logIndex = lastLogIndex(
              log,
              (entry) => entry.taskId === item.id && entry.at === item.completedAt,
            )
            if (logIndex >= 0) log.splice(logIndex, 1)
            history = bumpHistory(history, reopenDay, -1)
          }
          userSlice.leaguePoints = Math.max(0, (userSlice.leaguePoints ?? 0) - gain)
          userSlice.completedTasksCount = Math.max(0, (userSlice.completedTasksCount ?? 0) - 1)
        } else {
          tasks[index] = { ...item, done: true, completedAt: now, updatedAt: now }
          // Веб не записывает PURCHASE в журнал и не считает его в completedTasksCount.
          if (item.type !== 'PURCHASE') {
            log.push({
              id: newId('log'),
              at: now,
              taskId: item.id,
              type: item.type,
              title: item.title,
            })
            history = bumpHistory(history, today, 1)
            userSlice.completedTasksCount = (userSlice.completedTasksCount ?? 0) + 1
          }
          userSlice.leaguePoints = (userSlice.leaguePoints ?? 0) + gain
        }

        return {
          ...current,
          user: userSlice,
          tasks: {
            ...slice,
            tasks,
            completionLog: log
              .filter((entry) => entry.at >= now - 90 * 24 * 60 * 60 * 1000)
              .slice(-3000),
            completedTasksHistory: history,
          },
        }
      })
      if (feedback.result === 'complete') completionFeedback()
      else if (feedback.result === 'undo') selectionFeedback()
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
        targetDate: input.type === 'TASK_DAY' ? dateKey(Date.now()) : undefined,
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
