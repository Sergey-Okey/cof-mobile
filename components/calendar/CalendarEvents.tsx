import { Alert } from '@/lib/alert'
import { useState } from 'react'
import { Pressable, StyleSheet, Text, View } from 'react-native'
import Pencil from 'lucide-react-native/icons/pencil'
import Trash2 from 'lucide-react-native/icons/trash-2'
import ChevronDown from 'lucide-react-native/icons/chevron-down'
import CalendarDays from 'lucide-react-native/icons/calendar-days'
import { CalendarAgendaSection } from './CalendarAgendaSection'
import { EditorSheet } from '@/components/forms/EditorSheet'
import { EditorActions, EditorField } from '@/components/forms/EditorControls'
import { ScheduleFields } from '@/components/forms/ScheduleFields'
import { isEditorTime } from '@/components/forms/editorFormRules'
import { radius, space, type, weight } from '@/constants/theme'
import { isDateKey } from '@/lib/calendar'
import { newId } from '@/lib/product'
import { useTheme } from '@/lib/theme'
import type { CalendarEvent } from '@/lib/types'
import { useWorkspace } from '@/lib/workspace'

type Props = { dateKey: string; onSelect: (date: string) => void }

export function CalendarEvents({ dateKey, onSelect, events }: Props & { events: CalendarEvent[] }) {
  const { palette } = useTheme()
  const { applyPatch } = useWorkspace()
  const [editing, setEditing] = useState<CalendarEvent | 'new' | null>(null)
  const [expanded, setExpanded] = useState<{ id: string; date: string } | null>(null)
  const [deleting, setDeleting] = useState<string | null>(null)
  const day = events.filter((event) => event.dateKey === dateKey)
    .sort((a, b) => (a.time || '24:00').localeCompare(b.time || '24:00'))
  const askDelete = (event: CalendarEvent) => {
    if (deleting) return
    Alert.alert('Удалить событие?', event.title, [
      { text: 'Отмена', style: 'cancel' },
      { text: 'Удалить', style: 'destructive', onPress: () => {
        setDeleting(event.id)
        void applyPatch(current => {
          const slice = current.calendarEvents ?? {}
          return { ...current, calendarEvents: { ...slice, events: (slice.events ?? []).filter(item => item.id !== event.id) } }
        }).then(() => setExpanded(null)).catch(() => Alert.alert('Событие', 'Не удалось удалить событие')).finally(() => setDeleting(null))
      } },
    ])
  }
  return <>
    <CalendarAgendaSection title="События" order={3} actionLabel="Добавить событие" onAction={() => setEditing('new')}>
      {!day.length && <Text style={{ color: palette.textSecondary }}>Событий нет</Text>}
      {day.map((event, index) => {
        const open = expanded?.id === event.id && expanded.date === dateKey
        return <View key={event.id} style={[styles.item, index > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: palette.uiBorder }]}>
          <View style={styles.row}>
            <Pressable accessibilityRole="button" accessibilityLabel={'Изменить событие «' + event.title + '»'} style={[styles.flex, styles.row]}
              disabled={!!deleting} onPress={() => setEditing(event)}>
              <View style={styles.timeWrap}><Text style={[styles.time, { color: palette.textSecondary }]}>{event.time || 'Весь день'}</Text><View style={[styles.timeDot, { backgroundColor: palette.accent }]} /></View>
              <Text style={[styles.flex, { fontSize: type.md, color: palette.text }]} numberOfLines={1} ellipsizeMode="tail">{event.title}</Text>
            </Pressable>
            <Pressable accessibilityRole="button" accessibilityLabel={(open ? 'Свернуть' : 'Показать') + ' сведения о событии'} accessibilityState={{ expanded: open }}
              disabled={!!deleting} onPress={() => setExpanded(open ? null : { id: event.id, date: dateKey })} style={styles.icon}>
              <ChevronDown size={16} color={palette.textSecondary} style={{ transform: [{ rotate: open ? '180deg' : '0deg' }] }} />
            </Pressable>
          </View>
          {open && <View style={styles.row}>
            <Pressable accessibilityRole="button" disabled={!!deleting} onPress={() => setEditing(event)} style={[styles.action, { backgroundColor: palette.surface2 }]}>
              <Pencil size={16} color={palette.textSecondary} /><Text style={[styles.actionText, { color: palette.text }]}>Изменить</Text>
            </Pressable>
            <Pressable accessibilityRole="button" disabled={!!deleting} onPress={() => askDelete(event)} style={[styles.action, { backgroundColor: palette.surface2 }]}>
              <Trash2 size={16} color={palette.danger} /><Text style={[styles.actionText, { color: palette.danger }]}>Удалить</Text>
            </Pressable>
          </View>}
        </View>
      })}
    </CalendarAgendaSection>
    {editing && <EventEditor event={editing === 'new' ? undefined : editing} dateKey={dateKey} onSelect={onSelect} onClose={() => setEditing(null)} />}
  </>
}

function EventEditor({ event, dateKey, onSelect, onClose }: Props & { event?: CalendarEvent; onClose: () => void }) {
  const { palette } = useTheme()
  const { applyPatch } = useWorkspace()
  const [title, setTitle] = useState(event?.title ?? '')
  const [date, setDate] = useState(event?.dateKey ?? dateKey)
  const [time, setTime] = useState(event?.time ?? '')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  async function save() {
    if (busy) return
    if (!title.trim()) { setError('Укажите название события'); return }
    if (!isDateKey(date)) { setError('Выберите дату'); return }
    if (time && !isEditorTime(time)) { setError('Укажите время от 00:00 до 23:59'); return }
    const now = Date.now()
    const next: CalendarEvent = {
      ...event, id: event?.id ?? newId('event'), createdAt: event?.createdAt ?? now,
      title: title.trim(), dateKey: date, time: time || undefined, updatedAt: now,
    }
    setBusy(true); setError('')
    try {
      await applyPatch(current => {
        const slice = current.calendarEvents ?? {}
        const events = (slice.events ?? []).filter(item => item.id !== next.id)
        return { ...current, calendarEvents: { ...slice, events: [...events, next] } }
      })
      onSelect(date)
      onClose()
    } catch { setError('Изменения не сохранены. Проверьте соединение и повторите.'); setBusy(false) }
  }
  return <EditorSheet testID="cof-calendar-form" formHeight={430} title={event ? 'Изменить событие' : 'Новое событие'}
    icon={<CalendarDays size={18} color={palette.textSecondary} />} busy={busy} onClose={onClose}
    footer={<EditorActions cancel={onClose} submit={() => void save()} busy={busy} disabled={!title.trim() || !date} title="Сохранить" />}>
    <View style={styles.fieldGroup}>
      <Text style={[styles.fieldLabel, { color: palette.textSecondary }]}>Название</Text>
      <EditorField value={title} onChangeText={setTitle} placeholder="Название события" accessibilityLabel="Название события"
        maxLength={160} editable={!busy} autoCapitalize="sentences" />
    </View>
    <View style={styles.fieldGroup}>
      <Text style={[styles.fieldLabel, { color: palette.textSecondary }]}>Дата и время</Text>
      <ScheduleFields date={date} time={time} showTime onDate={setDate} onTime={setTime} disabled={busy} />
    </View>
    {!!time && <Text style={[styles.hint, { color: palette.textSecondary }]}>При включённых уведомлениях напомним за 15 минут и в момент начала.</Text>}
    {!!error && <Text accessibilityRole="alert" style={{ color: palette.danger }}>{error}</Text>}
  </EditorSheet>
}
const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  row: { flexDirection: 'row', alignItems: 'center', gap: space[2] },
  item: { minHeight: 48, paddingVertical: space[1], gap: space[1] },
  timeWrap: { minWidth: 72, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space[1], flexShrink: 0 },
  time: { fontSize: type.sm, fontVariant: ['tabular-nums'] },
  timeDot: { width: 4, height: 4, borderRadius: radius.pill },
  icon: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center', borderRadius: radius.pill },
  action: { flex: 1, minWidth: 0, minHeight: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: space[2], borderRadius: radius.xs, paddingHorizontal: space[2] },
  actionText: { fontSize: type.sm, fontWeight: weight.medium },
  fieldGroup: { gap: space[1] },
  fieldLabel: { fontSize: type.xs, fontWeight: weight.medium, paddingHorizontal: space[1] },
  hint: { fontSize: type.xs, lineHeight: 18 },
})
