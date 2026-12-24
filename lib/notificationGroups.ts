import type { NotificationEntry } from './notifications'

export type NoticeGroup = { key: 'action' | 'today' | 'yesterday' | 'older'; label: string; items: NotificationEntry[] }
export function groupNotifications(items: NotificationEntry[], now = new Date()): NoticeGroup[] {
  const localDay = (date: Date) => new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime()
  const today = localDay(now)
  const yesterday = localDay(new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1))
  const groups: NoticeGroup[] = [
    { key: 'action', label: 'Требуют ответа', items: [] },
    { key: 'today', label: 'Сегодня', items: [] },
    { key: 'yesterday', label: 'Вчера', items: [] },
    { key: 'older', label: 'Ранее', items: [] },
  ]
  for (const item of [...items].sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt))) {
    const day = localDay(new Date(item.createdAt))
    const action = item.actionId && (item.actionKind === 'accept-friend' || item.actionKind === 'open-board')
    groups.find(group => group.key === (action ? 'action' : day === today ? 'today' : day === yesterday ? 'yesterday' : 'older'))!.items.push(item)
  }
  return groups.filter(group => group.items.length)
}