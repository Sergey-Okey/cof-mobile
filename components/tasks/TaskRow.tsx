import { Pressable, StyleSheet, Text, View } from 'react-native'

import { colors, radius, space, type, weight } from '@/constants/theme'
import { typeLabels } from '@/lib/product'
import { habitDoneToday, type Task } from '@/lib/workspace'

export function TaskRow({
  task,
  onToggle,
  onArchive,
}: {
  task: Task
  onToggle: (task: Task) => void
  onArchive?: (task: Task) => void
}) {
  const checked = task.type === 'HABIT' ? habitDoneToday(task) : task.done
  return (
    <Pressable
      onPress={() => onToggle(task)}
      onLongPress={onArchive ? () => onArchive(task) : undefined}
      style={styles.row}
      accessibilityRole="checkbox"
      accessibilityState={{ checked }}
    >
      <View style={[styles.check, checked && styles.checkOn]}>
        {checked ? <View style={styles.dot} /> : null}
      </View>
      <View style={styles.copy}>
        <Text style={[styles.title, checked && styles.titleDone]}>{task.title}</Text>
        <Text style={styles.meta}>
          {typeLabels[task.type] ?? 'Задача'}
          {task.targetTime ? ` · ${task.targetTime}` : ''}
          {task.targetDate ? ` · ${task.targetDate}` : ''}
        </Text>
      </View>
    </Pressable>
  )
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[3],
    minHeight: space[11],
    paddingHorizontal: space[4],
    paddingVertical: space[3],
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.uiBorder,
  },
  check: {
    width: space[6],
    height: space[6],
    borderRadius: radius.pill,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.textSecondary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkOn: {
    borderColor: colors.accent,
    backgroundColor: colors.accent,
  },
  dot: {
    width: space[2],
    height: space[2],
    borderRadius: radius.pill,
    backgroundColor: colors.textInverse,
  },
  copy: {
    flex: 1,
    gap: space[1],
  },
  title: {
    color: colors.text,
    fontSize: type.md,
    fontWeight: weight.semibold,
  },
  titleDone: {
    color: colors.textSecondary,
  },
  meta: {
    color: colors.textSecondary,
    fontSize: type.xs,
  },
})
