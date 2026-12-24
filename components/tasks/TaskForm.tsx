import { useLayoutEffect, useMemo, useRef, useState, type ReactNode, type ComponentRef } from 'react'
import { Keyboard, Pressable, StyleSheet, Text, View } from 'react-native'
import Animated, { ReduceMotion, useAnimatedStyle, useSharedValue, withSpring, withTiming } from 'react-native-reanimated'
import { useMotionEnabled } from '@/components/ui/WorkspaceMotion'
import Archive from 'lucide-react-native/icons/archive'
import CheckSquare from 'lucide-react-native/icons/square-check-big'
import Repeat2 from 'lucide-react-native/icons/repeat-2'
import TagIcon from 'lucide-react-native/icons/tag'
import Plus from 'lucide-react-native/icons/plus'
import X from 'lucide-react-native/icons/x'
import ChevronDown from 'lucide-react-native/icons/chevron-down'
import Check from 'lucide-react-native/icons/check'
import { EditorSheet } from '@/components/forms/EditorSheet'
import { ThemeSwitch } from '@/components/ui/ThemeSwitch'
import { EditorActions, EditorField } from '@/components/forms/EditorControls'
import { ScheduleFields, type SchedulePicker } from '@/components/forms/ScheduleFields'
import { isEditorTime, taskScheduleFields } from '@/components/forms/editorFormRules'
import { TagColorFields } from '@/components/forms/TagColorFields'
import { EDITOR_CONTROL_RADIUS, editorInnerRadius } from '@/components/forms/editorMetrics'
import { isDateKey } from '@/lib/calendar'
import { radius, space, type as textType, weight } from '@/constants/theme'
import { HORIZON_TYPES } from '@/lib/product'
import { useTheme } from '@/lib/theme'
import { type Palette, useThemedStyles } from '@/lib/themedStyles'
import type { Tag, Task, TaskType } from '@/lib/types'
import { TAG_COLORS } from '@/lib/tags'
import { colorMix } from '@/components/timi/timiTheme'

export interface TaskFormData {
  title: string
  description: string
  type: TaskType
  targetDate: string
  targetTime: string
  tagIds: string[]
  createBranch: boolean
  archivedAt?: number
}

export interface NewTagData {
  name: string
  color: string
}

type FormProps = {
  visible: boolean
  task?: Task
  defaultType?: TaskType
  defaultArchived?: boolean
  defaultDate?: string
  allTags: Tag[]
  onClose: () => void
  onSave: (data: TaskFormData) => void | Promise<string | void>
  onCreateTag?: (data: NewTagData) => Tag | null
  inline?: boolean
  onInlineLayout?: (node: ComponentRef<typeof View>) => void
  onInlineFocus?: () => void
  onSavingChange?: (saving: boolean) => void
}

const TYPE_OPTIONS: Partial<Record<TaskType, string>> = {
  TASK_DAY: 'На день', TASK_WEEK: 'На неделю', TASK_MONTH: 'На месяц', TASK_YEAR: 'На год',
}

export function TaskForm(props: FormProps) {
  if (!props.visible) return null
  return <FormSheet key={`${props.task?.id ?? 'new'}:${props.defaultType}:${props.defaultDate ?? ''}`} {...props} />
}

function FormSheet({ task, defaultType = 'TASK_DAY', defaultArchived = false, defaultDate, allTags, onClose, onSave, onCreateTag, inline, onInlineLayout, onInlineFocus, onSavingChange }: FormProps) {
  const { palette, accent } = useTheme()
  const styles = useThemedStyles(createStyles)
  const editing = Boolean(task)
  const [title, setTitle] = useState(task?.title ?? '')
  const [description, setDescription] = useState(task?.description ?? '')
  const [taskType, setType] = useState<TaskType>(task?.type ?? defaultType)
  const [targetDate, setTargetDate] = useState(task ? (task.targetDate ?? '') : defaultDate ?? '')
  const [targetTime, setTargetTime] = useState(task?.targetTime ?? '')
  const [tagIds, setTagIds] = useState<string[]>(task?.tagIds ?? [])
  const [createdTags, setCreatedTags] = useState<Tag[]>([])
  const [placeInArchive, setPlaceInArchive] = useState(defaultArchived)
  const [typeOpen, setTypeOpen] = useState(false)
  const [scheduleOpen, setScheduleOpen] = useState<SchedulePicker>(null)
  const [tagEditorOpen, setTagEditorOpen] = useState(false)
  const [newTagName, setNewTagName] = useState('')
  const [newTagColor, setNewTagColor] = useState(TAG_COLORS[0])
  const [tagError, setTagError] = useState('')
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)

  const habit = taskType === 'HABIT'
  const showTypeField = HORIZON_TYPES.includes(taskType) && (editing || !defaultDate)
  const showExtras = !editing && HORIZON_TYPES.includes(taskType) && !defaultDate
  const knownTags = useMemo(() => {
    const byId = new Map<string, Tag>()
    for (const tag of task?.tags ?? []) byId.set(tag.id, tag)
    for (const tag of createdTags) byId.set(tag.id, tag)
    for (const tag of allTags) byId.set(tag.id, tag)
    return [...byId.values()]
  }, [allTags, task?.tags, createdTags])
  const chosenTags = tagIds.flatMap(id => knownTags.filter(tag => tag.id === id))
  const availableTags = knownTags.filter(tag => !tagIds.includes(tag.id))
  const changeType = (next: TaskType) => {
    setType(next)
    if (next !== 'TASK_DAY') setTargetTime('')
    setTypeOpen(false)
  }
  const submit = async () => {
    if (saving || !title.trim()) return
    const { targetDate: date, targetTime: time } = taskScheduleFields(taskType, targetDate, targetTime)
    if (date && !isDateKey(date)) { setError('Выберите корректную дату'); return }
    if (time && !isEditorTime(time)) { setError('Укажите время от 00:00 до 23:59'); return }
    setSaving(true); onSavingChange?.(true); setError('')
    try {
      const problem = await onSave({
        title: title.trim(), description: description.trim(), type: taskType,
        targetDate: date, targetTime: time, tagIds: [...tagIds], createBranch: false,
        archivedAt: showExtras && placeInArchive ? Date.now() : undefined,
      })
      if (problem) {
        setError(problem)
      } else { Keyboard.dismiss(); onClose() }
    } catch { setError('Изменения не сохранены. Проверьте соединение и повторите.') }
    finally { setSaving(false); onSavingChange?.(false) }
  }
  const openNewTag = () => {
    setNewTagName(''); setNewTagColor(TAG_COLORS[0]); setTagError(''); setTagEditorOpen(true)
  }
  const createTag = () => {
    if (!newTagName.trim() || !onCreateTag) return
    const tag = onCreateTag({ name: newTagName.trim(), color: newTagColor })
    if (!tag) { setTagError('Не удалось создать тег'); return }
    setCreatedTags(items => items.some(item => item.id === tag.id) ? items : [...items, tag])
    setTagIds(ids => ids.includes(tag.id) ? ids : [...ids, tag.id])
    setTagEditorOpen(false)
  }
  const toggleTag = (id: string) => setTagIds(ids => ids.includes(id) ? ids.filter(item => item !== id) : [...ids, id])
  const modalTitle = editing ? (habit ? 'Изменить привычку' : 'Изменить задачу') : (habit ? 'Новая привычка' : 'Новая задача')
  const submitTitle = editing ? 'Сохранить' : habit ? 'Добавить привычку' : 'Создать задачу'
  const closeForm = () => { Keyboard.dismiss(); onClose() }
  const sheetTitle = tagEditorOpen ? 'Новый тег' : modalTitle
  const icon = tagEditorOpen ? <TagIcon size={18} color={palette.textSecondary} /> : habit ? <Repeat2 size={18} color={palette.textSecondary} /> : <CheckSquare size={18} color={palette.textSecondary} />
  const footer = tagEditorOpen ? <EditorActions cancel={() => setTagEditorOpen(false)} submit={createTag} title="Создать" disabled={!newTagName.trim()} />
    : <EditorActions cancel={closeForm} submit={() => void submit()} title={submitTitle} disabled={!title.trim()} busy={saving} />
  // The same fields, validation and draft power both presentations. Tag editor
  // replaces this content in place without nesting another modal or form.
  const content = tagEditorOpen ? <>
      <EditorField value={newTagName} onChangeText={value => { setNewTagName(value); setTagError('') }} placeholder="Название"
        accessibilityLabel="Название тега" maxLength={70} onFocus={onInlineFocus} />
      <TagColorFields color={newTagColor} onChange={setNewTagColor} />
      {!!tagError && <Text accessibilityRole="alert" style={styles.error}>{tagError}</Text>}
    </> : <>
      <View style={styles.fieldGroup}>
        <Text style={styles.fieldLabel}>Название</Text>
        <EditorField value={title} onChangeText={setTitle} placeholder={habit ? 'Название привычки' : 'Что нужно сделать?'}
          accessibilityLabel="Название" editable={!saving} onFocus={onInlineFocus} />
      </View>
      {showTypeField && <View style={styles.selectGroup}>
        <Text style={styles.fieldLabel}>Период</Text>
        <Pressable accessibilityRole="button" accessibilityLabel="Тип задачи" accessibilityState={{ expanded: typeOpen }} disabled={saving}
          onPress={() => { setTypeOpen(value => !value); setScheduleOpen(null) }} style={[styles.select, typeOpen && { borderColor: accent }]}>
          <Text style={styles.selectText}>{TYPE_OPTIONS[taskType]}</Text>
          <ChevronDown size={16} color={palette.textSecondary} style={{ transform: [{ rotate: typeOpen ? '180deg' : '0deg' }] }} />
        </Pressable>
        {typeOpen && <View style={styles.options}>{HORIZON_TYPES.map(value => (
          <Pressable key={value} accessibilityRole="button" accessibilityState={{ selected: taskType === value }} disabled={saving}
            onPress={() => changeType(value)} style={[styles.option, taskType === value && { backgroundColor: colorMix(accent, palette.surface2, 18) }]}>
            <Text style={styles.selectText}>{TYPE_OPTIONS[value]}</Text>
            {taskType === value && <Check size={18} color={accent} />}
          </Pressable>
        ))}</View>}
      </View>}
      {!habit && <View style={styles.fieldGroup}>
        <Text style={styles.fieldLabel}>Дата и время</Text>
        <ScheduleFields date={targetDate} time={targetTime} showTime={taskType === 'TASK_DAY'}
          onDate={setTargetDate} onTime={setTargetTime} disabled={saving}
          onInputFocus={onInlineFocus} expanded={scheduleOpen} onExpandedChange={value => { setScheduleOpen(value); if (value) setTypeOpen(false) }} />
      </View>}
      {showExtras && <View style={styles.switchRow}>
          <Archive size={18} color={placeInArchive ? accent : palette.textSecondary} />
          <Text style={styles.switchLabel}>Поместить в архив</Text>
          <ThemeSwitch accessibilityLabel="Поместить в архив" value={placeInArchive} disabled={saving}
            onValueChange={setPlaceInArchive} />
      </View>}
      <View style={styles.fieldGroup}>
        <Text style={styles.fieldLabel}>Описание</Text>
        <EditorField value={description} onChangeText={setDescription} placeholder={habit ? 'Что входит в привычку' : 'Краткое описание задачи'}
          accessibilityLabel="Описание" multiline editable={!saving} onFocus={onInlineFocus} />
      </View>
      <View style={styles.tagGroup}>
          <Text style={styles.fieldLabel}>Теги</Text>
          <View style={styles.tags}>
            {chosenTags.map(tag => <Pressable key={tag.id} accessibilityRole="button" accessibilityLabel={'Убрать тег «' + tag.name + '»'} disabled={saving}
              onPress={() => toggleTag(tag.id)} style={[styles.chosenTag, { backgroundColor: colorMix(tag.color || accent, palette.surface2, 18) }]}>
              <View style={[styles.tagDot, { backgroundColor: tag.color || palette.accent }]} />
              <Text numberOfLines={1} style={styles.tagName}>{tag.name}</Text>
              <X size={14} color={palette.textSecondary} />
            </Pressable>)}
            {onCreateTag && <Pressable disabled={saving} accessibilityRole="button" accessibilityLabel="Добавить тег" onPress={openNewTag} style={[styles.addTag, { borderColor: colorMix(accent, palette.uiBorder, 45) }]}>
              <Plus size={16} color={accent} /><Text style={styles.tagName}>Добавить тег</Text>
            </Pressable>}
          </View>
          {knownTags.length > 0 && <>
            <Text style={styles.helper}>Ещё теги</Text>
            <View style={styles.tags}>{availableTags.map(tag => <Pressable key={tag.id} accessibilityRole="button" disabled={saving}
              onPress={() => toggleTag(tag.id)} style={[styles.availableTag, { backgroundColor: colorMix(tag.color || accent, palette.surface2, 8) }]}>
              <View style={[styles.tagDot, { backgroundColor: tag.color || palette.accent }]} />
              <Text numberOfLines={1} style={styles.tagName}>{tag.name}</Text>
            </Pressable>)}
            {!availableTags.length && <Text style={styles.helper}>Все теги выбраны</Text>}
            </View>
          </>}
      </View>
      {!!error && <Text accessibilityRole="alert" style={styles.error}>{error}</Text>}
    </>
  return inline ? <InlineTaskEditor title={sheetTitle} icon={icon} footer={footer} onLayout={onInlineLayout}>{content}</InlineTaskEditor>
    : <EditorSheet testID="cof-task-form" formHeight={tagEditorOpen ? undefined : habit ? 500 : 670} title={sheetTitle}
      icon={icon} busy={saving} onClose={() => tagEditorOpen ? setTagEditorOpen(false) : closeForm()} footer={footer}>{content}</EditorSheet>
}

/** Card material expands from the section's plus; text stays upright.
 * One ordinary inner surface (no glass within the existing section). */
function InlineTaskEditor({ title, icon, footer, onLayout, children }: {
  title: string; icon: ReactNode; footer: ReactNode; onLayout?: (node: ComponentRef<typeof View>) => void; children: ReactNode
}) {
  const { palette } = useTheme()
  const enabled = useMotionEnabled()
  const node = useRef<ComponentRef<typeof View>>(null)
  const notified = useRef(false)
  const progress = useSharedValue(enabled ? 0 : 1)
  const contentAlpha = useSharedValue(enabled ? 0 : 1)
  useLayoutEffect(() => {
    progress.set(enabled ? withSpring(1, { damping: 24, stiffness: 310, mass: 0.7, overshootClamping: true, reduceMotion: ReduceMotion.System }) : 1)
    contentAlpha.set(enabled ? withTiming(1, { duration: 180, reduceMotion: ReduceMotion.System }) : 1)
  }, [enabled, progress, contentAlpha])
  const frame = useAnimatedStyle(() => {
    const p = progress.get()
    return { transformOrigin: '100% 0%', transform: [{ scaleX: 0.14 + 0.86 * p }, { scaleY: 0.08 + 0.92 * p }] }
  })
  const copy = useAnimatedStyle(() => ({ opacity: contentAlpha.get() }))
  return <View ref={node} collapsable={false} testID="cof-task-form" style={inlineStyles.wrap} onLayout={() => {
    if (!notified.current && node.current) { notified.current = true; onLayout?.(node.current) }
  }}>
    <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, inlineStyles.material, { backgroundColor: palette.surface }, frame]} />
    <Animated.View style={[inlineStyles.content, copy]}>
      <View style={inlineStyles.titleRow}>{icon}<Text accessibilityRole="header" style={[inlineStyles.title, { color: palette.text }]}>{title}</Text></View>
      {children}
      {footer}
    </Animated.View>
  </View>
}
const inlineStyles = StyleSheet.create({
  wrap: { position: 'relative', borderRadius: radius.card - space[3] },
  material: { borderRadius: radius.card - space[3] },
  content: { padding: space[3], gap: space[3] },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: space[2] },
  title: { flex: 1, minWidth: 0, fontSize: textType.md, fontWeight: weight.semibold },
})

const createStyles = (palette: Palette) => StyleSheet.create({
  fieldGroup: { gap: space[1] },
  fieldLabel: { color: palette.textSecondary, fontSize: textType.xs, fontWeight: weight.medium, paddingHorizontal: space[1] },
  selectGroup: { gap: space[1] },
  select: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 48, borderRadius: EDITOR_CONTROL_RADIUS,
    borderWidth: 1, borderColor: palette.uiBorder, backgroundColor: palette.surface2, paddingHorizontal: space[3] },
  selectText: { flex: 1, fontSize: textType.md, color: palette.text },
  options: { borderRadius: EDITOR_CONTROL_RADIUS, padding: space[1], backgroundColor: palette.surface2 },
  option: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: space[2], borderRadius: editorInnerRadius(space[1]), paddingHorizontal: space[3] },
  tagGroup: { gap: space[2] },
  tags: { flexDirection: 'row', flexWrap: 'wrap', gap: space[2] },
  chosenTag: { maxWidth: '100%', minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: space[2], borderRadius: radius.pill,
    backgroundColor: palette.surface2, paddingHorizontal: space[3] },
  availableTag: { maxWidth: '100%', minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: space[2], borderRadius: radius.pill,
    paddingHorizontal: space[3] },
  addTag: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: space[2], borderRadius: radius.pill,
    borderWidth: 1, borderColor: palette.uiBorder, paddingHorizontal: space[3] },
  tagDot: { width: 12, height: 12, borderRadius: 6 },
  tagName: { flexShrink: 1, color: palette.text, fontSize: textType.sm, fontWeight: weight.medium },
  helper: { color: palette.textMuted, fontSize: textType.xs },
  switchRow: { minHeight: 48, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space[2], borderRadius: EDITOR_CONTROL_RADIUS, paddingHorizontal: space[3], backgroundColor: palette.surface2 },
  switchLabel: { flex: 1, color: palette.text, fontSize: textType.md },
  error: { color: palette.danger, fontSize: textType.sm },
})
