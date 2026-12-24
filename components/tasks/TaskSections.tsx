import { GlassCard } from '@/components/ui/GlassCard'
import { LiquidButton } from '@/components/ui/LiquidButton'
import { DisclosureIcon, PageBlock, useMotionEnabled, useTransition } from '@/components/ui/WorkspaceMotion'
import Animated, { LinearTransition, ReduceMotion, useAnimatedStyle } from 'react-native-reanimated'
import { useState, type ReactNode, type ComponentProps } from 'react'
import { StyleSheet, Text, View } from 'react-native'
import ChevronDown from 'lucide-react-native/icons/chevron-down'
import CircleCheck from 'lucide-react-native/icons/circle-check'
import Plus from 'lucide-react-native/icons/plus'
import { radius, space, type, weight } from '@/constants/theme'
import { useTheme } from '@/lib/theme'
import type { Task, TaskType } from '@/lib/types'
import { plural } from '@/lib/product'

export function TaskSection({
  order = 2, title, tasks, defaultType, hint, emptyText, showAdd = true,
  collapsible = true, renderTask, onAdd, creationContent, creationBusy = false, habitsAllComplete = false, habitCompletionMotion,
}: {
  order?: number
  title: string
  tasks: Task[]
  defaultType?: TaskType
  hint?: string
  emptyText?: string
  showAdd?: boolean
  collapsible?: boolean
  renderTask: (task: Task) => ReactNode
  onAdd?: (type: TaskType, archived?: boolean, originY?: number) => void
  creationContent?: ReactNode
  creationBusy?: boolean
  habitsAllComplete?: boolean
  habitCompletionMotion?: ComponentProps<typeof Animated.View>['style']
}) {
  const [open, setOpen] = useState(true)
  const { palette } = useTheme()
  const enabled = useMotionEnabled()
  const creating = Boolean(creationContent)
  const angle = useTransition(creating ? 45 : 0)
  const rotation = useAnimatedStyle(() => ({ transform: [{ rotate: angle.get() + 'deg' }] }))
  const summary = title === 'Архив' ? tasks.length + ' в архиве' :
    title === 'Завершённые' ? tasks.length + ' завершено' :
    title === 'Удалённые' ? tasks.length + ' в корзине' :
    defaultType === 'HABIT' ? (habitsAllComplete ? 'Все привычки выполнены' : tasks.length + ' ' + plural(tasks.length, 'привычка', 'привычки', 'привычек')) :
    hint ? tasks.length + ' из 3 активных' : tasks.length + ' ' + plural(tasks.length, 'задача', 'задачи', 'задач')
  const copy = <View style={styles.copy}>
    <Text style={[styles.title, {color: palette.text}]}>{title}</Text>
    {habitsAllComplete ? <Animated.View testID="cof-habits-all-complete" style={[styles.completeSummary, habitCompletionMotion]} accessibilityLiveRegion="polite">
      <CircleCheck size={15} color={palette.success} />
      <Text style={[styles.summary, { color: palette.success }]}>{summary}</Text>
    </Animated.View> : <Text style={[styles.summary, {color: palette.textSecondary}]}>{summary}</Text>}
  </View>
  return (
    <Animated.View layout={enabled ? LinearTransition.springify().damping(25).stiffness(340).reduceMotion(ReduceMotion.System) : undefined}>
    <GlassCard order={order} noPadding style={styles.section}>
      <View style={styles.head}>
        {collapsible ? (
          <LiquidButton surface="plain" style={styles.headTrigger} accessibilityRole="button"
            accessibilityLabel={title + ', ' + summary} accessibilityState={{ expanded: open || creating }}
            onPress={() => { if (!creating) setOpen(value => !value) }} disabled={creating}>
            {copy}
            <DisclosureIcon open={open || creating}><ChevronDown color={palette.textSecondary} size={18}/></DisclosureIcon>
          </LiquidButton>
        ) : <View style={styles.headTrigger}>{copy}</View>}
        {showAdd && onAdd && defaultType && <LiquidButton surface="glass" tint={palette.surface3} accessibilityRole="button"
          accessibilityLabel={(creating ? 'Закрыть создание: ' : 'Добавить: ') + title} accessibilityState={{ expanded: creating, disabled: creationBusy }}
          disabled={creationBusy} onPress={event => { if (!creating) setOpen(true); onAdd(defaultType, undefined, event.nativeEvent.pageY) }}
          style={styles.addButton}>
          <Animated.View pointerEvents="none" style={rotation}><Plus size={20} color={palette.textSecondary} /></Animated.View>
        </LiquidButton>}
      </View>
      {creationContent}
      {(!collapsible || open) && (
        tasks.length ? <PageBlock style={styles.list}>{tasks.map(renderTask)}</PageBlock> : creating ? null :
          <View style={[styles.empty, {backgroundColor: palette.surface2}]} accessibilityRole="summary">
            <Text style={[styles.title, {color: palette.text}]}>{defaultType === 'HABIT' ? 'Привычек пока нет' :
              title === 'Архив' ? 'Архив пуст' :
              title === 'Удалённые' ? 'Удалённых задач нет' :
              title === 'Завершённые' ? 'Завершённых задач нет' : 'Задач пока нет'}</Text>
            <Text style={[styles.summary, {color: palette.textSecondary, textAlign: 'center'}]}>{emptyText ??
              (defaultType === 'HABIT' ? 'Начните с одной привычки.' : 'На этот горизонт ещё ничего не запланировано.')}</Text>
          </View>
      )}
    </GlassCard>
    </Animated.View>
  )
}

const styles = StyleSheet.create({
  section: { paddingHorizontal: space[3], paddingVertical: space[3], gap: space[2], borderRadius: radius.card },
  head: { flexDirection: 'row', alignItems: 'center', gap: space[2], paddingHorizontal: space[1], paddingVertical: space[1] },
  headTrigger: { flex: 1, minWidth: 0, minHeight: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    gap: space[2] },
  completeSummary: { flexDirection: 'row', alignItems: 'center', gap: 5, alignSelf: 'flex-start', maxWidth: '100%' },
  copy: { flex: 1, minWidth: 0, gap: 3, justifyContent: 'center' },
  title: { fontSize: type.md, fontWeight: weight.semibold, lineHeight: 21, includeFontPadding: false },
  summary: { fontSize: type.xs, flexShrink: 1, lineHeight: 18, includeFontPadding: false },
  addButton: { width: 44, height: 44, flexShrink: 0, borderRadius: radius.pill, justifyContent: 'center', alignItems: 'center' },
  empty: { gap: space[2], borderRadius: radius.card - space[3], minHeight: 76, padding: space[3], alignItems: 'center',
    justifyContent: 'center' },
  list: { gap: space[2] },
})
