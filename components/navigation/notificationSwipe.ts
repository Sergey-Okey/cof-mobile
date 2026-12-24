export const NOTIFICATION_DELETE_WIDTH = 72
export function shouldStartNotificationSwipe(dx: number, dy: number, open: boolean) {
  return Math.abs(dx) >= 12 && Math.abs(dx) > Math.abs(dy) * 1.6 && (dx < 0 || open)
}
export function notificationSwipeDecision(dx: number, width: number, open: boolean): 'close' | 'reveal' | 'delete' {
  if (dx <= -Math.max(124, width * .56)) return 'delete'
  if (open && dx > 24) return 'close'
  return open || dx < -36 ? 'reveal' : 'close'
}
