import type { NotificationEntry } from './notifications'

export const NOTIFICATION_PREVIEW_SCOPE = 'cof-notification-preview-v1'
export const NOTIFICATION_PREVIEW_INTERVAL_MS = 7500
export const NOTIFICATION_PREVIEW_START_MS = 1000
export const NOTIFICATION_PREVIEW_DEVICE_DELAY_MS = 52000

// Real server kinds only; examples are explicitly fictitious and cannot resolve to a real entity.
const samples = [
  { kind: 'daily-plan', title: 'План на сегодня', body: 'Выбери главную задачу дня и сделай первый шаг.' },
  { kind: 'timi-guide-check-in', title: 'Тими · Поддержка', body: 'Как продвигается твоя цель? Давай выберем один небольшой шаг.' },
  { kind: 'personal-reminder', title: 'Напоминание', body: 'Проверь план, задачи и привычки на сегодня.' },
  { kind: 'friend_request', title: 'Запрос дружбы', body: 'Тестовый пользователь хочет добавить тебя в друзья.', actionKind: 'accept-friend' },
  { kind: 'friend_accepted', title: 'Заявка принята', body: 'Ты и тестовый пользователь теперь друзья.' },
  { kind: 'board_invite', title: 'Приглашение на доску', body: 'Тестовый пользователь приглашает тебя на доску «Пример».', actionKind: 'open-board' },
  { kind: 'board_member_joined', title: 'Новый участник доски', body: 'Тестовый пользователь присоединился к доске «Пример».', actionKind: 'open-board' },
] as const

export function createNotificationPreviewCases(now: number): NotificationEntry[] {
  return samples.map((sample, index) => {
    const actionKind = 'actionKind' in sample ? sample.actionKind : null
    return { id: 'preview-' + now + '-' + index, kind: sample.kind, title: sample.title,
      body: '[Тест] ' + sample.body, actionKind, actionId: actionKind ? 'preview-only-' + index : null,
      priority: 'normal', createdAt: new Date(now + NOTIFICATION_PREVIEW_START_MS + index * NOTIFICATION_PREVIEW_INTERVAL_MS).toISOString(), readAt: null }
  })
}

export function previewHistory(now: number): NotificationEntry[] {
  const sample = createNotificationPreviewCases(now)[2]
  return [1, 4].map(days => ({ ...sample, id: 'preview-history-' + days, title: 'Напоминание', body: '[Тест] Прочитанное уведомление',
    createdAt: new Date(now - days * 86400000).toISOString(), readAt: new Date(now - days * 86400000).toISOString() }))
}
export function isPreviewNotification(item: Pick<NotificationEntry, 'id'>) { return item.id.startsWith('preview-') }
