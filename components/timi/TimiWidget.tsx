import { useRef, useState } from 'react'
import { ActivityIndicator, StyleSheet, Text, View, type LayoutChangeEvent } from 'react-native'
import Check from 'lucide-react-native/dist/esm/icons/check.mjs'
import Clock from 'lucide-react-native/dist/esm/icons/clock.mjs'
import Trash2 from 'lucide-react-native/dist/esm/icons/trash-2.mjs'

import { Alert } from '@/lib/alert'
import { LiquidButton } from '@/components/ui/LiquidButton'
import { radius, space, type, weight } from '@/constants/theme'
import { useTheme } from '@/lib/theme'
import type { TimiWidget as TimiWidgetModel, TimiWidgetActionKind } from '@/lib/timi'
import { useThemedStyles, type Palette } from '@/lib/themedStyles'
import { widgetTileWidth } from '@/lib/timiWidgetLayout'
import { isTimiPlanCarousel } from '@/lib/timiPlanCarousel'
import { TimiPlanCarousel } from './TimiPlanCarousel'
import { timiIcon } from './timiIcons'
import { TimiWidgetElement, TimiWidgetSurface } from './TimiWidgetSurface'
import { colorMix } from './timiTheme'

const ACTION_ICONS: Record<TimiWidgetActionKind, typeof Check> = { complete: Check, snooze: Clock, remove: Trash2 }
const ACTION_LABELS: Record<TimiWidgetActionKind, string> = { complete: 'Выполнить', snooze: 'Отложить', remove: 'Удалить' }

// Native representation of the current mobile-web widget hierarchy:
// one matte section, left-aligned header, responsive metric/cards grid and horizontal list rows.
export function TimiWidget({ widget, embedded = false, externalTitle = false, onAction }: {
  widget: TimiWidgetModel
  embedded?: boolean
  externalTitle?: boolean
  onAction?: (index: number, action: TimiWidgetActionKind) => Promise<boolean> | void
}) {
  const { palette, accent } = useTheme()
  const styles = useThemedStyles(createStyles)
  const [gridWidth, setGridWidth] = useState(0)
  const [pendingAction, setPendingAction] = useState<string | null>(null)
  const busy = useRef(false)
  const [actionError, setActionError] = useState('')
  const perform = async (index: number, action: TimiWidgetActionKind) => {
    if (!onAction || busy.current) return
    busy.current = true
    const key = index + ':' + action
    setPendingAction(key); setActionError('')
    try { if (await onAction(index, action) === false) setActionError('Не удалось выполнить действие. Повторите попытку.') }
    catch { setActionError('Не удалось выполнить действие. Повторите попытку.') }
    finally { busy.current = false; setPendingAction(null) }
  }
  const chooseAction = (index: number, action: TimiWidgetActionKind) => {
    if (action === 'remove') Alert.alert('Удалить напоминание?', widget.items[index]?.label, [
      { text: 'Отмена', style: 'cancel' }, { text: 'Удалить', style: 'destructive', onPress: () => void perform(index, action) },
    ])
    else void perform(index, action)
  }
  const onGridLayout = ({ nativeEvent: { layout } }: LayoutChangeEvent) => setGridWidth(layout.width)
  const tileWidth = widgetTileWidth(gridWidth, widget.items.length, widget.kind === 'stats' ? 94 : 124, space[1])
  const tileSize = tileWidth === undefined ? styles.measuringTile : { width: tileWidth }
  const header = widget.title && !(embedded && externalTitle) ? (
    <Text testID="timi-generated-widget-title" accessibilityRole="header" style={styles.title}>{widget.title}</Text>
  ) : null
  const icon = (id: string | undefined, size: number) => {
    const Icon = timiIcon(id)
    return (
      <View style={[styles.iconWrap, { backgroundColor: colorMix(accent, palette.surface2, 9) }]}>
        <Icon size={size} color={palette.textSecondary} />
      </View>
    )
  }

  return (
    <TimiWidgetSurface testID="timi-generated-widget" embedded={embedded} style={[styles.card, embedded && styles.embedded]}>
      {header}
      {!!actionError && <Text accessibilityRole="alert" style={[styles.label,{color:palette.danger}]}>{actionError}</Text>}
      {widget.kind === 'stats' ? (
        <View style={styles.grid} onLayout={onGridLayout}>
          {widget.items.map((item, index) => (
            <TimiWidgetElement key={index} testID="timi-widget-stat" style={[styles.stat, tileSize]}>
              <Text style={[item.value ? styles.statValue : styles.label, styles.centerText]}>{item.value || item.label}</Text>
              {!!(item.value ? item.label : item.hint) &&
                <Text style={[styles.hint, styles.centerText]}>{item.value ? item.label : item.hint}</Text>}
            </TimiWidgetElement>
          ))}
        </View>
      ) : widget.kind === 'list' ? (
        <View style={styles.list}>
          {widget.items.map((item, index) => (
            <TimiWidgetElement key={index} bordered={false} testID="timi-widget-row" style={styles.row}>
              <View style={styles.rowMain}>
              {icon(item.icon, 16)}
              <View style={styles.copy}>
                <Text style={styles.label}>{item.label}</Text>
                {!!item.hint && <Text accessibilityLabel={item.hint} style={styles.hint}>{item.hint}</Text>}
              </View>
              {!!item.value && !item.actions?.length && <Text style={styles.rowValue}>{item.value}</Text>}
              </View>
              {!!item.actions?.length && !!onAction && (
                <View style={styles.actions}>
                  {item.actions.map(action => {
                    const ActionIcon = ACTION_ICONS[action]
                    return (
                      <LiquidButton key={action} surface="plain" feedback={action !== 'complete'}
                        accessibilityLabel={ACTION_LABELS[action]+': '+item.label} accessibilityRole="button" disabled={pendingAction !== null}
                        accessibilityState={{busy:pendingAction === index + ':' + action, disabled:pendingAction !== null}}
                        onPress={() => chooseAction(index, action)} style={styles.actionButton} hitSlop={6}>
                        {pendingAction === index + ':' + action ? <ActivityIndicator size="small" color={palette.textSecondary} /> : <ActionIcon size={16} color={action === 'remove' ? palette.danger : action === 'complete' ? palette.success : palette.textSecondary} />}
                      </LiquidButton>
                    )
                  })}
                </View>
              )}
            </TimiWidgetElement>
          ))}
        </View>
      ) : isTimiPlanCarousel(widget) ? (
        <TimiPlanCarousel items={widget.items} />
      ) : (
        <View style={styles.grid} onLayout={onGridLayout}>
          {widget.items.map((item, index) => (
            <TimiWidgetElement key={index} testID="timi-widget-card" style={[styles.cardItem, tileSize]}>
              {icon(item.icon, 18)}
              <Text style={[styles.label, styles.centerText]}>{item.label}</Text>
              {!!item.value && <Text style={[styles.value, styles.centerText]}>{item.value}</Text>}
              {!!item.hint && <Text accessibilityLabel={item.hint} style={[styles.hint, styles.centerText]}>{item.hint}</Text>}
            </TimiWidgetElement>
          ))}
        </View>
      )}
    </TimiWidgetSurface>
  )
}

const createStyles = (palette: Palette) => StyleSheet.create({
  card: { gap: space[3], padding: space[3] },
  embedded: { alignSelf: 'stretch' },
  title: { color: palette.text, fontSize: type.md, lineHeight: type.md * 1.25, fontWeight: weight.semibold, textAlign: 'left' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: space[1] },
  measuringTile: { flexBasis: '45%', flexGrow: 1 },
  stat: { alignItems: 'center', justifyContent: 'center', gap: space[2], padding: space[2], backgroundColor: palette.surface2 },
  statValue: { color: palette.text, fontSize: type.xl, fontWeight: weight.semibold, lineHeight: type.xl * 1.25, fontVariant: ['tabular-nums'] },
  list: { gap: space[1] },
  row: { minWidth: 0, gap: space[2], padding: space[2], backgroundColor: palette.surface2 },
  rowMain: { flexDirection:'row', alignItems:'center', gap:space[2], minWidth:0 },
  iconWrap: { width: space[8], height: space[8], borderRadius: radius.sm, alignItems: 'center', justifyContent: 'center', flexShrink: 0 },
  copy: { flexGrow: 1, flexShrink: 1, flexBasis: 64, minWidth: 0, gap: space[1] },
  label: { fontSize: type.sm, lineHeight: type.sm * 1.5, fontWeight: weight.medium, color: palette.text },
  hint: { color: palette.textSecondary, fontSize: type.xs, lineHeight: type.xs * 1.5 },
  value: { color: palette.text, fontSize: type.sm, fontWeight: weight.semibold, lineHeight: type.sm * 1.5 },
  rowValue: { color: palette.text, fontSize: type.sm, fontWeight: weight.semibold, lineHeight: type.sm * 1.5, flexShrink: 1, maxWidth: '34%' },
  actions: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent:'flex-end', gap: space[1] },
  actionButton: { width: space[11], height: space[11], borderRadius: radius.pill, backgroundColor: palette.surface3, alignItems: 'center', justifyContent: 'center' },
  cardItem: { alignItems: 'center', justifyContent: 'center', gap: space[1], padding: space[2], backgroundColor: palette.surface2 },
  centerText: { textAlign: 'center' },
})
