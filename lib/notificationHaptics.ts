import type { NotificationEntry } from './notifications'

export type NotificationHapticCue = 'plan' | 'timi' | 'reminder' | 'friend-request' | 'friend-accepted' | 'board-invite' | 'board-member' | 'generic'
/** Category, rather than text, determines the tactile signature. */
export function notificationHapticCue(item: Pick<NotificationEntry, 'kind' | 'actionKind'>): NotificationHapticCue {
  switch (item.kind) {
    case 'daily-plan': return 'plan'
    case 'timi-guide-check-in': return 'timi'
    case 'personal-reminder': case 'calendar': return 'reminder'
    case 'friend_request': return 'friend-request'
    case 'friend_accepted': return 'friend-accepted'
    case 'board_invite': return 'board-invite'
    case 'board_member_joined': return 'board-member'
    default: return item.actionKind === 'accept-friend' ? 'friend-request' : item.actionKind === 'open-board' ? 'board-invite' : 'generic'
  }
}

export const NOTIFICATION_HAPTIC_MAX_AGE_MS = 1000
export function notificationHapticFresh(at: number, now: number): boolean {
  return Number.isFinite(at) && now >= at && now - at <= NOTIFICATION_HAPTIC_MAX_AGE_MS
}
