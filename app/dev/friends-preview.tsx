import { ScrollView, StyleSheet, Text, View } from 'react-native'

import { BoardsPanel } from '@/components/friends/BoardsPanel'
import { FriendsPanel } from '@/components/friends/FriendsPanel'
import { Screen } from '@/components/ui/Screen'
import { useTabInset } from '@/components/ui/tabInset'
import { space, type, weight } from '@/constants/theme'
import type { FriendshipItem } from '@/lib/friends'
import { type Palette, useThemedStyles } from '@/lib/themedStyles'

const friends: FriendshipItem[] = [
  { id: 'f1', status: 'accepted', direction: 'mutual', user: { id: 'u1', name: 'Анна Петрова', code: '12345678', avatar: '' }, createdAt: '', updatedAt: '' },
  { id: 'f2', status: 'accepted', direction: 'mutual', user: { id: 'u2', name: 'Иван Соколов', code: '87654321', avatar: '' }, createdAt: '', updatedAt: '' },
  { id: 'f3', status: 'accepted', direction: 'mutual', user: { id: 'u3', name: 'Мария', code: '', avatar: '' }, createdAt: '', updatedAt: '' },
]

const pending: FriendshipItem[] = [
  { id: 'p1', status: 'pending', direction: 'incoming', user: { id: 'u4', name: 'Олег Смирнов', code: '55554444', avatar: '' }, createdAt: '', updatedAt: '' },
]

export default function FriendsPreview() {
  const styles = useThemedStyles(createStyles)
  const tabInset = useTabInset()
  return (
    <Screen safeTop={false}>
      <ScrollView contentContainerStyle={[styles.page, tabInset]} showsVerticalScrollIndicator={false} showsHorizontalScrollIndicator={false}>
        <View style={styles.pageHead}>
          <Text style={styles.eyebrow}>ОБЩИЙ ДОСТУП</Text>
          <Text style={styles.title}>Общий доступ</Text>
        </View>
        <FriendsPanel friends={friends} pending={pending} onChanged={() => undefined} />
        <View style={styles.divider} />
        <BoardsPanel onChanged={() => undefined} />
      </ScrollView>
    </Screen>
  )
}

const createStyles = (palette: Palette) =>
  StyleSheet.create({
    page: { gap: space[4], paddingTop: space[3] },
    pageHead: { gap: space[1] },
    eyebrow: { color: palette.textMuted, fontSize: type.xs, fontWeight: weight.semibold, letterSpacing: 1.6 },
    title: { color: palette.text, fontSize: 34, lineHeight: 40, fontWeight: weight.bold, letterSpacing: -0.8 },
    divider: { height: 1, backgroundColor: palette.uiBorder, marginVertical: space[1] },
  })
