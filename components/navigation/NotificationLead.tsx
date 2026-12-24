import { StyleSheet, Text, View } from 'react-native'
import { TimiAvatar } from '@/components/timi/TimiAvatar'
import { radius, space, type, weight } from '@/constants/theme'
import { useTheme } from '@/lib/theme'
import { NotificationIcon, type NotificationIconName } from './NotificationIcons'
import type { NotificationEntry } from '@/lib/notifications'

export function NotificationGlyph({ item, size = 48 }: { item: NotificationEntry; size?: number }) {
  const { palette } = useTheme()
  const icon: NotificationIconName = item.kind === 'friend_request' || item.actionKind === 'accept-friend' ? 'friend-plus'
    : item.kind === 'friend_accepted' ? 'friend-check' : item.kind === 'board_member_joined' ? 'people'
    : item.kind === 'board_invite' || item.actionKind === 'open-board' ? 'board'
    : item.kind === 'daily-plan' || item.kind === 'personal-reminder' || item.kind === 'calendar' ? 'calendar' : 'bell'
  const timi = item.kind === 'timi-guide-check-in' || item.title.startsWith('Тими · ')
  return <View pointerEvents="none" style={[styles.glyph, { width: size, height: size }]}>
    {timi ? <TimiAvatar size={Math.round(size * .78)} /> : <NotificationIcon name={icon} size={Math.round(size * .67)} color={palette.text} />}
  </View>
}

/** Icon on the left, concise headline and the important text on the right. */
export function NotificationLead({ item, toast = false, count = 1 }: { item: NotificationEntry; toast?: boolean; count?: number }) {
  const { palette } = useTheme()
  return <View pointerEvents="none" style={[styles.row, toast && styles.toastRow]}>
    <View style={styles.iconAnchor}>
      <NotificationGlyph item={item} size={toast ? 56 : 48} />
      {!item.readAt && !toast && <View style={[styles.dot, { backgroundColor: palette.accent }]} />}
    </View>
    <View style={styles.copy}>
      <View style={styles.head}>
        <Text style={[styles.title, toast && styles.toastTitle, { color: palette.text }]} numberOfLines={2} accessibilityLiveRegion={toast ? 'polite' : undefined}>{item.title || 'Уведомление'}</Text>
      </View>
      <Text style={[styles.body, toast && styles.toastBody, { color: palette.textSecondary }]} numberOfLines={toast ? 3 : 2}>{item.body || 'Новое уведомление'}</Text>
      {count > 1 && <Text style={[styles.more, { color: palette.textSecondary }]}>Ещё {count - 1}</Text>}
    </View>
  </View>
}
const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: space[3], minHeight: 64, flex: 1, minWidth: 0 },
  toastRow: { minHeight: 104 },
  glyph: { flexShrink: 0, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center' },
  copy: { flex: 1, minWidth: 0, gap: space[1] },
  head: { flexDirection: 'row', alignItems: 'center', gap: space[1] },
  iconAnchor: { flexShrink: 0, position: 'relative' },
  dot: { position: 'absolute', right: 0, top: 0, width: 8, height: 8, borderRadius: radius.pill },
  title: { flex: 1, minWidth: 0, fontSize: type.sm, fontWeight: weight.semibold, lineHeight: 20 },
  body: { fontSize: type.xs, lineHeight: 18 },
  toastTitle: { fontSize: type.lg, lineHeight: 24 }, toastBody: { fontSize: type.sm, lineHeight: 21 },
  more: { fontSize: type.xs },
})
