import { ScrollView, StyleSheet, Text, View } from 'react-native'
import { useLocalSearchParams } from 'expo-router'

import { TaskRow } from '@/components/tasks/TaskRow'
import { BackHeader } from '@/components/ui/BackHeader'
import { Screen } from '@/components/ui/Screen'
import { colors, radius, space, type, weight } from '@/constants/theme'
import { useWorkspace } from '@/lib/workspace'

export default function BoardScreen() {
  const { id } = useLocalSearchParams<{ id: string }>()
  const { data, toggleTask } = useWorkspace()
  const board = (data?.branches?.boards ?? []).find((item) => item.id === id)
  const byId = new Map((data?.tasks?.tasks ?? []).map((task) => [task.id, task]))

  return (
    <Screen>
      <BackHeader title={board?.name ?? 'Доска'} />
      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        {!board ? (
          <Text style={styles.empty}>Доска не найдена в синхронизации.</Text>
        ) : (board.branches ?? []).length === 0 ? (
          <Text style={styles.empty}>На доске пока нет этапов.</Text>
        ) : (
          (board.branches ?? []).map((branch) => {
            const ids = [
              ...(branch.directTaskIds ?? []),
              ...(branch.taskIds ?? []),
              ...(branch.milestones ?? []).flatMap((stage) => stage.taskIds ?? []),
            ]
            const linked = [...new Set(ids)]
              .map((taskId) => byId.get(taskId))
              .filter((task) => task && !task.archivedAt)
            return (
              <View key={branch.id} style={styles.section}>
                <Text style={styles.branch}>{branch.displayName}</Text>
                {(branch.milestones ?? []).map((stage) => (
                  <Text key={stage.id} style={styles.stage}>
                    {stage.name}
                    {stage.status === 'completed' ? ' · готово' : ''}
                  </Text>
                ))}
                <View style={styles.list}>
                  {linked.length === 0 ? (
                    <Text style={styles.empty}>Задач на этапе нет</Text>
                  ) : (
                    linked.map((task) =>
                      task ? (
                        <TaskRow
                          key={task.id}
                          task={task}
                          onToggle={(item) => {
                            void toggleTask(item).catch(() => undefined)
                          }}
                        />
                      ) : null,
                    )
                  )}
                </View>
              </View>
            )
          })
        )}
      </ScrollView>
    </Screen>
  )
}

const styles = StyleSheet.create({
  scroll: { paddingBottom: space[8], gap: space[4] },
  section: { gap: space[2] },
  branch: { color: colors.text, fontSize: type.lg, fontWeight: weight.semibold },
  stage: { color: colors.textSecondary, fontSize: type.sm },
  list: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.uiBorder,
    overflow: 'hidden',
  },
  empty: { color: colors.textSecondary, fontSize: type.sm, padding: space[4] },
})
