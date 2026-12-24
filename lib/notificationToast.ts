import type { NotificationEntry } from './notifications'

export type ToastHistory = { startedAt: number; known: string[] }
export type NewNotificationToast = { item: NotificationEntry; count: number }
const LOOKBACK_MS = 5 * 60_000
const CLOCK_GRACE_MS = 2 * 60_000
const MAX_SEEN = 500

/** Opening or re-entering the foreground establishes a baseline. No stale toast flood. */
export function advanceNotificationToast(previous: ToastHistory | null, items: readonly NotificationEntry[], now: number): {
  history: ToastHistory; toast: NewNotificationToast | null
} {
  const valid = items.filter(item => item && typeof item.id === 'string' && item.id)
  const known = new Set(previous?.known ?? [])
  const history: ToastHistory = {
    startedAt: previous?.startedAt ?? now,
    known: [...new Set([...known, ...valid.map(item => item.id)])].slice(-MAX_SEEN),
  }
  if (!previous) return { history, toast: null }
  const threshold = Math.max(previous.startedAt - CLOCK_GRACE_MS, now - LOOKBACK_MS)
  const added = new Map<string, NotificationEntry>()
  for (const item of valid) {
    const created = Date.parse(item.createdAt)
    if (!known.has(item.id) && !item.readAt && Number.isFinite(created) &&
        created >= threshold && created <= now + CLOCK_GRACE_MS) added.set(item.id, item)
  }
  const fresh = [...added.values()].sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt))
  return { history, toast: fresh.length ? { item: fresh[0], count: fresh.length } : null }
}
