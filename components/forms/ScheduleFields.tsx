import { useState } from 'react'
import { Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native'
import CalendarDays from 'lucide-react-native/icons/calendar-days'
import Clock from 'lucide-react-native/icons/clock'
import ChevronLeft from 'lucide-react-native/icons/chevron-left'
import ChevronRight from 'lucide-react-native/icons/chevron-right'
import X from 'lucide-react-native/icons/x'
import { space, type, weight } from '@/constants/theme'
import { EDITOR_CONTROL_RADIUS, editorInnerRadius } from './editorMetrics'
import { buildMonthMatrix, dateFromKey, formatMonthRu, getDateKey, isDateKey, WEEKDAYS_RU } from '@/lib/calendar'
import { useTheme } from '@/lib/theme'
import { colorMix, inkFor } from '@/components/timi/timiTheme'
import { EditorField } from './EditorControls'
import { compactEditorDate, formatEditorTimeInput, isEditorTime } from './editorFormRules'

export type SchedulePicker = 'date' | 'time' | null
type Props = { date: string; time: string; showTime: boolean; onDate: (date: string) => void; onTime: (time: string) => void; disabled?: boolean; expanded?: SchedulePicker; onExpandedChange?: (value: SchedulePicker) => void; onInputFocus?: () => void }
/** Native, compact schedule fields corresponding to web EditorSchedule.vue. */
export function ScheduleFields({ date, time, showTime, onDate, onTime, disabled, expanded: controlledExpanded, onExpandedChange, onInputFocus }: Props) {
  const { palette, accent } = useTheme()
  const { width } = useWindowDimensions()
  const [localExpanded, setLocalExpanded] = useState<SchedulePicker>(null)
  const expanded = controlledExpanded === undefined ? localExpanded : controlledExpanded
  const setExpanded = (value: SchedulePicker) => {
    if (controlledExpanded === undefined) setLocalExpanded(value)
    onExpandedChange?.(value)
  }
  const [today] = useState(() => getDateKey(new Date()))
  const [month, setMonth] = useState(() => dateFromKey(isDateKey(date) ? date : today))
  const matrix = buildMonthMatrix(month.getFullYear(), month.getMonth(), 1, today)
  const toggle = (kind: 'date' | 'time') => {
    if (kind === 'date' && expanded !== 'date') setMonth(dateFromKey(isDateKey(date) ? date : today))
    setExpanded(expanded === kind ? null : kind)
  }
  const shift = (delta: number) => setMonth(new Date(month.getFullYear(), month.getMonth() + delta, 1))
  const validTime = isEditorTime(time)
  return <View style={styles.stack}>
    <View style={[styles.fields, width < 360 && styles.fieldsNarrow]}>
      <Pressable accessibilityRole="button" accessibilityLabel="Дата" accessibilityState={{ expanded: expanded === 'date', disabled }}
        disabled={disabled} onPress={() => toggle('date')}
        style={[styles.field, { backgroundColor: palette.surface2, borderColor: expanded === 'date' ? accent : palette.uiBorder }]}>
        <CalendarDays size={18} color={palette.textSecondary} />
        <Text numberOfLines={1} style={[styles.value, { color: date ? palette.text : palette.textMuted }]}>{compactEditorDate(date)}</Text>
      </Pressable>
      {showTime && <View style={[styles.field, { backgroundColor: palette.surface2, borderColor: expanded === 'time' ? accent : palette.uiBorder }]}>
        <Pressable accessibilityRole="button" accessibilityLabel="Время" accessibilityState={{ expanded: expanded === 'time', disabled }}
          disabled={disabled} onPress={() => toggle('time')} style={styles.timeTrigger}>
          <Clock size={18} color={palette.textSecondary} />
          <Text numberOfLines={1} style={[styles.value, { color: time ? palette.text : palette.textMuted }]}>{time || 'Время'}</Text>
        </Pressable>
        {!!time && <Pressable accessibilityRole="button" accessibilityLabel="Очистить время" disabled={disabled}
          onPress={() => onTime('')} style={styles.iconButton}><X size={16} color={palette.textSecondary} /></Pressable>}
      </View>}
    </View>
    {expanded === 'date' && <View style={[styles.picker, { backgroundColor: palette.surface2, borderColor: palette.uiBorder }]}>
      <View style={styles.monthHeader}>
        <Pressable accessibilityRole="button" accessibilityLabel="Предыдущий месяц" disabled={disabled} onPress={() => shift(-1)} style={styles.iconButton}><ChevronLeft size={20} color={palette.text} /></Pressable>
        <Text style={[styles.monthTitle, { color: palette.text }]}>{formatMonthRu(month)}</Text>
        <Pressable accessibilityRole="button" accessibilityLabel="Следующий месяц" disabled={disabled} onPress={() => shift(1)} style={styles.iconButton}><ChevronRight size={20} color={palette.text} /></Pressable>
      </View>
      <View style={styles.week}>{WEEKDAYS_RU.map(day => <Text key={day} style={[styles.weekday, { color: palette.textMuted }]}>{day}</Text>)}</View>
      {matrix.map((week, row) => <View style={styles.week} key={row}>{week.map(day => {
        const selected = date === day.key
        return <Pressable key={day.key} accessibilityRole="button" accessibilityLabel={compactEditorDate(day.key)} accessibilityState={{ selected }}
          disabled={disabled} onPress={() => { onDate(day.key); setExpanded(null) }}
          style={[styles.day, selected && { backgroundColor: accent }, day.isToday && !selected && { backgroundColor: colorMix(accent, palette.surface2, 14), borderWidth: StyleSheet.hairlineWidth, borderColor: accent }]}>
          <Text style={{ color: selected ? inkFor(accent) : day.inMonth ? palette.text : palette.textMuted, fontSize: type.sm }}>{day.day}</Text>
        </Pressable>
      })}</View>)}
      <View style={styles.monthHeader}>
        <Pressable accessibilityRole="button" disabled={disabled} onPress={() => { onDate(''); setExpanded(null) }} style={styles.textButton}><Text style={{ color: palette.textSecondary }}>Очистить</Text></Pressable>
        <Pressable accessibilityRole="button" disabled={disabled} onPress={() => { onDate(today); setExpanded(null) }} style={styles.textButton}><Text style={{ color: palette.text }}>Сегодня</Text></Pressable>
      </View>
    </View>}
    {showTime && expanded === 'time' && <View style={[styles.picker, { backgroundColor: palette.surface2, borderColor: palette.uiBorder }]}>
      <EditorField value={time} onChangeText={(text) => {
        const next = formatEditorTimeInput(text)
        onTime(next)
      }} placeholder="ЧЧ:ММ" accessibilityLabel="Время (ЧЧ:ММ)" keyboardType="number-pad" maxLength={5} editable={!disabled}
        onFocus={onInputFocus} invalid={!!time && time.length === 5 && !validTime} />
      <View style={styles.monthHeader}>
        <Pressable accessibilityRole="button" disabled={disabled} onPress={() => { onTime(''); setExpanded(null) }} style={styles.textButton}><Text style={{ color: palette.textSecondary }}>Без времени</Text></Pressable>
        <Pressable accessibilityRole="button" disabled={disabled || (!!time && !validTime)} onPress={() => setExpanded(null)} style={styles.textButton}><Text style={{ color: validTime || !time ? palette.text : palette.textMuted }}>Готово</Text></Pressable>
      </View>
    </View>}
  </View>
}
const styles = StyleSheet.create({
  stack: { gap: space[2] }, fields: { flexDirection: 'row', gap: space[3] }, fieldsNarrow: { flexDirection: 'column' },
  field: { flex: 1, minWidth: 0, minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: space[2], paddingHorizontal: space[3], borderRadius: EDITOR_CONTROL_RADIUS, borderWidth: 1 },
  timeTrigger: { flex: 1, minHeight: 48, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: space[2] },
  value: { flex: 1, minWidth: 0, fontSize: type.sm, fontVariant: ['tabular-nums'] },
  picker: { padding: space[2], gap: space[1], borderRadius: EDITOR_CONTROL_RADIUS },
  monthHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space[2] },
  monthTitle: { fontSize: type.md, fontWeight: weight.semibold, textAlign: 'center' },
  iconButton: { width: 36, height: 44, alignItems: 'center', justifyContent: 'center' },
  textButton: { minHeight: 44, paddingHorizontal: space[3], justifyContent: 'center' },
  week: { flexDirection: 'row' },
  weekday: { flex: 1, textAlign: 'center', fontSize: type.xs, paddingVertical: space[1] },
  day: { flex: 1, minWidth: 0, minHeight: 40, alignItems: 'center', justifyContent: 'center', borderRadius: editorInnerRadius(space[2]) },
})
