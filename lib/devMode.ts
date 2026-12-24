import { dateKey } from './product'
import type { TimiMessage } from './timi'
import { matchTimiTool } from './timiLiveWidgets'
import type { Branch, Task, Workspace } from './types'

// Explicitly local to Expo/React Native development; never expose a bypass in release builds.
export const LOCAL_DEV_ENABLED = __DEV__

export function createDevWorkspace(now = new Date()): Workspace {
  const today = dateKey(now)
  const tomorrow = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1)
  const at = now.getTime()
  const tasks: Task[] = [
    { id: 'dev-ideas', title: 'Выбрать тему проекта', type: 'TASK_DAY', tagIds: ['dev-tag'], done: true, completedAt: at, targetDate: today, createdAt: at, updatedAt: at },
    { id: 'dev-outline', title: 'Набросать первый план', type: 'TASK_DAY', tagIds: ['dev-tag'], done: false, targetDate: today, targetTime: '15:00', createdAt: at, updatedAt: at },
    { id: 'dev-feedback', title: 'Показать черновик другу', type: 'TASK_WEEK', tagIds: ['dev-tag'], done: false, targetDate: dateKey(tomorrow), createdAt: at, updatedAt: at },
    { id: 'dev-read', title: 'Читать 10 минут в день', type: 'HABIT', tagIds: [], done: false, createdAt: at, updatedAt: at },
  ]
  const branches: Branch[] = [
    {
      id: 'dev-project', displayName: 'Первый проект', icon: 'target', markerColor: '#f97316',
      taskIds: ['dev-ideas', 'dev-outline', 'dev-feedback'], order: 0,
      milestones: [
        { id: 'dev-start', name: 'Подготовка', taskIds: ['dev-ideas', 'dev-outline'], status: 'active', position: { x: 0, y: 0 } },
        { id: 'dev-review', name: 'Обратная связь', taskIds: ['dev-feedback'], status: 'pending', position: { x: 280, y: 0 } },
      ],
    },
    { id: 'dev-routine', displayName: 'Привычки', icon: 'sprout', markerColor: '#22c55e', taskIds: ['dev-read'], directTaskIds: ['dev-read'], milestones: [], order: 1 },
  ]
  return {
    user: { completedTasksCount: 1, leaguePoints: 10, profile: { name: 'Разработчик' } },
    tasks: {
      tasks, completedTasksHistory: [{ date: today, count: 1 }],
      completionLog: [{ id: 'dev-log', at, taskId: 'dev-ideas', title: tasks[0].title, type: 'TASK_DAY' }],
    },
    tags: { tags: [{ id: 'dev-tag', name: 'Проект', scope: 'task', color: '#f97316', order: 0 }] },
    branches: { activeBoardId: 'dev-board', branches, edges: [],
      boards: [{ id: 'dev-board', name: 'Мой первый проект', icon: 'target', branches, edges: [] }] },
  }
}

export const DEV_TIMI_PREFIX = 'Dev · локальная проверка (без ИИ).'

export function devTimiResponse(text: string, data: Workspace | null): Omit<TimiMessage, 'id' | 'role'> {
  const clean = text.trim()
  const tool = matchTimiTool(clean)
  if (tool && tool !== 'files') {
    return { text: DEV_TIMI_PREFIX + ' Открываю реальные данные локальной рабочей области.', liveWidget: tool }
  }
  if (/(?:^|\n)Файл «/u.test(clean)) {
    return { text: DEV_TIMI_PREFIX + ' Текст файла получен локально. Анализ моделью недоступен; отправки на сервер не было.' }
  }
  const tasks = data?.tasks?.tasks ?? []
  if (/привыч|ритуал|регуляр/iu.test(clean)) {
    return { text: DEV_TIMI_PREFIX + ' Здесь можно проверить список привычек и их отметки.', liveWidget: 'habits' }
  }
  if (/план|проект|этап|цел[ьи]|сегодня|перв|приоритет|сроч/iu.test(clean)) {
    const active = tasks.filter(task => task.type.startsWith('TASK_') && !task.done && !task.archivedAt)
    return {
      text: DEV_TIMI_PREFIX + (active.length ? ' Открытые локальные задачи: ' + active.length + '. Ниже первые из них.' : ' Открытых задач пока нет.'),
      widget: active.length ? { kind: 'list', title: 'Открытые задачи', items: active.slice(0, 3).map(task => ({ icon: 'check', label: task.title, value: task.targetTime || undefined })) } : null,
      question: 'Что открыть?',
      options: [{ label: 'Задачи' }, { label: 'Календарь' }, { label: 'Статистика' }],
    }
  }
  return { text: DEV_TIMI_PREFIX + ' Здесь проверяется интерфейс, а не модель. Можно открыть задачи, привычки, календарь, статистику или доски.', question: 'Что посмотреть?', options: [{ label: 'Задачи' }, { label: 'Привычки' }, { label: 'Календарь' }] }
}