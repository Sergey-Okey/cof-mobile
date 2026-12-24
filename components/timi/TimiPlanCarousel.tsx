import { useLayoutEffect, useRef, useState, type ComponentRef } from 'react'
import { ScrollView, StyleSheet, Text, View, type NativeScrollEvent, type NativeSyntheticEvent } from 'react-native'
import { useReducedMotion } from 'react-native-reanimated'
import ChevronLeft from 'lucide-react-native/icons/chevron-left'
import ChevronRight from 'lucide-react-native/icons/chevron-right'
import { LiquidButton } from '@/components/ui/LiquidButton'
import { radius, space, type, weight } from '@/constants/theme'
import { useTheme } from '@/lib/theme'
import { useSettings } from '@/lib/settings'
import { carouselGeometry, carouselIndexAt, clampCarouselIndex } from '@/lib/timiPlanCarousel'
import type { TimiWidgetItem } from '@/lib/timi'
import { timiIcon } from './timiIcons'
import { TimiWidgetElement } from './TimiWidgetSurface'
import { colorMix } from './timiTheme'

// Monogram 1465563938: keep an ordered card centered, show adjacent cards
// peeking, and expose an explicit navigation indicator, not completion status.
export function TimiPlanCarousel({ items }: { items: TimiWidgetItem[] }) {
  const { palette, accent } = useTheme()
  const { settings } = useSettings()
  const reduceMotion = useReducedMotion()
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null)
  const [width, setWidth] = useState(0)
  const [selected, setSelected] = useState(0)
  const selectedRef = useRef(0)
  const targetRef = useRef<number | null>(null)
  const { inset, cardWidth, interval } = carouselGeometry(width, space[2], space[6])

  const mark = (index: number) => {
    const next = clampCarouselIndex(index, items.length)
    selectedRef.current = next
    setSelected(current => current === next ? current : next)
    return next
  }

  useLayoutEffect(() => {
    const next = clampCarouselIndex(selectedRef.current, items.length)
    selectedRef.current = next
    targetRef.current = null
    setSelected(current => current === next ? current : next)
    if (!width) return
    const frame = requestAnimationFrame(() => scroll.current?.scrollTo({ x: next * interval, animated: false }))
    return () => cancelAnimationFrame(frame)
  }, [width, interval, items.length])

  const go = (delta: number) => {
    const next = mark(selectedRef.current + delta)
    targetRef.current = next
    scroll.current?.scrollTo({ x: next * interval, animated: settings.animationsEnabled && !reduceMotion })
  }
  const onScroll = ({ nativeEvent }: NativeSyntheticEvent<NativeScrollEvent>) => {
    const index = carouselIndexAt(nativeEvent.contentOffset.x, interval, items.length)
    if (targetRef.current !== null && index !== targetRef.current) return
    targetRef.current = null
    mark(index)
  }

  return <View style={styles.root} testID="timi-plan-carousel" onLayout={({ nativeEvent }) => setWidth(Math.floor(nativeEvent.layout.width))}>
    <View style={styles.controls}>
      <LiquidButton surface="plain" accessibilityRole="button" accessibilityLabel="Предыдущая карточка" disabled={selected <= 0}
        accessibilityState={{ disabled: selected <= 0 }} onPress={() => go(-1)} style={styles.button}>
        <ChevronLeft size={20} color={selected <= 0 ? palette.textMuted : palette.text} />
      </LiquidButton>
      <View style={styles.indicator} accessible accessibilityRole="adjustable" accessibilityLabel="Карточки плана"
        accessibilityValue={{ min: 1, max: items.length, now: selected + 1, text: (selected + 1) + ' из ' + items.length }}
        accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]} onAccessibilityAction={({ nativeEvent }) => {
          if (nativeEvent.actionName === 'increment') go(1)
          if (nativeEvent.actionName === 'decrement') go(-1)
        }}>
        <Text style={[styles.count, { color: palette.textSecondary }]}>Карточка {selected + 1} из {items.length}</Text>
        <View style={styles.track} importantForAccessibility="no-hide-descendants">
          {items.map((_, index) => <View key={index} style={[styles.segment, {
            flex: index === selected ? 2 : 1,
            backgroundColor: index === selected ? colorMix(accent, palette.text, 55) : palette.surface3,
          }]} />)}
        </View>
      </View>
      <LiquidButton surface="plain" accessibilityRole="button" accessibilityLabel="Следующая карточка" disabled={selected >= items.length - 1}
        accessibilityState={{ disabled: selected >= items.length - 1 }} onPress={() => go(1)} style={styles.button}>
        <ChevronRight size={20} color={selected >= items.length - 1 ? palette.textMuted : palette.text} />
      </LiquidButton>
    </View>
    {width > 0 && <ScrollView ref={scroll} horizontal nestedScrollEnabled
      testID="timi-plan-carousel-scroll" showsHorizontalScrollIndicator={false} snapToInterval={interval}
      decelerationRate="fast" scrollEventThrottle={32} onScrollBeginDrag={() => { targetRef.current = null }}
      onScroll={onScroll} onMomentumScrollEnd={({ nativeEvent }) => {
        targetRef.current = null
        mark(carouselIndexAt(nativeEvent.contentOffset.x, interval, items.length))
      }}
      contentContainerStyle={[styles.trackContent, { paddingHorizontal: inset }]} showsVerticalScrollIndicator={false}>
      {items.map((item, index) => {
        const Icon = timiIcon(item.icon)
        return <View key={index} style={{ width: cardWidth }} accessibilityElementsHidden={index !== selected}
          importantForAccessibility={index === selected ? 'auto' : 'no-hide-descendants'}>
          <TimiWidgetElement testID="timi-plan-carousel-card" style={[styles.card, { backgroundColor: palette.surface2 }]}>
            <View style={[styles.icon, { backgroundColor: colorMix(accent, palette.surface3, 10) }]}>
              <Icon size={20} color={palette.textSecondary} />
            </View>
            <Text style={[styles.title, { color: palette.text }]}>{item.label}</Text>
            {!!item.value && <Text style={[styles.value, { color: palette.text }]}>{item.value}</Text>}
            {!!item.hint && <Text style={[styles.hint, { color: palette.textSecondary }]}>{item.hint}</Text>}
          </TimiWidgetElement>
        </View>
      })}
    </ScrollView>}
  </View>
}

const styles = StyleSheet.create({
  root: { minWidth: 0, alignSelf: 'stretch', gap: space[2] },
  controls: { flexDirection: 'row', alignItems: 'center', gap: space[2] },
  button: { width: space[11], height: space[11], borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center' },
  indicator: { flex: 1, minWidth: 0, gap: space[1] },
  count: { fontSize: type.xs, fontWeight: weight.medium, textAlign: 'center', fontVariant: ['tabular-nums'] },
  track: { flexDirection: 'row', gap: space[1], maxWidth: 180, width: '100%', alignSelf: 'center' },
  segment: { height: space[1], borderRadius: radius.pill },
  trackContent: { gap: space[2], alignItems: 'stretch' },
  card: { minHeight: 116, flex: 1, padding: space[3], gap: space[2], borderRadius: radius.md },
  icon: { width: space[9], height: space[9], borderRadius: radius.sm, alignItems: 'center', justifyContent: 'center' },
  title: { fontSize: type.md, lineHeight: 22, fontWeight: weight.semibold },
  value: { fontSize: type.sm, lineHeight: 20, fontWeight: weight.medium },
  hint: { fontSize: type.sm, lineHeight: 21 },
})