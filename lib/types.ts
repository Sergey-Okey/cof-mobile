// Контракт синка с веб-проектом carbon-core (POST/GET /api/sync).
// Типы перенесены 1:1 из carbon-core/types/*.ts, чтобы RN и веб
// обменивались одним и тем же состоянием без порчи данных.

export type BranchId = 'FIN' | 'BODY' | 'MIND' | 'LDR' | (string & {})

export type TaskType =
  | 'HABIT'
  | 'TASK_DAY'
  | 'TASK_WEEK'
  | 'TASK_MONTH'
  | 'TASK_YEAR'
  | 'PURCHASE'

export interface TaskTag {
  id: string
  name: string
  branchId?: BranchId | ''
  color?: string
  order: number
}

export interface Task {
  id: string
  title: string
  description?: string
  type: TaskType
  tagIds: string[]
  tags?: TaskTag[]
  done: boolean
  completedAt?: number
  targetDate?: string
  targetTime?: string
  scheduleTimezone?: string
  lastCompletedAt?: number
  purchaseRewardId?: string
  xpReward?: number
  createdAt: number
  updatedAt?: number
  archivedAt?: number
  sharedBoardIds?: string[]
}

export interface Milestone {
  id: string
  name: string
  description?: string
  icon?: string
  markerColor?: string
  backgroundColor?: string
  status: 'pending' | 'active' | 'completed'
  taskIds: string[]
  sourceTaskIds?: string[]
  position: { x: number; y: number }
  achieved?: boolean
  isManualPosition?: boolean
}

export interface Branch {
  id: BranchId
  displayName: string
  icon: string
  description?: string
  markerColor?: string
  backgroundColor?: string
  taskIds: string[]
  directTaskIds?: string[]
  milestones: Milestone[]
  order: number
  position?: { x: number; y: number }
  detached?: boolean
  isManualPosition?: boolean
}

export interface BoardDoc {
  id: string
  name: string
  icon: string
  markerColor?: string
  branches: Branch[]
  edges: unknown[]
  tasks?: Task[]
  updatedAt?: string
  revision?: number
  shared?: boolean
  inviteCode?: string
  role?: 'owner' | 'member' | 'editor' | 'viewer' | 'copy'
}

export type TagScope = 'habit' | 'task'

export interface Tag {
  id: string
  name: string
  branchId?: BranchId | ''
  color?: string
  scope?: TagScope
  order: number
}

export interface Reward {
  id: string
  title: string
  description?: string
  purchased: boolean
  purchasedAt?: number
  completed: boolean
  completedAt?: number
  effect?: {
    leaguePoints?: number
  }
}

// Слайс user синка: $state веб-стора user (leaguePoints + completedTasksCount + profile).
export interface UserSlice {
  leaguePoints?: number
  completedTasksCount?: number
  profile?: { name?: string; bio?: string; email?: string; avatar?: string }
}

// Запись журнала завершений. dateKey веб пишет только для HABIT.
export type CompletionLogEntry = {
  id: string
  at: number
  dateKey?: string
  taskId: string
  type: TaskType
  title: string
}

// Слайс focus синка: журнал фокус-сессий.
export interface FocusSlice {
  sessions: { id: string; at: number; minutes: number }[]
  totalMinutes: number
}

// Форма GET/POST /api/sync. Каждый слайс — полное состояние соответствующего
// Pinia-стора веба. POST заменяет состояние на сервере целиком.
export type CalendarEvent = {
  id: string
  title: string
  dateKey: string
  time?: string
  createdAt: number
  updatedAt: number
}

export type Workspace = {
  calendarEvents?: { events?: CalendarEvent[]; [key: string]: unknown }
  tasks?: {
    tasks?: Task[]
    deletedTasks?: Task[]
    completionLog?: CompletionLogEntry[]
    completedTasksHistory?: { date: string; count: number }[]
  }
  branches?: {
    boards?: BoardDoc[]
    branches?: Branch[]
    edges?: unknown[]
    activeBoardId?: string
    lastTouchedBranchId?: string
  }
  rewards?: { rewards?: Reward[] }
  settings?: Record<string, unknown>
  tags?: { tags?: Tag[] }
  ui?: Record<string, unknown>
  user?: UserSlice
  focus?: FocusSlice
}
