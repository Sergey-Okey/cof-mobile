import { Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native'
import { useRouter } from 'expo-router'

import { Card } from '@/components/ui/Card'
import { Screen } from '@/components/ui/Screen'
import { colors, radius, space, type, weight } from '@/constants/theme'
import { Board, useWorkspace } from '@/lib/workspace'

function boardTaskIds(board: Board): string[] {
  const ids = new Set<string>()
  for (const branch of board.branches ?? []) {
    for (const id of branch.taskIds ?? []) ids.add(id)
    for (const id of branch.directTaskIds ?? []) ids.add(id)
    for (const milestone of branch.milestones ?? []) {
      for (const id of milestone.taskIds ?? []) ids.add(id)
    }
  }
  return [...ids]
}

export default function BoardsScreen() {
  const router = useRouter()
  const { data, loading, error, refresh } = useWorkspace()
  const boards = data?.branches?.boards ?? []
  const doneById = new Map((data?.tasks?.tasks ?? []).map((task) => [task.id, task.done]))

  return (
    <Screen>
      <ScrollView
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={loading} onRefresh={refresh} tintColor={colors.text} />}
        contentContainerStyle={styles.scroll}
      >
        <Text style={styles.title}>Доски</Text>
        <Text style={styles.subtitle}>{loading ? 'Загрузка…' : `${boards.length} в аккаунте`}</Text>
        {error ? <Text style={styles.error}>{error}</Text> : null}
        <View style={styles.list}>
          {boards.length === 0 ? (
            <Text style={styles.empty}>
              {loading ? 'Загружаем доски…' : 'Досок пока нет. Первую схему удобнее собрать на сайте.'}
            </Text>
          ) : (
            boards.map((board) => {
              const ids = boardTaskIds(board)
              const done = ids.filter((id) => doneById.get(id)).length
              const progress = ids.length ? Math.round((done / ids.length) * 100) : 0
              return (
                <Pressable key={board.id} onPress={() => router.push(`/board/${board.id}`)}>
                  <Card style={styles.boardCard}>
                    <View style={styles.boardHead}>
                      <View style={[styles.dot, { backgroundColor: board.markerColor || colors.accent }]} />
                      <Text style={styles.boardTitle}>{board.name}</Text>
                      <Text style={styles.boardPercent}>{progress}%</Text>
                    </View>
                    <Text style={styles.boardMeta}>
                      {(board.branches ?? []).length} этапов · {done} из {ids.length} задач
                      {board.shared ? ' · общая' : ''}
                    </Text>
                    <View style={styles.track}>
                      <View
                        style={[
                          styles.fill,
                          { width: `${progress}%`, backgroundColor: board.markerColor || colors.accent },
                        ]}
                      />
                    </View>
                  </Card>
                </Pressable>
              )
            })
          )}
        </View>
      </ScrollView>
    </Screen>
  )
}

const styles = StyleSheet.create({
  scroll: { paddingTop: space[4], paddingBottom: space[8], gap: space[3] },
  title: { color: colors.text, fontSize: type['3xl'], fontWeight: weight.bold, letterSpacing: -0.8 },
  subtitle: { color: colors.textSecondary, fontSize: type.sm },
  error: { color: colors.danger, fontSize: type.sm },
  list: { gap: space[3] },
  boardCard: { gap: space[2] },
  boardHead: { flexDirection: 'row', alignItems: 'center', gap: space[2] },
  dot: { width: space[3], height: space[3], borderRadius: radius.pill },
  boardTitle: { flex: 1, color: colors.text, fontSize: type.lg, fontWeight: weight.semibold },
  boardPercent: { color: colors.textSecondary, fontSize: type.sm, fontWeight: weight.semibold },
  boardMeta: { color: colors.textSecondary, fontSize: type.sm },
  track: { height: space[1], borderRadius: radius.pill, backgroundColor: colors.uiBorder, overflow: 'hidden' },
  fill: { height: space[1], borderRadius: radius.pill },
  empty: { color: colors.textSecondary, fontSize: type.sm, textAlign: 'center', paddingVertical: space[7] },
})
