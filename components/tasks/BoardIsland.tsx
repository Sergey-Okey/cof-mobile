import { PanelCloseButton } from '@/components/ui/PanelCloseButton'
import { useCallback, useRef, useState, type ComponentRef } from 'react'
import { AccessibilityInfo, Keyboard, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View, findNodeHandle, type GestureResponderEvent } from 'react-native'
import ChevronDown from 'lucide-react-native/icons/chevron-down'
import ChevronRight from 'lucide-react-native/icons/chevron-right'
import ChevronLeft from 'lucide-react-native/icons/chevron-left'
import Check from 'lucide-react-native/icons/check'
import Search from 'lucide-react-native/icons/search'
import X from 'lucide-react-native/icons/x'
import { AnchoredPopover, useMeasuredPopoverAnchor } from '@/components/ui/AnchoredPopover'
import { LiquidButton } from '@/components/ui/LiquidButton'
import { GlassSegments } from '@/components/ui/GlassSegments'
import { PageBlock } from '@/components/ui/WorkspaceMotion'
import { radius, space, type, weight } from '@/constants/theme'
import { useTheme } from '@/lib/theme'
import type { BoardDoc } from '@/lib/types'
import { TimiNamedIcon } from '@/components/timi/timiIcons'
import { taskToolsBack, type TaskToolsPage, type TaskToolsRoot } from './taskToolsNavigation'

type Option = { id: string; label: string; color?: string; icon?: string }
export type TaskView = 'active' | 'all' | 'completed'
const VIEWS = [{ key: 'active', label: 'Текущие' }, { key: 'all', label: 'Все' }, { key: 'completed', label: 'Готово' }] as const

/** Both tool buttons share a single anchored surface. Entering a picker from
 * filters changes the content in place; direct board selection still closes. */
export function TaskTools({ boards, activeBoardId, onSelectBoard, tags, selectedTagId, onSelectTag,
  search, onSearchChange, view, onViewChange }: {
  boards: BoardDoc[]; activeBoardId?: string; onSelectBoard: (id: string) => void
  tags: Option[]; selectedTagId: string; onSelectTag: (id: string) => void
  search: string; onSearchChange: (value: string) => void
  view: TaskView; onViewChange: (value: TaskView) => void
}) {
  const { palette } = useTheme()
  const [page, setPage] = useState<TaskToolsPage>('filters')
  const { triggerRef, anchor, openFromPress, closeAnchor } = useMeasuredPopoverAnchor()
  const filterTrigger = useRef<ComponentRef<typeof Pressable>>(null)
  const boardTrigger = useRef<ComponentRef<typeof Pressable>>(null)
  const source = useRef<TaskToolsRoot>('filters')
  const open = useRef(false)
  const boardOptions: Option[] = boards.map(board => ({ id: board.id, label: board.name, icon: board.icon, color: board.markerColor }))
  const selectedBoard = boardOptions.find(option => option.id === activeBoardId)
  const selectedTag = tags.find(option => option.id === selectedTagId)
  const nested = page === 'tags' || page === 'boards-from-filters'
  const boardList = page === 'boards' || page === 'boards-from-filters'
  const showFilters = page === 'filters'
  const filterOrigin = page !== 'boards'
  const filterActive = !!search.trim() || selectedTagId !== 'all' || view !== 'active'

  const focusOpener = useCallback(() => {
    if (open.current) return
    const node = (source.current === 'filters' ? filterTrigger : boardTrigger).current
    if (!node) return
    if (Platform.OS === 'web') { node.focus(); return }
    const tag = findNodeHandle(node)
    if (tag != null) AccessibilityInfo.setAccessibilityFocus(tag)
  }, [])
  const present = (root: TaskToolsRoot, event: GestureResponderEvent) => {
    Keyboard.dismiss()
    source.current = root
    openFromPress(event, () => { open.current = true; setPage(root) })
  }
  const close = () => {
    Keyboard.dismiss()
    open.current = false
    closeAnchor()
    if (Platform.OS !== 'ios') requestAnimationFrame(() => requestAnimationFrame(focusOpener))
  }
  const returnOrClose = () => {
    Keyboard.dismiss()
    const next = taskToolsBack(page)
    if (next) setPage(next)
    else close()
  }
  const enter = (next: TaskToolsPage) => {
    Keyboard.dismiss()
    setPage(next)
  }
  const select = (id: string) => {
    if (boardList) onSelectBoard(id)
    else onSelectTag(id)
    returnOrClose()
  }
  const title = showFilters ? 'Поиск и фильтры' : boardList ? 'Активная доска' : 'Теги'

  const renderBoardIcon = (item?: Option) => <TimiNamedIcon name={item?.icon || 'layers'} size={19} color={item?.color || palette.accent} />
  const renderTagDot = (item?: Option) => item?.color ? <View style={[styles.dot, { backgroundColor: item.color }]} /> : null

  return <>
    <PageBlock>
      <View ref={triggerRef} collapsable={false} style={styles.tools}>
        <LiquidButton ref={filterTrigger} testID="cof-task-filter-trigger" accessibilityRole="button"
          accessibilityState={{ expanded: !!anchor && filterOrigin }} accessibilityLabel="Поиск и фильтры"
          onPress={event => present('filters', event)} style={styles.searchToggle} highlight={filterActive}>
          <Search size={20} color={palette.text} />
        </LiquidButton>
        <View style={styles.boardRoot}>
          <LiquidButton ref={boardTrigger} testID="cof-board-picker-trigger" disabled={!boardOptions.length}
            accessibilityRole="button" accessibilityState={{ expanded: !!anchor && !filterOrigin, disabled: !boardOptions.length }}
            accessibilityLabel={'Активная доска' + (selectedBoard ? ': ' + selectedBoard.label : '')}
            onPress={event => present('boards', event)} style={styles.trigger}>
            {renderBoardIcon(selectedBoard)}
            <Text style={[styles.text, { color: palette.text }]} numberOfLines={1}>{selectedBoard?.label || 'Выберите доску'}</Text>
            <ChevronDown size={16} color={palette.textSecondary} />
          </LiquidButton>
        </View>
      </View>
    </PageBlock>
    <AnchoredPopover anchor={anchor} onClose={close} onDismiss={focusOpener} onRequestClose={returnOrClose}
      morphHeight maxHeight={460} testID={showFilters ? 'cof-task-filters' : boardList ? 'cof-board-picker' : 'cof-task-filter-picker'}>
      <View style={styles.header}>
        {nested && <Pressable testID="cof-task-tools-back" accessibilityRole="button" accessibilityLabel="Назад к фильтрам"
          onPress={returnOrClose} style={({ pressed }) => [styles.headerButton, pressed && { backgroundColor: palette.surface2 }]}>
          <ChevronLeft size={20} color={palette.text} />
        </Pressable>}
        <Text accessibilityRole="header" numberOfLines={1} style={[styles.title, { color: palette.text }]}>{title}</Text>
        <PanelCloseButton testID="cof-task-tools-close" onPress={close} />
      </View>
      <ScrollView key={page} keyboardShouldPersistTaps="handled" keyboardDismissMode="interactive" style={styles.list}
        contentContainerStyle={showFilters ? styles.filterContent : undefined} showsVerticalScrollIndicator={false} showsHorizontalScrollIndicator={false}>
        {showFilters ? <>
          <Text style={[styles.fieldLabel, { color: palette.textSecondary }]}>Поиск</Text>
          <View style={[styles.searchWrap, { borderColor: palette.uiBorder }]}>
            <Search size={18} color={palette.textMuted} />
            <TextInput testID="cof-task-search-input" value={search} onChangeText={onSearchChange} accessibilityLabel="Поиск задач"
              placeholder="Название или описание" placeholderTextColor={palette.textMuted} returnKeyType="search"
              onSubmitEditing={Keyboard.dismiss} style={[styles.search, { color: palette.text }]} />
            {!!search && <Pressable accessibilityLabel="Очистить поиск" accessibilityRole="button" hitSlop={8}
              onPress={() => onSearchChange('')}><X size={17} color={palette.textSecondary} /></Pressable>}
          </View>
          <Text style={[styles.fieldLabel, { color: palette.textSecondary }]}>Тег</Text>
          <LiquidButton testID="cof-task-tag-open" style={styles.trigger} accessibilityRole="button"
            accessibilityLabel={'Тег: ' + (selectedTag?.label ?? 'Выберите тег')} onPress={() => enter('tags')}>
            {renderTagDot(selectedTag)}
            <Text numberOfLines={1} style={[styles.text, { color: palette.text }]}>{selectedTag?.label ?? 'Выберите тег'}</Text>
            <ChevronRight size={18} color={palette.textSecondary} />
          </LiquidButton>
          <Text style={[styles.fieldLabel, { color: palette.textSecondary }]}>Доска</Text>
          <LiquidButton testID="cof-task-filter-board-open" style={styles.trigger} accessibilityRole="button"
            accessibilityLabel={'Доска: ' + (selectedBoard?.label ?? 'Выберите доску')} disabled={!boardOptions.length}
            onPress={() => enter('boards-from-filters')}>
            {renderBoardIcon(selectedBoard)}
            <Text numberOfLines={1} style={[styles.text, { color: palette.text }]}>{selectedBoard?.label ?? 'Выберите доску'}</Text>
            <ChevronRight size={18} color={palette.textSecondary} />
          </LiquidButton>
          <Text style={[styles.fieldLabel, { color: palette.textSecondary }]}>Сортировка</Text>
          <GlassSegments<TaskView> value={view} onChange={onViewChange} options={VIEWS} />
        </> : (boardList ? boardOptions : tags).map(item => {
          const selected = item.id === (boardList ? activeBoardId : selectedTagId)
          return <LiquidButton key={item.id} surface="plain" testID={(boardList ? 'cof-board-option-' : 'cof-tag-option-') + item.id}
            style={[styles.row, selected && { backgroundColor: palette.surface3 }]}
            accessibilityRole="button" accessibilityState={{ selected }} onPress={() => select(item.id)}>
            {boardList ? renderBoardIcon(item) : renderTagDot(item)}
            <Text style={[styles.text, { color: palette.text, fontSize: type.sm }]} numberOfLines={1}>{item.label}</Text>
            {selected && <Check size={18} color={palette.accent} />}
          </LiquidButton>
        })}
      </ScrollView>
    </AnchoredPopover>
  </>
}

const styles = StyleSheet.create({
  tools: { flexDirection: 'row', alignItems: 'center', gap: space[2] },
  searchToggle: { width: 44, height: 44, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center' },
  boardRoot: { flex: 1, minWidth: 0, minHeight: 44 },
  trigger: { minHeight: 44, minWidth: 0, borderRadius: radius.md, paddingHorizontal: space[3],
    flexDirection: 'row', alignItems: 'center', gap: space[2] },
  text: { flex: 1, minWidth: 0, fontSize: type.md, fontWeight: weight.medium },
  dot: { width: 9, height: 9, borderRadius: 5 },
  header: { flexDirection: 'row', alignItems: 'center', gap: space[2] },
  title: { flex: 1, minWidth: 0, fontSize: type.lg, fontWeight: weight.semibold },
  headerButton: { width: 44, height: 44, borderRadius: radius.card - space[4], alignItems: 'center', justifyContent: 'center' },
  list: { flexGrow: 0, flexShrink: 1, minHeight: 0 },
  row: { minHeight: 44, padding: space[2], gap: space[2],
    flexDirection: 'row', alignItems: 'center', borderRadius: radius.card - space[4] },
  filterContent: { gap: space[3] },
  fieldLabel: { fontSize: type.xs, fontWeight: weight.medium },
  searchWrap: { flexDirection: 'row', alignItems: 'center', gap: space[2], minHeight: 48,
    paddingHorizontal: space[4], borderRadius: radius.pill, borderWidth: 1 },
  search: { flex: 1, minWidth: 0, fontSize: type.md, paddingVertical: space[2] },
})
