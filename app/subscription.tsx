import { Redirect, useIsFocused, useRouter } from 'expo-router'
import { useEffect, useState } from 'react'
import { Linking, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import CalendarDays from 'lucide-react-native/dist/esm/icons/calendar-days.mjs'
import Check from 'lucide-react-native/dist/esm/icons/check.mjs'
import Crown from 'lucide-react-native/dist/esm/icons/crown.mjs'
import Grid from 'lucide-react-native/dist/esm/icons/layout-grid.mjs'
import Task from 'lucide-react-native/dist/esm/icons/square-check-big.mjs'
import Chart from 'lucide-react-native/dist/esm/icons/chart-no-axes-column.mjs'
import RadioTower from 'lucide-react-native/dist/esm/icons/radio-tower.mjs'
import Palette from 'lucide-react-native/dist/esm/icons/palette.mjs'
import ImageDown from 'lucide-react-native/dist/esm/icons/image-down.mjs'

import { AuthBrandStage } from '@/components/auth/AuthBrandStage'
import { BackHeader, BACK_HEADER_HEIGHT } from '@/components/ui/BackHeader'
import { LiquidButton } from '@/components/ui/LiquidButton'
import { GlassCard } from '@/components/ui/GlassCard'
import { PageBlock } from '@/components/ui/WorkspaceMotion'
import { Screen } from '@/components/ui/Screen'
import { TimiAvatar } from '@/components/timi/TimiAvatar'
import { radius, space, type, weight } from '@/constants/theme'
import { useSession } from '@/lib/session'
import { NATIVE_SUBSCRIPTIONS_VISIBLE, SUBSCRIPTION_OFFER_END, SUBSCRIPTION_PRICE, subscriptionLabel, useSubscriptionAccess } from '@/lib/subscription'
import { useTheme } from '@/lib/theme'

const free = [{ label: 'Личные доски', Icon: Grid }, { label: 'Задачи и привычки', Icon: Task },
  { label: 'Календарь', Icon: CalendarDays }, { label: 'Аналитика', Icon: Chart }]
const premium = [{ label: 'Личный помощник Тими', Icon: TimiAvatar }, { label: 'Совместные доски', Icon: RadioTower },
  { label: 'Кастомизация', Icon: Palette }, { label: 'Экспорт досок в PNG', Icon: ImageDown }]

export default function SubscriptionScreen() {
  return NATIVE_SUBSCRIPTIONS_VISIBLE ? <SubscriptionContent /> : <Redirect href="/(tabs)/board" />
}

function SubscriptionContent() {
  const router = useRouter()
  const { user } = useSession()
  const focused = useIsFocused()
  const { palette, resolved } = useTheme()
  const { pending, failed, entitlement, hasAccess, refresh } = useSubscriptionAccess()
  const insets = useSafeAreaInsets()
  const { width } = useWindowDimensions()
  const sideBySide = width >= 720
  const [offerOpen, setOfferOpen] = useState(() => Date.now() < Date.parse(SUBSCRIPTION_OFFER_END))
  const [checkingPayment, setCheckingPayment] = useState(false)
  const [paymentChecked, setPaymentChecked] = useState(false)

  useEffect(() => {
    const update = () => setOfferOpen(Date.now() < Date.parse(SUBSCRIPTION_OFFER_END))
    update()
    if (!focused) return
    const timer = setInterval(update, 60_000)
    return () => clearInterval(timer)
  }, [focused])

  const openApp = () => {
    if (router.canGoBack()) router.back()
    else router.replace(user ? '/(tabs)/board' : '/welcome')
  }
  const checkPayment = async () => {
    setCheckingPayment(true)
    setPaymentChecked(false)
    try { await refresh(); setPaymentChecked(true) } finally { setCheckingPayment(false) }
  }
  // Existing hosted checkout is paused. Native app shows eligibility and can
  // recheck entitlement without initiating a transaction or passing credentials.
  const link = (path: string) => { void Linking.openURL('https://cof-board.com' + path).catch(() => undefined) }
  const price = (amount: number, label: string) => (
    <View style={styles.priceLine}>
      <Text style={[styles.price, { color: palette.text }]}>{amount} ₽</Text>
      <Text style={[styles.period, { color: palette.textSecondary }]}>{label}</Text>
    </View>
  )
  const action = (label: string, handler?: () => void, primary = false) => (
    <LiquidButton accessibilityRole="button" disabled={!handler} accessibilityState={{ disabled: !handler }}
      surface={primary ? 'plain' : 'glass'} onPress={handler}
      style={[styles.action, primary && { backgroundColor: palette.text }]}>
      <Text style={[styles.actionText, { color: primary ? palette.background : palette.textSecondary }]}>{label}</Text>
    </LiquidButton>
  )
  const features = (rows: typeof free | typeof premium) => (
    <View style={styles.features}>
      {rows.map(({ label, Icon }) => (
        <View key={label} style={styles.feature}>
          <View style={styles.featureIcon}>{Icon === TimiAvatar ? <TimiAvatar size={20} /> : <Icon size={20} color={palette.text} />}</View>
          <Text style={[styles.featureLabel, { color: palette.text }]}>{label}</Text>
        </View>
      ))}
    </View>
  )
  return (
    <Screen>
      <View pointerEvents="none" style={[StyleSheet.absoluteFill, { opacity: 0.46 }]}>
        <AuthBrandStage focused={focused} ink={palette.text} surface={palette.background} />
      </View>
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={[styles.scroll, { paddingTop: BACK_HEADER_HEIGHT + space[5], paddingBottom: insets.bottom + space[8] }]} showsHorizontalScrollIndicator={false}>
        <Text accessibilityRole="header" style={[styles.heading, { color: palette.text }]}>Тарифы</Text>
        <View style={[styles.grid, sideBySide && styles.wideGrid]}>
          <PageBlock order={0} style={sideBySide ? styles.wideCard : undefined}>
            <GlassCard noPadding style={[styles.card, { borderColor: palette.uiBorder }]}>
              <View style={[styles.hero, { backgroundColor: palette.surface3 }]}>
                <View style={styles.badge}><Grid size={16} color={palette.text} /><Text style={[styles.badgeLabel, { color: palette.text }]}>Базовый</Text></View>
                {price(0, 'без подписки')}
              </View>
              <View style={styles.content}>
                {user && !pending && !failed && !hasAccess ? (
                  <View style={styles.current}><Check size={18} color={palette.text} /><Text style={[styles.actionText, { color: palette.text }]}>Базовый тариф</Text></View>
                ) : action(user ? 'Открыть приложение' : 'Начать бесплатно', openApp, true)}
              </View>
              {features(free)}
            </GlassCard>
          </PageBlock>
          <PageBlock order={1} style={sideBySide ? styles.wideCard : undefined}>
            <GlassCard noPadding style={[styles.card, { borderColor: palette.uiBorder }]}>
              <View style={[styles.hero, { backgroundColor: resolved === 'dark' ? '#302b4d' : '#e5e2f5' }]}>
                <View style={styles.badge}><Crown size={16} color={palette.text} /><Text style={[styles.badgeLabel, { color: palette.text }]}>Полный доступ</Text></View>
                {hasAccess ? <Text style={[styles.state, { color: palette.text }]}>{subscriptionLabel(entitlement)}</Text> :
                  offerOpen ? price(SUBSCRIPTION_PRICE, 'в месяц') : <Text style={[styles.state, { color: palette.text }]}>Акция завершилась</Text>}
              </View>
              <View style={styles.content}>
                {pending || checkingPayment ? <Text accessibilityRole="text" style={[styles.note, { color: palette.textSecondary }]}>Проверяем подписку…</Text> :
                  failed ? <><Text accessibilityRole="alert" style={[styles.note, { color: palette.textSecondary }]}>Не удалось проверить подписку.</Text>{action('Повторить проверку', () => void refresh(), true)}</> :
                  hasAccess ? <>{action('Открыть доску', openApp, true)}{!entitlement?.permanent && action('Как отключить автопродление', () => link('/terms#refund'))}</> :
                  <>{action('Оформление временно недоступно')}{paymentChecked && <Text style={[styles.note, { color: palette.textSecondary }]}>Оплата пока не найдена.</Text>}{user && action(paymentChecked ? 'Проверить ещё раз' : 'Проверить оплату', () => void checkPayment())}</>}
              </View>
              {features(premium)}
            </GlassCard>
          </PageBlock>
        </View>
        <View style={styles.footer}>
          {[
            { label: 'Условия подписки', path: '/terms#offer' },
            ...(!hasAccess ? [{ label: 'Как отключить автопродление', path: '/terms#refund' }] : []),
            { label: 'Помощь с оплатой', path: '/support#payment' },
          ].map(({ label, path }) => <LiquidButton key={path} surface="plain" accessibilityRole="link" onPress={() => link(path)} style={styles.link}><Text style={[styles.linkText, { color: palette.textSecondary }]}>{label}</Text></LiquidButton>)}
        </View>
      </ScrollView>
      <BackHeader floating title="COF" />
    </Screen>
  )
}

const styles = StyleSheet.create({
  scroll: { paddingTop: space[5], gap: space[6], maxWidth: 768, width: '100%', alignSelf: 'center' },
  heading: { fontSize: type['3xl'], fontWeight: weight.bold, textAlign: 'center', letterSpacing: -0.5 },
  grid: { gap: space[4] }, wideGrid: { flexDirection: 'row', alignItems: 'stretch' }, wideCard: { flex: 1 },
  card: { padding: space[3], gap: space[5], borderRadius: radius.card, borderWidth: StyleSheet.hairlineWidth },
  hero: { borderRadius: radius.card - space[3], minHeight: 112, padding: space[4], justifyContent: 'space-between', gap: space[5] },
  badge: { flexDirection: 'row', alignItems: 'center', gap: space[2] },
  badgeLabel: { fontSize: type.sm, fontWeight: weight.semibold },
  priceLine: { flexDirection: 'row', alignItems: 'baseline', gap: space[2], flexWrap: 'wrap' },
  price: { fontSize: 44, lineHeight: 48, fontWeight: weight.bold, fontVariant: ['tabular-nums'] },
  period: { fontSize: type.sm }, state: { fontSize: type.xl, fontWeight: weight.semibold },
  content: { paddingHorizontal: space[2], gap: space[2] },
  current: { minHeight: 48, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: space[2] },
  action: { minHeight: 48, justifyContent: 'center', alignItems: 'center', borderRadius: radius.pill, paddingHorizontal: space[4], paddingVertical: space[2] },
  actionText: { textAlign: 'center', fontSize: type.md, fontWeight: weight.semibold },
  note: { textAlign: 'center', fontSize: type.sm, lineHeight: 22 },
  features: { paddingHorizontal: space[4], paddingBottom: space[5], gap: space[3] },
  feature: { flexDirection: 'row', alignItems: 'center', gap: space[3] },
  featureIcon: { width: 24, height: 24, alignItems: 'center', justifyContent: 'center' },
  featureLabel: { fontSize: type.md, flex: 1, lineHeight: 24 },
  footer: { alignItems: 'center' }, link: { minHeight: 44, justifyContent: 'center' },
  linkText: { fontSize: type.sm, textAlign: 'center', textDecorationLine: 'underline' },
})
