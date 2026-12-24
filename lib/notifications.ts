// Native notification API, aligned with the COF server contract.
import { apiRead, apiRequest } from './api'

const reminderListeners = new Set<() => void>()

export function subscribeToReminderChanges(listener: () => void) {
  reminderListeners.add(listener)
  return () => { reminderListeners.delete(listener) }
}

export function reportReminderChange() {
  for (const listener of reminderListeners) listener()
}

export type NotificationEntry = {
  id: string
  kind: string
  title: string
  body: string
  actionKind: string | null
  actionId: string | null
  priority: string
  readAt: string | null
  createdAt: string
}

export type NotificationsResponse = {
  items: NotificationEntry[]
  unread: number
}

export async function fetchNotifications(limit = 50): Promise<NotificationsResponse> {
  return apiRead<NotificationsResponse>(`/api/notifications?limit=${limit}`, new AbortController())
}

export async function markAllNotificationsRead(): Promise<void> {
  await apiRequest('/api/notifications/read', {
    method: 'POST',
    body: JSON.stringify({ all: true }),
  })
}

export async function clearInbox(): Promise<void> {
  await apiRequest('/api/notifications', { method: 'DELETE' })
}

/** «3 мин назад» как в вебе (утилита formatRelativeRu). */
export function formatRelativeRu(value?: string): string {
  if (!value) return ''
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return ''
  const diff = Date.now() - date.getTime()
  const minutes = Math.round(diff / 60_000)
  if (minutes < 1) return 'Только что'
  if (minutes < 60) return `${minutes} мин назад`
  const hours = Math.round(minutes / 60)
  if (hours < 24) return `${hours} ч назад`
  const days = Math.round(hours / 24)
  if (days < 7) return `${days} дн назад`
  return date.toLocaleDateString('ru-RU')
}

// An explicit read action, distinct from opening the notification center.
export async function markNotificationRead(id: string): Promise<void> {
  await apiRequest('/api/notifications/read', { method: 'POST', body: JSON.stringify({ ids: [id] }) })
}
export async function removeNotification(id: string): Promise<void> {
  await apiRequest('/api/notifications?id=' + encodeURIComponent(id), { method: 'DELETE' })
}
