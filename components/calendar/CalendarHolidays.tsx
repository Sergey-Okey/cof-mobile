import { useEffect, useState } from 'react'
import { StyleSheet, Text, View } from 'react-native'
import { CalendarAgendaSection } from './CalendarAgendaSection'
import { LiquidButton } from '@/components/ui/LiquidButton'
import { API_URL } from '@/lib/api'
import { useSession } from '@/lib/session'
import { useTheme } from '@/lib/theme'
import { radius, space, type, weight } from '@/constants/theme'
import { getDateKey } from '@/lib/calendar'
import { plural } from '@/lib/product'

type Holiday = { month: number; day: number; title: string }
type Response = { countries: string[]; holidays: Holiday[] }
type HolidayState = { year: number; current: Holiday[]; next: Holiday[]; error: boolean; local?: boolean }

async function fetchHolidays(year: number, signal: AbortSignal, country?: string): Promise<Response> {
  const response = await fetch(API_URL + '/api/calendar/holidays?year=' + year +
    (country ? '&country=' + encodeURIComponent(country) : ''), { signal })
  if (!response.ok) throw new Error('Holiday request failed')
  const result = await response.json() as Response
  if (!Array.isArray(result.countries) || !Array.isArray(result.holidays)) throw new Error('Invalid holidays')
  return result
}

export function useCalendarHolidays(year: number) {
  const { devMode } = useSession()
  const [state, setState] = useState<HolidayState>()
  const [attempt, setAttempt] = useState(0)
  useEffect(() => {
    if (devMode) return
    const controller = new AbortController()
    const { signal } = controller
    let active = true
    const timeout = setTimeout(() => controller.abort(), 15000)
    async function load() {
      try {
        const supported = await fetchHolidays(year, signal)
        const locale = Intl.DateTimeFormat().resolvedOptions().locale
        const region = locale.split('-').find((part, index) => index > 0 && /^[A-Z]{2}$/.test(part))
        const country = region && supported.countries.includes(region) ? region
          : supported.countries.includes('RU') ? 'RU' : supported.countries[0]
        if (!country) throw new Error('No supported holiday country')
        const [current, next] = await Promise.all([
          fetchHolidays(year, signal, country),
          year < 9999 ? fetchHolidays(year + 1, signal, country) : Promise.resolve({ holidays: [] }),
        ])
        if (!signal.aborted) setState({ year, current: current.holidays, next: next.holidays, error: false })
      } catch {
        if (active) setState({ year, current: [], next: [], error: true })
      } finally { clearTimeout(timeout) }
    }
    void load()
    return () => { active = false; clearTimeout(timeout); controller.abort() }
  }, [year, attempt, devMode])
  const active: HolidayState | undefined = devMode
    ? { year, current: [{ month: 11, day: 24, title: 'Dev · тестовая дата' }], next: [{ month: 0, day: 1, title: 'Dev · тестовая дата' }], error: false, local: true }
    : state?.year === year ? state : undefined
  const holidayDates = new Set((active?.current ?? []).map(holiday => getDateKey(new Date(year, holiday.month, holiday.day))))
  for (const holiday of active?.next ?? []) holidayDates.add(getDateKey(new Date(year + 1, holiday.month, holiday.day)))
  return {
    active, holidayDates,
    retry: () => { setState(undefined); setAttempt(value => value + 1) },
  }
}

export function CalendarHolidays({ year, month, state, retry }: {
  year: number
  month: number
  state?: HolidayState
  retry: () => void
}) {
  const { palette } = useTheme()
  const monthItems = (state?.current ?? []).filter(holiday => holiday.month === month)
  const preview = month === 11 && !monthItems.length
  const items = (preview ? (state?.next ?? []).filter(holiday => holiday.month === 0) : monthItems).sort((a, b) => a.day - b.day)
  const visibleYear = preview ? year + 1 : year
  const ranges: { from: Holiday; to: Holiday; count: number }[] = []
  for (const item of items) {
    const last = ranges[ranges.length - 1]
    if (last && last.to.title === item.title && last.to.month === item.month && last.to.day + 1 === item.day) { last.to = item; last.count += 1 }
    else ranges.push({ from: item, to: item, count: 1 })
  }
  const monthLabel = new Date(visibleYear, preview ? 0 : month, 1)
    .toLocaleDateString('ru-RU', { month: 'long' })
  return (
    <CalendarAgendaSection title="Праздники" order={5}>
      {state?.local && <Text style={[styles.note, { color: palette.textSecondary }]}>Локальные тестовые даты, без сетевого календаря.</Text>}
      {!state && <Text style={[styles.note, { color: palette.textSecondary }]}>Загружаем официальные праздники…</Text>}
      {state?.error && <>
        <Text style={[styles.note, { color: palette.textSecondary }]} accessibilityRole="alert">Не удалось загрузить праздники.</Text>
        <LiquidButton accessibilityRole="button" onPress={retry} style={styles.retry}>
          <Text style={{ color: palette.text, fontSize: type.sm }}>Повторить</Text>
        </LiquidButton>
      </>}
      {state && !state.error && (ranges.length ? ranges.map(({ from: item, to, count }, index) => (
        <View key={item.month + ':' + item.day + ':' + item.title} style={[styles.row,
          index > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: palette.uiBorder }]}>
          <Text style={[styles.day, { color: palette.text }]}>{count === 1 ? item.day : String(item.day) + '–' + String(to.day)}</Text>
          <View style={styles.copy}>
            <Text style={[styles.name, { color: palette.text }]}>{item.title}</Text>
            <Text style={[styles.note, { color: palette.textSecondary }]}>{monthLabel}, {count === 1 ? new Date(visibleYear, item.month, item.day).toLocaleDateString('ru-RU', { weekday: 'short' }) : count + ' ' + plural(count, 'день', 'дня', 'дней')}</Text>
          </View>
        </View>
      )) : <Text style={[styles.note, { color: palette.textSecondary }]}>В выбранном месяце официальных праздников нет.</Text>)}
    </CalendarAgendaSection>
  )
}

const styles = StyleSheet.create({
  row: { minHeight: 44, flexDirection: 'row', alignItems: 'baseline', gap: space[3], paddingVertical: space[3] },
  day: { width: 48, fontWeight: weight.semibold, fontVariant: ['tabular-nums'], fontSize: type.md },
  copy: { flex: 1, minWidth: 0, gap: space[1] },
  name: { fontSize: type.md, fontWeight: weight.medium },
  note: { fontSize: type.sm, lineHeight: 20 },
  retry: { minHeight: 44, width: '100%', borderRadius: radius.sm, alignItems: 'center', justifyContent: 'center' },
})
