import { useMemo, useState } from 'react'
import {
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native'

import { TaskRow } from '@/components/tasks/TaskRow'
import { Screen } from '@/components/ui/Screen'
import { colors, radius, space, type, weight } from '@/constants/theme'
import { dateKey, plural, TASK_TYPES, type TaskType, typeLabels } from '@/lib/product'
import { useSession } from '@/lib/session'
import { habitDoneToday, openTasks, useWorkspace, type Task } from '@/lib/workspace'

const filters = ['Сегодня', 'Открытые', 'Готово', ...TASK_TYPES.map((item) => typeLabels[item])] as const

function matches(task: Task, filter: string): boolean {
  if (task.archivedAt && filter !== 'Готово') return false
  if (filter === 'Сегодня') {
    if (task.type === 'HABIT') return true
    if (task.done) return Boolean(task.completedAt && dateKey(task.completedAt) === dateKey(Date.now()))
    return task.type === 'TASK_DAY'
  }
  if (filter === 'Открытые') return !task.done
  if (filter === 'Готово') return task.done || habitDoneToday(task)
  const kind = TASK_TYPES.find((item) => typeLabels[item] === filter)
  return kind ? task.type === kind && !task.done : true
}

export default function TodayScreen() {
  const { user } = useSession()
  const { data, loading, error, refresh, toggleTask, addTask, archiveTask } = useWorkspace()
  const [filter, setFilter] = useState<(typeof filters)[number]>('Сегодня')
  const [title, setTitle] = useState('')
  const [taskType, setTaskType] = useState<TaskType>('TASK_DAY')
  const [saving, setSaving] = useState(false)

  const tasks = data?.tasks?.tasks ?? []
  const visible = useMemo(() => tasks.filter((task) => matches(task, filter)), [tasks, filter])
  const open = openTasks(tasks)
  const doneToday = (data?.tasks?.completionLog ?? []).filter(
    (entry) => dateKey(entry.at) === dateKey(Date.now()),
  ).length
  const name = user?.name || data?.user?.profile?.name || 'друг'
  const hour = new Date().getHours()
  const greeting = hour < 12 ? 'Доброе утро' : hour < 18 ? 'Добрый день' : 'Добрый вечер'

  const create = async () => {
    if (!title.trim() || saving) return
    setSaving(true)
    try {
      const id = await addTask({ title, type: taskType })
      if (id) setTitle('')
    } catch {
      // ошибка уже лежит в workspace
    } finally {
      setSaving(false)
    }
  }

  return (
    <Screen>
      <ScrollView
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        refreshControl={<RefreshControl refreshing={loading} onRefresh={refresh} tintColor={colors.text} />}
        contentContainerStyle={styles.scroll}
      >
        <Text style={styles.eyebrow}>
          {new Date().toLocaleDateString('ru-RU', { weekday: 'long', day: 'numeric', month: 'long' }).toUpperCase()}
        </Text>
        <Text style={styles.title}>
          {greeting}, {name}
        </Text>
        <Text style={styles.subtitle}>
          {open.length === 0
            ? 'Всё закрыто'
            : `${open.length} ${plural(open.length, 'задача', 'задачи', 'задач')} в работе · сегодня ${doneToday}`}
        </Text>

        <View style={styles.composer}>
          <TextInput
            value={title}
            onChangeText={setTitle}
            placeholder="Новая задача"
            placeholderTextColor={colors.textMuted}
            style={styles.input}
            onSubmitEditing={() => void create()}
            returnKeyType="done"
          />
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.types}>
            {TASK_TYPES.map((item) => (
              <Pressable key={item} onPress={() => setTaskType(item)} style={[styles.chip, taskType === item && styles.chipOn]}>
                <Text style={[styles.chipText, taskType === item && styles.chipTextOn]}>{typeLabels[item]}</Text>
              </Pressable>
            ))}
          </ScrollView>
          <Pressable onPress={() => void create()} disabled={saving} style={styles.add}>
            <Text style={styles.addText}>{saving ? 'Сохраняем…' : 'Добавить'}</Text>
          </Pressable>
        </View>

        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filters}>
          {filters.map((item) => (
            <Pressable key={item} onPress={() => setFilter(item)} style={[styles.chip, filter === item && styles.chipOn]}>
              <Text style={[styles.chipText, filter === item && styles.chipTextOn]}>{item}</Text>
            </Pressable>
          ))}
        </ScrollView>

        {error ? <Text style={styles.error}>{error}</Text> : null}

        <View style={styles.list}>
          {visible.length === 0 ? (
            <Text style={styles.empty}>{loading ? 'Загружаем задачи…' : 'В этом списке пусто'}</Text>
          ) : (
            visible.map((task) => (
              <TaskRow
                key={task.id}
                task={task}
                onToggle={(item) => {
                  void toggleTask(item).catch(() => undefined)
                }}
                onArchive={(item) => {
                  void archiveTask(item).catch(() => undefined)
                }}
              />
            ))
          )}
        </View>
        <Text style={styles.hint}>Долгое нажатие убирает задачу в архив.</Text>
      </ScrollView>
    </Screen>
  )
}

const styles = StyleSheet.create({
  scroll: { paddingTop: space[4], paddingBottom: space[8], gap: space[3] },
  eyebrow: { color: colors.textSecondary, fontSize: type.xs, fontWeight: weight.semibold, letterSpacing: 1.2 },
  title: { color: colors.text, fontSize: type['3xl'], fontWeight: weight.bold, letterSpacing: -0.8 },
  subtitle: { color: colors.textSecondary, fontSize: type.sm },
  composer: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.uiBorder,
    padding: space[3],
    gap: space[2],
  },
  input: { minHeight: space[11], color: colors.text, fontSize: type.md, paddingHorizontal: space[2] },
  types: { gap: space[2] },
  filters: { gap: space[2] },
  chip: {
    minHeight: space[8],
    paddingHorizontal: space[3],
    borderRadius: radius.pill,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.uiBorder,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  chipOn: { backgroundColor: colors.accent, borderColor: colors.accent },
  chipText: { color: colors.textSecondary, fontSize: type.xs, fontWeight: weight.semibold },
  chipTextOn: { color: colors.textInverse },
  add: {
    minHeight: space[11],
    borderRadius: radius.pill,
    backgroundColor: colors.accent,
    alignItems: 'center',
    justifyContent: 'center',
  },
  addText: { color: colors.textInverse, fontSize: type.sm, fontWeight: weight.bold },
  error: { color: colors.danger, fontSize: type.sm },
  list: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.uiBorder,
    overflow: 'hidden',
  },
  empty: { color: colors.textSecondary, fontSize: type.sm, padding: space[4], textAlign: 'center' },
  hint: { color: colors.textMuted, fontSize: type.xs, textAlign: 'center' },
})
