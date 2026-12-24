import { useMemo, useRef, useState } from 'react'
import { ActivityIndicator, Keyboard, StyleSheet, Text, TextInput, View } from 'react-native'
import ChevronRight from 'lucide-react-native/icons/chevron-right'
import Search from 'lucide-react-native/icons/search'
import Square from 'lucide-react-native/icons/square'
import X from 'lucide-react-native/icons/x'

import { EditorSheet } from '@/components/forms/EditorSheet'
import { LiquidButton } from '@/components/ui/LiquidButton'
import { radius, space, type, weight } from '@/constants/theme'
import { typeLabels } from '@/lib/product'
import { useTheme } from '@/lib/theme'
import { filterTimiPickerTasks, timiTaskPickerScope } from '@/lib/timiTaskPicker'
import type { Task } from '@/lib/types'
import { useWorkspace } from '@/lib/workspace'

/** Context picker: selection is local to the unsent draft; it never completes,
 * creates or edits the underlying task. Uses the shared keyboard-safe sheet. */
export function TimiTaskPicker({ onClose, onSelect }: { onClose: () => void; onSelect: (task: Task) => void }) {
  const { data, loading, error } = useWorkspace()
  const { palette } = useTheme()
  const [query, setQuery] = useState('')
  const committed = useRef(false)
  const scope = useMemo(() => timiTaskPickerScope(data), [data])
  const tasks = useMemo(() => filterTimiPickerTasks(scope.tasks, query), [scope.tasks, query])
  const close = () => { if (!committed.current) { committed.current = true; Keyboard.dismiss(); onClose() } }
  const select = (task: Task) => {
    if (committed.current || !scope.tasks.some(item => item.id === task.id)) return
    committed.current = true
    Keyboard.dismiss()
    onSelect(task)
  }
  const section = (title: string, rows: Task[]) => rows.length > 0 && (
    <View style={styles.section}>
      <Text accessibilityRole="header" style={[styles.sectionTitle, { color: palette.textSecondary }]}>{title}</Text>
      {rows.map(task => {
        return <LiquidButton key={task.id} surface="plain" accessibilityRole="button" accessibilityLabel={`${task.title}, ${typeLabels[task.type]}`}
          accessibilityHint="Прикрепить к следующему сообщению" onPress={() => select(task)}
          style={({ pressed }) => [styles.row, { borderBottomColor: palette.uiBorder }, pressed && { backgroundColor: palette.surface2 }]}>
          <Square pointerEvents="none" color={palette.textSecondary} size={20} strokeWidth={2} />
          <View pointerEvents="none" style={styles.copy}>
            <Text style={[styles.title, { color: palette.text }]}>{task.title}</Text>
            <Text style={[styles.caption, { color: palette.textSecondary }]}>{typeLabels[task.type]}</Text>
          </View>
          <ChevronRight pointerEvents="none" color={palette.textSecondary} size={17} />
        </LiquidButton>
      })}
    </View>
  )
  const hasRows = scope.tasks.length > 0
  let emptyText = ''
  if (!data && error) emptyText = 'Не удалось загрузить список. Повторите попытку после обновления данных.'
  else if (!scope.board) emptyText = 'Выберите личную доску, чтобы добавить контекст.'
  else if (!hasRows) emptyText = 'Активных личных задач пока нет.'
  else if (!tasks.length) emptyText = 'По вашему запросу ничего не найдено.'
  return <EditorSheet title="Выбрать задачу" onClose={close} testID="timi-task-picker">
    {scope.board && <Text style={[styles.caption, { color: palette.textSecondary }]} numberOfLines={2}>Доска: {scope.board.name}</Text>}
    {hasRows && <View style={[styles.search, { backgroundColor: palette.surface2 }] }>
      <Search pointerEvents="none" size={19} color={palette.textSecondary} />
      <TextInput testID="timi-task-picker-search" accessibilityLabel="Поиск по названию" value={query} onChangeText={setQuery}
        placeholder="Поиск по названию" placeholderTextColor={palette.textMuted} autoCorrect={false} returnKeyType="search"
        onSubmitEditing={Keyboard.dismiss} style={[styles.input, { color: palette.text }]} />
      {query.length > 0 && <LiquidButton surface="plain" accessibilityRole="button" accessibilityLabel="Очистить поиск" onPress={() => setQuery('')} style={styles.clear}>
        <X size={17} color={palette.textSecondary} />
      </LiquidButton>}
    </View>}
    {!data && loading ? <ActivityIndicator accessibilityLabel="Загрузка задач" color={palette.textSecondary} /> : emptyText ?
      <Text accessibilityLiveRegion="polite" style={[styles.empty, { color: palette.textSecondary }]}>{emptyText}</Text> : <>
        {section('Задачи доски', tasks)}
      </>}
  </EditorSheet>
}

const styles = StyleSheet.create({
  search: { flexDirection: 'row', alignItems: 'center', borderRadius: radius.md, minHeight: 48, paddingLeft: space[3], gap: space[2] },
  input: { flex: 1, minWidth: 0, minHeight: 48, fontSize: type.md, paddingHorizontal: space[1], paddingVertical: space[2] },
  clear: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center', borderRadius: radius.md },
  section: { gap: space[1] },
  sectionTitle: { fontSize: type.sm, fontWeight: weight.semibold, marginTop: space[1], paddingHorizontal: space[1] },
  row: { minHeight: 52, borderRadius: radius.sm, borderBottomWidth: StyleSheet.hairlineWidth, padding: space[2], flexDirection: 'row', alignItems: 'center', gap: space[3] },
  copy: { minWidth: 0, flex: 1, gap: space[1] },
  title: { fontSize: type.md, lineHeight: 21, fontWeight: weight.medium },
  caption: { fontSize: type.sm, lineHeight: 19 },
  empty: { fontSize: type.sm, lineHeight: 20, textAlign: 'center', padding: space[4] },
})
