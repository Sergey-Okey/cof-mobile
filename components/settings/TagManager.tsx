import { Alert } from '@/lib/alert'
import { useMemo, useState } from 'react'
import { StyleSheet, Text, View } from 'react-native'
import Plus from 'lucide-react-native/dist/esm/icons/plus.mjs'
import Pencil from 'lucide-react-native/dist/esm/icons/pencil.mjs'
import Trash2 from 'lucide-react-native/dist/esm/icons/trash-2.mjs'

import { LiquidButton } from '@/components/ui/LiquidButton'
import TagIcon from 'lucide-react-native/icons/tag'
import { EditorSheet } from '@/components/forms/EditorSheet'
import { EditorActions, EditorField } from '@/components/forms/EditorControls'
import { TagColorFields } from '@/components/forms/TagColorFields'
import { radius, space, type, weight } from '@/constants/theme'
import { useSettings } from '@/lib/settings'
import { addTag, deleteTag, findTagByName, tagUsage, updateTag } from '@/lib/tags'
import { useTheme } from '@/lib/theme'
import type { Tag } from '@/lib/types'
import { useWorkspace } from '@/lib/workspace'

export function TagManager() {
  const { data, applyPatch } = useWorkspace()
  const { settings } = useSettings()
  const { palette, accent } = useTheme()
  const [editor, setEditor] = useState<Tag | 'new' | null>(null)
  const [busy, setBusy] = useState(false)
  const tags = useMemo(() => data?.tags?.tags ?? [], [data])
  const tasks = useMemo(() => data?.tasks?.tasks ?? [], [data])
  const sortedTags = useMemo(() => [...tags].sort((a, b) => (a.order ?? 0) - (b.order ?? 0)), [tags])

  const remove = (tag: Tag) => {
    const usage = tagUsage(tasks, tag.id)
    const message = usage ? `Удалить тег «${tag.name}» и отвязать его от ${usage} элементов?` : `Удалить тег «${tag.name}»?`
    const run = async () => {
      setBusy(true)
      try { await applyPatch(current => deleteTag(current, tag.id)) }
      catch { Alert.alert('Теги', 'Не удалось удалить тег') }
      finally { setBusy(false) }
    }
    if (!settings.confirmDangerActions) void run()
    else Alert.alert('Удаление тега', message, [
      { text: 'Отмена', style: 'cancel' },
      { text: 'Удалить', style: 'destructive', onPress: () => void run() },
    ])
  }
  return (
    <View style={styles.wrap}>
      <View style={styles.toolbar}>
        <View style={[styles.count, { backgroundColor: palette.surface2 }]}><Text style={[styles.meta, { color: palette.textSecondary }]}>{tags.length} тегов</Text></View>
        <LiquidButton accessibilityRole="button" disabled={busy} surface="plain" style={[styles.create, { backgroundColor: palette.text }]} onPress={() => setEditor('new')}>
          <Plus size={16} color={palette.background} /><Text style={[styles.buttonText, { color: palette.background }]}>Новый тег</Text>
        </LiquidButton>
      </View>
      <View>
        {sortedTags.map((tag, index) => (
          <View key={tag.id} style={[styles.row, index > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: palette.uiBorder }]}>
            <View style={[styles.marker, { backgroundColor: tag.color === 'var(--accent)' ? accent : tag.color || accent }]} />
            <Text style={[styles.name, { color: palette.text }]} numberOfLines={1}>{tag.name}</Text>
            <View accessible accessibilityLabel={'Связано элементов: ' + tagUsage(tasks, tag.id)} style={[styles.count, { backgroundColor: palette.surface2 }]}>
              <Text style={[styles.meta, { color: palette.textSecondary }]}>{tagUsage(tasks, tag.id)}</Text>
            </View>
            <LiquidButton surface="plain" accessibilityLabel={'Редактировать тег «' + tag.name + '»'} accessibilityRole="button" disabled={busy}
              onPress={() => setEditor(tag)} style={styles.iconButton}><Pencil size={16} color={palette.textSecondary} /></LiquidButton>
            <LiquidButton surface="plain" accessibilityLabel={'Удалить тег «' + tag.name + '»'} accessibilityRole="button" disabled={busy}
              onPress={() => remove(tag)} style={styles.iconButton}><Trash2 size={16} color={palette.danger} /></LiquidButton>
          </View>
        ))}
        {!tags.length && <Text style={[styles.empty, { color: palette.textSecondary }]}>Нет тегов</Text>}
      </View>
      {editor && <TagEditor key={editor === 'new' ? 'new' : editor.id} editing={editor === 'new' ? undefined : editor}
        tags={tags} onClose={() => setEditor(null)} onSave={async (name, color) => {
          await applyPatch(current => editor === 'new' ? addTag(current, { name, color }).draft : updateTag(current, editor.id, { name, color }))
          setEditor(null)
        }} />}
    </View>
  )
}
function TagEditor({ editing, tags, onClose, onSave }: {
  editing?: Tag; tags: Tag[]; onClose: () => void; onSave: (name: string, color: string) => Promise<void>
}) {
  const { palette, accent } = useTheme()
  const [name, setName] = useState(editing?.name ?? '')
  const [color, setColor] = useState(editing?.color === 'var(--accent)' ? accent : editing?.color || accent)
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const duplicate = findTagByName(tags, name, editing?.branchId ?? '')
  const nameError = name.trim() && duplicate && duplicate.id !== editing?.id ? 'Тег с таким названием уже есть' : ''
  const submit = async () => {
    if (!name.trim() || nameError || saving) return
    setSaving(true); setError('')
    try { await onSave(name.trim(), color) }
    catch { setError('Не удалось сохранить тег'); setSaving(false) }
  }
  return <EditorSheet testID="cof-tag-manager-editor" title={editing ? 'Изменить тег' : 'Новый тег'}
    icon={<TagIcon size={18} color={palette.textSecondary} />} busy={saving} onClose={onClose}
    footer={<EditorActions cancel={onClose} submit={() => void submit()} title={editing ? 'Сохранить' : 'Создать'}
      busy={saving} disabled={!name.trim() || Boolean(nameError)} />}>
    <EditorField value={name} onChangeText={value => { setName(value); setError('') }} placeholder="Название" accessibilityLabel="Название тега"
      autoCapitalize="sentences" maxLength={70} editable={!saving} invalid={Boolean(nameError)} />
    <TagColorFields color={color} onChange={setColor} disabled={saving} />
    {Boolean(nameError || error) && <Text style={[styles.meta, { color: palette.danger }]} accessibilityRole="alert">{nameError || error}</Text>}
  </EditorSheet>
}

const styles = StyleSheet.create({
  wrap: { gap: space[2] },
  toolbar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space[2] },
  create: { minHeight: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: space[2], paddingHorizontal: space[4], borderRadius: radius.pill },
  buttonText: { fontSize: type.sm, fontWeight: weight.semibold },
  count: { borderRadius: radius.pill, paddingVertical: space[1], paddingHorizontal: space[2] },
  meta: { fontSize: type.xs },
  row: { flexDirection: 'row', alignItems: 'center', gap: space[2], minHeight: 56 },
  marker: { width: 10, height: 10, borderRadius: 5 },
  name: { flex: 1, minWidth: 0, fontSize: type.md, fontWeight: weight.medium },
  iconButton: { width: 44, height: 44, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center' },
  empty: { fontSize: type.sm, textAlign: 'center', paddingVertical: space[4] },
})
