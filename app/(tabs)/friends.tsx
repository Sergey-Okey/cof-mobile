import { useCallback, useEffect, useRef, useState } from 'react'
import { ActivityIndicator, RefreshControl, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native'
import Animated, { cancelAnimation, Easing, ReduceMotion, useAnimatedStyle, useSharedValue, withRepeat, withTiming } from 'react-native-reanimated'
import { router, useIsFocused, type Href } from 'expo-router'
import LockKeyhole from 'lucide-react-native/icons/lock-keyhole'
import { GlassCard } from '@/components/ui/GlassCard'
import { GlassSegments } from '@/components/ui/GlassSegments'
import { AuthButton } from '@/components/auth/AuthButton'
import { BoardsPanel } from '@/components/friends/BoardsPanel'
import { FriendsPanel } from '@/components/friends/FriendsPanel'
import { DevSharingPanel } from '@/components/friends/DevSharingPanel'
import { Screen } from '@/components/ui/Screen'
import { PageBlock, useMotionEnabled } from '@/components/ui/WorkspaceMotion'
import { useTabInset } from '@/components/ui/tabInset'
import { radius, space, type, weight } from '@/constants/theme'
import { apiRead } from '@/lib/api'
import { NATIVE_SUBSCRIPTIONS_VISIBLE } from '@/lib/subscription'
import { LOCAL_DEV_ENABLED } from '@/lib/devMode'
import type { FriendsResponse } from '@/lib/friends'
import { useSession } from '@/lib/session'
import { useTheme } from '@/lib/theme'
import { useThemedStyles, type Palette } from '@/lib/themedStyles'

type Entitlement = { active: boolean; expiresAt: string; permanent?: boolean }
type Access = { account: string; allowed: boolean; error?: boolean; entitlement?: Entitlement }
type Tab = 'boards' | 'people'
type Mode = 'grid' | 'list'

function validEntitlement(value: Entitlement) {
  return value.active === true && (value.permanent === true || Date.parse(value.expiresAt) > Date.now())
}

export default function FriendsScreen() {
  const { user, devMode } = useSession()
  const focused = useIsFocused()
  const tabInset = useTabInset()
  const { palette } = useTheme()
  const styles = useThemedStyles(createStyles)
  const account = !devMode ? user?.id || '' : ''
  const owner = useRef(account)
  useEffect(() => { owner.current = account }, [account])
  const [access, setAccess] = useState<Access | null>(null)
  const [friends, setFriends] = useState<{ account: string; data: FriendsResponse } | null>(null)
  const [error, setError] = useState('')
  const [refreshing, setRefreshing] = useState(false)
  const [tab, setTab] = useState<Tab>('boards')
  const [mode, setMode] = useState<Mode>('grid')
  const [boardRevision, setBoardRevision] = useState(0)
  const authRequest = useRef<AbortController | null>(null)
  const readingFriends = useRef<AbortController | null>(null)
  const localDev = LOCAL_DEV_ENABLED && devMode
  const matches = access?.account === account
  const allowed = Boolean(account && (!NATIVE_SUBSCRIPTIONS_VISIBLE || (matches && access?.allowed && access.entitlement && validEntitlement(access.entitlement))))
  const pending = Boolean(NATIVE_SUBSCRIPTIONS_VISIBLE && account && !matches)

  const checkAccess = useCallback(async () => {
    if (!account) return false
    if (!NATIVE_SUBSCRIPTIONS_VISIBLE) return true
    authRequest.current?.abort()
    const controller = new AbortController()
    authRequest.current = controller
    try {
      const entitlement = await apiRead<Entitlement>('/api/subscription/status', controller)
      const active = validEntitlement(entitlement)
      if (!controller.signal.aborted && owner.current === account) setAccess({ account, allowed: active, entitlement })
      return active && owner.current === account && !controller.signal.aborted
    } catch {
      if (authRequest.current === controller && owner.current === account) setAccess({ account, allowed: false, error: true })
      return false
    } finally {
      if (authRequest.current === controller) authRequest.current = null
    }
  }, [account])

  const readFriends = useCallback(async () => {
    if (!account || !allowed || readingFriends.current) return
    const controller = new AbortController()
    readingFriends.current = controller
    try {
      const data = await apiRead<FriendsResponse>('/api/friends', controller)
      if (owner.current === account && !controller.signal.aborted) {
        setFriends({ account, data })
        setError('')
      }
    } catch {
      if (owner.current === account && readingFriends.current === controller) setError('Не удалось загрузить людей')
    } finally { if (readingFriends.current === controller) readingFriends.current = null }
  }, [account, allowed])

  useEffect(() => {
    if (!NATIVE_SUBSCRIPTIONS_VISIBLE || !account || !focused) return
    const initial = setTimeout(() => void checkAccess(), 0)
    const timer = setInterval(() => void checkAccess(), 60_000)
    return () => {
      clearTimeout(initial)
      clearInterval(timer)
      authRequest.current?.abort()
      authRequest.current = null
    }
  }, [account, focused, checkAccess])

  useEffect(() => {
    if (!allowed || !focused || tab !== 'people') return
    const initial = setTimeout(() => void readFriends(), 0)
    const timer = setInterval(() => void readFriends(), 30_000)
    return () => { clearTimeout(initial); clearInterval(timer); readingFriends.current?.abort(); readingFriends.current = null }
  }, [allowed, focused, readFriends, tab])

  const refresh = async () => {
    setRefreshing(true)
    try {
      if (await checkAccess()) {
        if (tab === 'people' && allowed) await readFriends()
        if (tab === 'boards') setBoardRevision((value) => value + 1)
      }
    } finally { setRefreshing(false) }
  }
  const people = friends?.account === account ? friends.data : null

  return (
    <Screen safeTop={false}>
      <ScrollView
        contentContainerStyle={[styles.page, tabInset]}
        keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}
        refreshControl={account ? <RefreshControl refreshing={refreshing} tintColor={palette.text} onRefresh={() => void refresh()} /> : undefined} showsHorizontalScrollIndicator={false}
      >
        {pending ? <ActivityIndicator accessibilityLabel="Проверка подписки" color={palette.textSecondary} /> :
          !allowed && !localDev ? <SharingFog error={!!(matches && access?.error)} refreshing={refreshing} onRefresh={() => void refresh()} /> :
          <>
            <PageBlock style={styles.switches}>
              <View style={styles.switch}><GlassSegments<Tab> value={tab} onChange={setTab}
                options={[{ key: 'boards', label: 'Доски' }, { key: 'people', label: 'Люди' }]} /></View>
              <View style={styles.switch}><GlassSegments<Mode> value={mode} onChange={setMode}
                options={[{ key: 'grid', label: 'Карточки' }, { key: 'list', label: 'Список' }]} /></View>
            </PageBlock>
            {localDev ? <DevSharingPanel tab={tab} mode={mode} /> :
            tab === 'boards' ? <BoardsPanel key={account} mode={mode} refreshRevision={boardRevision}
              onChanged={() => void readFriends()} /> :
              !people ? <GlassCard order={1} style={styles.locked}>
                {error ? <><Text style={styles.hint}>{error}</Text><AuthButton label="Повторить" onPress={() => void refresh()} loading={refreshing} /></>
                  : <ActivityIndicator color={palette.textSecondary} accessibilityLabel="Загрузка людей" />}
              </GlassCard> : <FriendsPanel key={account} mode={mode} friends={people.friends || []}
                pending={people.pending || []} onChanged={() => void readFriends()} />}
          </>}
      </ScrollView>
    </Screen>
  )
}

function SharingFog({ error, refreshing, onRefresh }: { error: boolean; refreshing: boolean; onRefresh: () => void }) {
  const { palette } = useTheme()
  const { height } = useWindowDimensions()
  const styles = useThemedStyles(createStyles)
  const enabled = useMotionEnabled()
  const shimmer = useSharedValue(0)
  useEffect(() => {
    shimmer.set(0)
    if (enabled && !error) shimmer.set(withRepeat(withTiming(1, {
      duration: 3500, easing: Easing.inOut(Easing.sin), reduceMotion: ReduceMotion.System,
    }), -1, true))
    return () => cancelAnimation(shimmer)
  }, [enabled, error, shimmer])
  const motion = useAnimatedStyle(() => ({ opacity: 0.44 + shimmer.get() * 0.24, transform: [{ translateX: -45 + shimmer.get() * 90 }] }))
  if (!NATIVE_SUBSCRIPTIONS_VISIBLE) return <GlassCard order={0} style={styles.locked}>
    <Text style={styles.lockTitle}>Общие доски</Text>
    <Text style={styles.hint}>{error ? 'Не удалось получить доступ. Повторите попытку.' : 'Войдите в аккаунт, чтобы работать вместе.'}</Text>
    {error ? <AuthButton label="Повторить" loading={refreshing} onPress={onRefresh} /> : <AuthButton label="Войти" onPress={() => router.push('/login' as Href)} />}
  </GlassCard>
  return <GlassCard order={0} testID="cof-share-locked" style={[styles.fog, { minHeight: Math.min(384, height * 0.55) }]}>
    {!error && <View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={styles.fogPreview}>
      {Array.from({ length: 6 }, (_, index) => <View key={index} style={styles.fogTile}>
        <View style={styles.fogLine} /><View style={[styles.fogLine, { width: '62%' }]} />
      </View>)}
      <Animated.View style={[StyleSheet.absoluteFill, motion]}>
        <View style={[StyleSheet.absoluteFill, { backgroundColor: palette.surface3 }]} />
      </Animated.View>
      <View style={[StyleSheet.absoluteFill, { backgroundColor: palette.background, opacity: 0.38 }]} />
    </View>}
    <View style={styles.locked}>
      <View style={styles.lockIcon}><LockKeyhole size={21} color={palette.text} /></View>
      <Text style={styles.lockTitle}>{error ? 'Не удалось проверить подписку' : 'Общие доски'}</Text>
      <Text style={styles.hint}>{error ? 'Проверьте подключение и повторите.' : NATIVE_SUBSCRIPTIONS_VISIBLE ? 'Доступно по подписке' : 'Войдите в аккаунт'}</Text>
      {error ? <AuthButton label="Повторить" loading={refreshing} onPress={onRefresh} />
        : NATIVE_SUBSCRIPTIONS_VISIBLE ? <AuthButton label="Оформить подписку" onPress={() => router.push('/subscription' as Href)} /> : <AuthButton label="Войти" onPress={() => router.push('/login' as Href)} />}
    </View>
  </GlassCard>
}
const createStyles = (palette: Palette) => StyleSheet.create({
  page: { gap: space[2], paddingTop: space[3] },
  fog: { position: 'relative', justifyContent: 'center', overflow: 'hidden' },
  fogPreview: { ...StyleSheet.absoluteFill, padding: space[4], flexDirection: 'row', flexWrap: 'wrap', gap: space[2] },
  fogTile: { flexGrow: 1, width: '48%', minHeight: 65, borderRadius: 20, backgroundColor: palette.surface2,
    padding: space[3], gap: space[3], opacity: 0.6 },
  fogLine: { height: 4, borderRadius: 4, width: '30%', backgroundColor: palette.textMuted, opacity: 0.3 },
  switches: { flexDirection: 'row', gap: space[2] },
  switch: { flex: 1, minWidth: 0 },
  locked: { gap: space[3], padding: space[5] },
  lockIcon: { alignSelf: 'center', width: 64, height: 64, borderRadius: radius.pill, backgroundColor: palette.surface2, alignItems: 'center', justifyContent: 'center' },
  lockTitle: { color: palette.text, fontSize: type.xl, fontWeight: weight.semibold, textAlign: 'center' },
  hint: { color: palette.textSecondary, fontSize: type.sm, textAlign: 'center', lineHeight: 20 },
})
