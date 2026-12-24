import { GlassCard } from '@/components/ui/GlassCard'
import { ActivityIndicator, Platform, ScrollView, StyleSheet, Text, View } from 'react-native'
import { useLocalSearchParams } from 'expo-router'
import { useEffect, useState } from 'react'
import { apiRead } from '@/lib/api'
import { NATIVE_SUBSCRIPTIONS_VISIBLE } from '@/lib/subscription'
import { useSession } from '@/lib/session'
import type { BoardDoc } from '@/lib/types'

import { WorkspaceGate } from '@/components/auth/WorkspaceGate'
import { TaskRow } from '@/components/tasks/TaskRow'
import { BackHeader, BACK_HEADER_HEIGHT } from '@/components/ui/BackHeader'
import { Screen } from '@/components/ui/Screen'
import { radius, space, type, weight } from '@/constants/theme'
import { useThemedStyles, type Palette } from '@/lib/themedStyles'
import { useWorkspace } from '@/lib/workspace'

export default function BoardScreen() {
  return <WorkspaceGate><BoardContent /></WorkspaceGate>
}

function BoardContent() {
  const { id } = useLocalSearchParams<{ id: string }>()
  const { data, toggleTask } = useWorkspace()
  const styles = useThemedStyles(createStyles)
  const { user, devMode } = useSession()
  const localBoard = (data?.branches?.boards ?? []).find((item) => item.id === id)
  const personal = Boolean(localBoard && !localBoard.shared)
  const account = !devMode ? user?.id || '' : ''
  const [remote, setRemote] = useState<{ key: string; board?: BoardDoc; error?: string } | null>(null)
  const key = account + ':' + id
  useEffect(() => {
    if (personal || !account || !id) return
    let cancelled = false
    const controller = new AbortController()
    void (async () => {
      try {
        if (NATIVE_SUBSCRIPTIONS_VISIBLE) {
        const access = await apiRead<{ active: boolean; expiresAt: string; permanent?: boolean }>(
          '/api/subscription/status', controller)
        if (!access.active || (!access.permanent && !(Date.parse(access.expiresAt) > Date.now()))) {
          if (!controller.signal.aborted) setRemote({ key, error: 'Общие доски доступны по подписке.' })
          return
        }
        }
        const { board } = await apiRead<{ board: BoardDoc }>('/api/boards/' + encodeURIComponent(id), controller)
        if (!controller.signal.aborted) setRemote({ key, board })
      } catch {
        if (!cancelled) setRemote({ key, error: 'Не удалось открыть доску. Проверьте доступ и подключение.' })
      }
    })()
    return () => { cancelled = true; controller.abort() }
  }, [account, id, key, personal])

  const current = remote?.key === key ? remote : null
  const board = personal ? localBoard : current?.board
  const pending = !personal && !!account && !current
  // Shared tasks are deliberately read-only here: the personal sync writer
  // cannot safely perform mutations against another user's shared board.
  const byId = new Map((personal ? data?.tasks?.tasks ?? [] : board?.tasks ?? []).map(task => [task.id, task]))
  return (
    <Screen swipeBack>
      <ScrollView contentContainerStyle={[styles.scroll, { paddingTop: BACK_HEADER_HEIGHT + space[3] }]} showsVerticalScrollIndicator={false} showsHorizontalScrollIndicator={false}>
        {!board ? (
          <GlassCard order={0} highlight>
            {pending ? <ActivityIndicator accessibilityLabel='Загрузка доски' /> : <Text style={styles.empty}>{current?.error || 'Доска не найдена.'}</Text>}
          </GlassCard>
        ) : (board.branches ?? []).length === 0 ? (
          <GlassCard order={0} highlight>
            <Text style={styles.empty}>На доске пока нет этапов.</Text>
          </GlassCard>
        ) : (
          (board.branches ?? []).map((branch, index) => {
            const ids = [
              ...(branch.directTaskIds ?? []),
              ...(branch.taskIds ?? []),
              ...(branch.milestones ?? []).flatMap((stage) => stage.taskIds ?? []),
            ]
            const linked = [...new Set(ids)]
              .map((taskId) => byId.get(taskId))
              .filter((task) => task && !task.archivedAt)
            return (
              <GlassCard key={branch.id} order={index} highlight={index === 0} style={styles.section}>
                <View style={styles.sectionHead}>
                  <Text style={styles.branch}>{branch.displayName}</Text>
                  <Text style={styles.count}>{linked.length}</Text>
                </View>
                {(branch.milestones ?? []).length ? (
                  <View style={styles.stages}>
                    {(branch.milestones ?? []).map((stage) => (
                      <View key={stage.id} style={styles.stagePill}>
                        <Text style={styles.stage} numberOfLines={1}>
                          {stage.name}
                          {stage.status === 'completed' ? ' · готово' : ''}
                        </Text>
                      </View>
                    ))}
                  </View>
                ) : null}
                <View style={styles.list}>
                  {linked.length === 0 ? (
                    <Text style={styles.emptyInline}>Задач на этапе нет</Text>
                  ) : (
                    linked.map((task) =>
                      task ? personal ? (
                        <TaskRow
                          key={task.id}
                          task={task}
                          onToggle={(item) => {
                            void toggleTask(item).catch(() => undefined)
                          }}
                        />
                      ) : <View key={task.id} style={styles.readOnlyTask}>
                        <Text style={[styles.readOnlyTitle, task.done && styles.completed]} numberOfLines={2}>{task.title}</Text>
                        <Text style={styles.emptyInline}>{task.done ? 'Выполнена' : 'Не выполнена'}</Text>
                      </View> : null,
                    )
                  )}
                </View>
              </GlassCard>
            )
          })
        )}
      </ScrollView>
      <BackHeader floating horizontalInset={Platform.OS === 'web' ? 0 : space[3]} title={board?.name ?? 'Доска'} />
    </Screen>
  )
}

const createStyles = (palette: Palette) =>
  StyleSheet.create({
    scroll: { paddingTop: space[3], paddingBottom: space[8], gap: space[5] },
    section: { gap: space[3] },
    readOnlyTask: { backgroundColor: palette.surface2, borderRadius: radius.md, paddingHorizontal: space[3], paddingVertical: space[2] },
    readOnlyTitle: { color: palette.text, fontSize: type.md },
    completed: { color: palette.textSecondary, textDecorationLine: 'line-through' },
    sectionHead: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: space[2],
    },
    branch: {
      flexShrink: 1,
      color: palette.text,
      fontSize: type.xl,
      fontWeight: weight.bold,
      letterSpacing: -0.3,
    },
    count: {
      color: palette.textMuted,
      fontSize: type.xs,
      fontWeight: weight.semibold,
      backgroundColor: palette.uiBorder,
      borderRadius: radius.pill,
      paddingHorizontal: space[2],
      paddingVertical: 2,
      overflow: 'hidden',
    },
    stages: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: space[2],
    },
    stagePill: {
      paddingHorizontal: space[3],
      paddingVertical: space[1],
      borderRadius: radius.pill,
      backgroundColor: palette.uiBorder,
    },
    stage: {
      color: palette.textSecondary,
      fontSize: type.xs,
    },
    list: { gap: space[2] },
    empty: { color: palette.textSecondary, fontSize: type.sm, padding: space[4] },
    emptyInline: {
      color: palette.textSecondary,
      fontSize: type.sm,
      paddingVertical: space[2],
    },
  })
