import { type ComponentRef, type ReactNode, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  ActivityIndicator,
  AppState,
  type GestureResponderEvent,
  BackHandler,
  Image,
  Keyboard,
  Pressable,
  Platform,
  TouchableOpacity,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native'
import { router, useIsFocused } from 'expo-router'
import { FullWindowOverlay } from 'react-native-screens'
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context'
import Bell from 'lucide-react-native/dist/esm/icons/bell.mjs'
import BellOff from 'lucide-react-native/dist/esm/icons/bell-off.mjs'
import ArrowUpRight from 'lucide-react-native/dist/esm/icons/arrow-up-right.mjs'
import RefreshCw from 'lucide-react-native/dist/esm/icons/refresh-cw.mjs'
import UserRoundCheck from 'lucide-react-native/dist/esm/icons/user-round-check.mjs'
import UserRoundX from 'lucide-react-native/dist/esm/icons/user-round-x.mjs'
import { acceptFriend, removeFriend } from '@/lib/friends'
import { getBoard } from '@/lib/boards'
import { groupNotifications } from '@/lib/notificationGroups'
import { advanceNotificationToast, type ToastHistory, type NewNotificationToast } from '@/lib/notificationToast'
import { NotificationToast } from './NotificationToast'
import { NotificationLead } from './NotificationLead'
import { NotificationIcon } from './NotificationIcons'
import { useNotificationAppearance } from './notificationAppearance'
import { NotificationSwipeRow } from './NotificationSwipeRow'
import { NotificationDetailSheet } from './NotificationDetailSheet'
import { useNotificationPreview } from './useNotificationPreview'
import { isPreviewNotification } from '@/lib/notificationPreview'
import LogOut from 'lucide-react-native/dist/esm/icons/log-out.mjs'
import UserCircle from 'lucide-react-native/dist/esm/icons/user-circle.mjs'

import { LiquidButton } from '@/components/ui/LiquidButton'
import { GlassSurface } from '@/components/ui/GlassSurface'
import { HeaderGlassSheet } from './HeaderGlassSheet'
import { HeaderNativeAction } from './HeaderNativeAction'
import { PanelCloseButton } from '@/components/ui/PanelCloseButton'
import { ActionButton } from '@/components/ui/ActionButton'
import { ACTION_BUTTON_PANEL_INSET } from '@/components/ui/actionButtonMetrics'
import { getSettings } from '@/lib/settings'
import { useWorkspace } from '@/lib/workspace'
import { HeaderObstacleRefsContext, HeaderOverlayInsetContext, TAB_HEADER_HEIGHT, TAB_HEADER_PANEL_HEIGHT } from './headerMetrics'
import { CofHeaderMark } from '@/components/brand/CofMark'
import { radius, space, type, weight } from '@/constants/theme'
import {
  clearInbox,
  fetchNotifications,
  markNotificationRead, removeNotification,
  markAllNotificationsRead,
  type NotificationEntry,
} from '@/lib/notifications'
import { useSession } from '@/lib/session'
import { useTheme } from '@/lib/theme'

/** Icon-only inbox actions keep their accessible name, without extra visual labels or glass plates. */
function NoticeIconButton({ label, hint, disabled, onPress, children }: {
  label: string; hint?: string; disabled?: boolean; onPress: () => void; children: ReactNode
}) {
  return <LiquidButton surface="plain" accessibilityRole="button" accessibilityLabel={label}
    accessibilityHint={hint} accessibilityState={{ disabled: !!disabled }} disabled={disabled}
    style={[styles.noticeAction, disabled && styles.disabledAction]} onPress={onPress}>{children}</LiquidButton>
}

/** iOS native-window portal: the navigator can no longer intercept gestures on chrome. */
function HeaderWindowLayer({ children }: { children: ReactNode }) {
  const content = <View collapsable={false} testID="cof-header-window-layer" pointerEvents="box-none" style={StyleSheet.absoluteFill}>{children}</View>
  return Platform.OS === 'ios'
    ? <FullWindowOverlay unstable_accessibilityContainerViewIsModal={false}>{content}</FullWindowOverlay>
    : content
}

export function AppHeader({ children }: { children: ReactNode }) {
  const { palette } = useTheme()
  const appearance = useNotificationAppearance()
  const focused = useIsFocused()
  const insets = useSafeAreaInsets()
  const [chromeHeight, setChromeHeight] = useState(TAB_HEADER_HEIGHT)
  const identityObstacleRef = useRef<ComponentRef<typeof View>>(null)
  const actionsObstacleRef = useRef<ComponentRef<typeof View>>(null)
  const obstacleRefs = useMemo(() => [identityObstacleRef, actionsObstacleRef], [])
  const { user, devMode, signOut } = useSession()
  const { applyPatch } = useWorkspace()
  const [sheet, setSheet] = useState<'none' | 'notifications' | 'profile'>('none')
  const [items, setItems] = useState<NotificationEntry[]>([])
  const [unread, setUnread] = useState(0)
  const preview = useNotificationPreview()
  const isPreviewActive = preview.isActive
  const visibleItems = preview.active ? preview.rows : items
  const visibleUnread = preview.active ? preview.unread : unread
  const [toast, setToast] = useState<NewNotificationToast | null>(null)
  const toastHistory = useRef<ToastHistory | null>(null)
  const sheetRef = useRef(sheet)
  const foreground = useRef(AppState.currentState !== 'background' && AppState.currentState !== 'inactive')
  const dismissToast = useCallback(() => setToast(null), [])
  const finishToastDismiss = useCallback((id: string) => {
    setToast(current => current?.item.id === id ? null : current)
  }, [])
  const [closingNotifications, setClosingNotifications] = useState(false)
  const closingNotificationsRef = useRef(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState(false)
  const [selected, setSelected] = useState<NotificationEntry | null>(null)
  const [confirmClear, setConfirmClear] = useState(false)
  const [busy, setBusy] = useState('')
  const [actionError, setActionError] = useState('')
  const running = useRef(false)
  const readVersion = useRef(0)
  const mounted = useRef(true)
  const notificationsOpen = sheet === 'notifications'
  const closeNotifications = useCallback((source?: string | GestureResponderEvent) => {
    if (__DEV__ && sheetRef.current !== 'none') console.info('[COF UI island-v10] close', sheetRef.current, typeof source === 'string' ? source : 'button')
    closingNotificationsRef.current = false
    setClosingNotifications(false)
    sheetRef.current = 'none'
    setSheet('none')
    setSelected(null)
    setConfirmClear(false)
    setActionError('')
  }, [])
  const requestNotificationsClose = useCallback(() => {
    if (sheetRef.current !== 'notifications' || closingNotificationsRef.current) return
    closingNotificationsRef.current = true
    setClosingNotifications(true)
  }, [])
  const finishNotificationsClose = useCallback(() => {
    if (sheetRef.current === 'notifications' && closingNotificationsRef.current) closeNotifications('animation')
  }, [closeNotifications])
  const closeThenNavigate = (action: () => void) => {
    // This sheet lives in the same native window, not a UIKit modal.
    // No dismissal callback can be lost when navigating to a real stack screen.
    closeNotifications('navigate')
    if (mounted.current) action()
  }

  useEffect(() => {
    if (focused) return
    const timer = setTimeout(() => { closeNotifications('blur'); dismissToast() }, 0)
    return () => clearTimeout(timer)
  }, [focused, closeNotifications, dismissToast])

  useEffect(() => {
    if (sheet === 'none') return
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      if (selected) setSelected(null); else if (sheetRef.current === 'notifications') requestNotificationsClose(); else closeNotifications('hardware-back')
      return true
    })
    return () => subscription.remove()
  }, [closeNotifications, requestNotificationsClose, sheet, selected])


  useEffect(() => {
    if (__DEV__) console.info('[COF UI island-v10] mounted')
    mounted.current = true
    return () => {
      mounted.current = false
    }
  }, [])

  const load = useCallback(async (force = false) => {
    if (running.current && !force) return
    running.current = true
    const version = ++readVersion.current
    setLoading(true)
    try {
      const data = await fetchNotifications()
      if (!mounted.current || readVersion.current !== version) return
      const rows = data.items ?? []
      setItems(rows)
      setUnread(data.unread ?? 0)
      setError(false)
      const next = advanceNotificationToast(toastHistory.current, rows, Date.now())
      toastHistory.current = next.history
      if (next.toast && !isPreviewActive() && foreground.current && sheetRef.current === 'none') {
        const settings = await getSettings().catch(() => null)
        if (settings?.notificationsEnabled && mounted.current && readVersion.current === version && foreground.current && sheetRef.current === 'none') setToast(next.toast)
      }
    } catch {
      if (mounted.current && readVersion.current === version) setError(true)
    } finally {
      if (readVersion.current === version) { running.current = false; if (mounted.current) setLoading(false) }
    }
  }, [isPreviewActive])

  useEffect(() => {
    if (devMode) return
    // Первый запрос откладываем на тик: эффект не должен синхронно менять
    // состояние (loading) — иначе каскадный ре-рендер при монтировании.
    const initial = setTimeout(() => void load(), 0)
    const timer = setInterval(() => { if (foreground.current) void load() }, 60_000)
    const state = AppState.addEventListener('change', next => {
      const active = next === 'active'
      if (!active && foreground.current) { toastHistory.current = null; dismissToast() }
      const wasActive = foreground.current
      foreground.current = active
      if (active && !wasActive) { toastHistory.current = null; void load(true) }
    })
    return () => { clearTimeout(initial); clearInterval(timer); state.remove() }
  }, [devMode, load, dismissToast])

  const openNotifications = () => {
    if (__DEV__) console.info('[COF UI island-v10] open notifications')
    Keyboard.dismiss()
    dismissToast()
    if (sheetRef.current === 'notifications') { requestNotificationsClose(); return }
    sheetRef.current = 'notifications'
    setSheet('notifications')
    if (!devMode && !preview.activeRef.current) void load()
  }
  const openProfile = () => {
    if (__DEV__) console.info('[COF UI island-v10] open profile')
    Keyboard.dismiss()
    dismissToast()
    sheetRef.current = 'profile'
    setSheet('profile')
  }

  const withAction = async (id: string, operation: () => Promise<void>) => {
    if (busy || devMode) return
    setBusy(id)
    readVersion.current += 1
    running.current = false
    setActionError('')
    try { await operation() }
    catch { if (mounted.current) setActionError('Не удалось выполнить действие. Повтори попытку.') }
    finally { if (mounted.current) { setBusy(''); if (!running.current) setLoading(false) } }
  }

  const markAll = () => { if (preview.activeRef.current) { preview.setRows(rows => rows.map(item => ({ ...item, readAt: item.readAt ?? new Date().toISOString() }))); return }
    void withAction('all', async () => {
    await markAllNotificationsRead()
    setItems(rows => rows.map(item => ({ ...item, readAt: item.readAt ?? new Date().toISOString() })))
    setUnread(0)
    await load(true)
  }) }
  const clearAll = () => { if (preview.activeRef.current) { preview.setRows([]); setConfirmClear(false); setSelected(null); return }
    void withAction('clear', async () => {
    await clearInbox()
    setItems([])
    setUnread(0)
    setConfirmClear(false)
    setSelected(null)
    await load(true)
  }) }
  const discard = async (item: NotificationEntry) => {
    if (isPreviewNotification(item)) { preview.setRows(rows => rows.filter(row => row.id !== item.id)); setSelected(current => current?.id === item.id ? null : current); return }
    await removeNotification(item.id)
    setItems(rows => rows.filter(row => row.id !== item.id))
    if (!item.readAt) setUnread(count => Math.max(0, count - 1))
    setSelected(current => current?.id === item.id ? null : current)
    await load(true)
  }
  const openDetail = (item: NotificationEntry) => {
    if (__DEV__) console.info('[COF notifications UI] open detail', item.kind)
    setSelected(item)
    setActionError('')
    if (isPreviewNotification(item)) { const readAt = item.readAt ?? new Date().toISOString(); preview.setRows(rows => rows.map(row => row.id === item.id ? { ...row, readAt } : row)); setSelected({ ...item, readAt }); return }
    if (!item.readAt) void withAction(item.id, async () => {
      await markNotificationRead(item.id)
      const readAt = new Date().toISOString()
      setItems(rows => rows.map(row => row.id === item.id ? { ...row, readAt } : row))
      setSelected(current => current?.id === item.id ? { ...current, readAt } : current)
      setUnread(count => Math.max(0, count - 1))
      await load(true)
    })
  }
  const noticeAction = (item: NotificationEntry, action: 'accept' | 'reject' | 'open') => {
    if (isPreviewNotification(item)) { if (action === 'open') { setSelected({ ...item, actionKind: null, actionId: null, body: '[Тест] Нажатие «Открыть доску» обработано; реальная доска не открывалась.' }); return }; void discard(item); return }
    void withAction(item.id, async () => {
    if (!item.actionId) return
    if (action === 'accept') await acceptFriend(item.actionId)
    else if (action === 'reject') await removeFriend(item.actionId)
    else {
      const boardId = item.actionId
      await getBoard(boardId)
      closeThenNavigate(() => router.push({ pathname: '/board/[id]', params: { id: boardId } }))
    }
    await discard(item)
  }) }
  const hasNoticeAction = (item: NotificationEntry) => Boolean(item.actionId && (item.actionKind === 'accept-friend' || item.actionKind === 'open-board'))
  const deleteNotice = (item: NotificationEntry) => { if (__DEV__) console.info('[COF notifications UI] delete requested', item.kind); if (isPreviewNotification(item)) void discard(item); else void withAction(item.id, () => discard(item)) }
  const actionButtons = (item: NotificationEntry) => (
    <View style={styles.detailActions}>
      {hasNoticeAction(item) && (item.actionKind === 'accept-friend' ? <>
        <View style={styles.detailActionSlot}><ActionButton label="Принять" accessibilityLabel="Принять приглашение в друзья" disabled={Boolean(busy)} variant="primary" onPress={() => noticeAction(item, 'accept')}
          icon={<UserRoundCheck size={20} color={palette.background} />} /></View>
        <View style={styles.detailActionSlot}><ActionButton label="Отклонить" accessibilityLabel="Отклонить приглашение в друзья" disabled={Boolean(busy)} variant="secondary" onPress={() => noticeAction(item, 'reject')}
          icon={<UserRoundX size={20} color={palette.text} />} /></View>
      </> : <View style={styles.detailActionSlot}><ActionButton label="Открыть доску" accessibilityLabel="Открыть доску" disabled={Boolean(busy)} variant="primary" onPress={() => noticeAction(item, 'open')}
        icon={<ArrowUpRight size={20} color={palette.background} />} /></View>)}
    </View>
  )

  const handleSignOut = async () => {
    if (!devMode && (await getSettings()).autoBackup) {
      try { await applyPatch(current => current) } catch { /* Sign out remains available offline. */ }
    }
    await signOut()
  }
  const initial = (user?.name?.trim() || user?.email || 'Г').slice(0, 1).toUpperCase()

  return (
    <View style={styles.shell} collapsable={false}>
      {/* Render native navigator FIRST. Every tab slides behind the measured
          transparent chrome, with content insets instead of viewport clipping. The
          actual header and toast are last/top siblings with bounded touch areas. */}
      <View testID="cof-tab-scene" style={styles.scene} collapsable={false}
        pointerEvents={sheet === 'none' ? 'auto' : 'none'} accessibilityElementsHidden={sheet !== 'none'}
        importantForAccessibility={sheet === 'none' ? 'auto' : 'no-hide-descendants'}>
        <SafeAreaView edges={['top', 'left', 'right']} style={styles.safeScene}>
          <HeaderOverlayInsetContext.Provider value={chromeHeight}><HeaderObstacleRefsContext.Provider value={obstacleRefs}>{children}</HeaderObstacleRefsContext.Provider></HeaderOverlayInsetContext.Provider>
        </SafeAreaView>
      </View>
      {focused && <HeaderWindowLayer>
      <View testID="cof-header-overlay" collapsable={false} pointerEvents="box-none" style={[styles.chrome, { top: insets.top, left: insets.left, right: insets.right }]}
        onLayout={({ nativeEvent: { layout } }) => setChromeHeight(current => current === Math.ceil(layout.height) ? current : Math.ceil(layout.height))}>
      <View style={[styles.bar, (sheet !== 'none' || !!toast) && { opacity: 0 }]} testID="cof-header"
        pointerEvents={sheet !== 'none' || !!toast ? 'none' : 'box-none'} accessibilityElementsHidden={sheet !== 'none' || !!toast}
        importantForAccessibility={sheet !== 'none' || !!toast ? 'no-hide-descendants' : 'auto'} aria-hidden={sheet !== 'none' || !!toast}>

        <View ref={identityObstacleRef} pointerEvents="none" collapsable={false} testID="cof-header-identity" style={[styles.panel, styles.identity]}>
          <GlassSurface variant="chrome" clearMaterial nativeLiquid pointerEvents="none" testID="cof-header-identity-glass" style={[StyleSheet.absoluteFill, { borderRadius: radius.pill }]}>{null}</GlassSurface>
          <View pointerEvents="none" style={styles.brand}>
            <CofHeaderMark size={26} />
            <Text style={[styles.brandText, { color: palette.text }]}>COF</Text>
          </View>

        </View>

        <View ref={actionsObstacleRef} collapsable={false} testID="cof-header-actions" pointerEvents="box-none" style={[styles.panel, styles.actions]}>
          <GlassSurface variant="chrome" clearMaterial nativeLiquid pointerEvents="none" testID="cof-header-actions-glass" style={[StyleSheet.absoluteFill, { borderRadius: radius.pill }]}>{null}</GlassSurface>

          {devMode && <View style={styles.devBadge}><View style={[styles.devDot, { backgroundColor: palette.textSecondary }]} /><Text style={[styles.devText, { color: palette.textSecondary }]}>Dev</Text></View>}
          <View collapsable={false} pointerEvents="box-none" testID="cof-header-hit-plane" style={styles.actionsHitPlane}>
          <TouchableOpacity testID="cof-header-notifications-button" accessibilityRole="button"
            accessibilityLabel={'Уведомления, непрочитанных: ' + visibleUnread} accessibilityState={{ expanded: notificationsOpen }}
            activeOpacity={0.65} onPressIn={() => { if (__DEV__) console.info("[COF UI island-v10] press-in notifications") }}
            onPress={openNotifications} style={styles.iconBtn}>
            <View pointerEvents="none" style={styles.actionInk}><Bell size={20} color={palette.text} /></View>
            {visibleUnread > 0 && <View pointerEvents="none" style={[styles.badge, { backgroundColor: palette.danger }]}><Text style={styles.badgeText}>{visibleUnread > 9 ? "9+" : visibleUnread}</Text></View>}

          </TouchableOpacity>
          <HeaderNativeAction testID="cof-header-profile-button" label="Открыть меню профиля" size={TAB_HEADER_PANEL_HEIGHT} onPress={openProfile}>
            <View pointerEvents="none" style={styles.actionInk}>{user?.avatar ? <Image source={{ uri: user.avatar }} style={styles.avatarImage} />
              : devMode ? <UserCircle size={21} color={palette.text} />
              : <View style={[styles.avatar, { backgroundColor: palette.surface2, borderColor: palette.uiBorder }]}>
                <Text style={[styles.avatarText, { color: palette.text }]}>{initial}</Text>
              </View>}</View>
          </HeaderNativeAction>

          </View>
        </View>
      </View>

      </View>
      {focused && toast && sheet === 'none' && <NotificationToast key={toast.item.id} toast={toast} onDismiss={finishToastDismiss}
        onOpen={() => { const item = toast.item; openNotifications(); openDetail(item) }} />}
      {focused && notificationsOpen && !selected && <HeaderGlassSheet onClose={requestNotificationsClose} closing={closingNotifications} onClosed={finishNotificationsClose} maxHeight={420} testID="cof-notifications-popover" tintColor={appearance.glassTint} style={styles.popoverSurface}>
          <View style={styles.sheetHead}>

            <Text style={[styles.sheetTitle, { color: palette.text, flex: 1 }]} numberOfLines={1}>Уведомления</Text>
            <View style={styles.popoverButtons}>
              {!selected && visibleUnread > 0 && <LiquidButton surface="plain" style={styles.popoverButton} accessibilityLabel="Прочитать всё" onPress={markAll} disabled={Boolean(busy)}>
                <NotificationIcon name="mark-all" size={22} color={palette.text} />
              </LiquidButton>}
              {!selected && visibleItems.length > 0 && <LiquidButton surface="plain" style={styles.popoverButton} accessibilityLabel="Очистить уведомления"
                onPress={() => setConfirmClear(true)} disabled={Boolean(busy)}>
                <NotificationIcon name="erase" size={22} color={palette.text} />
              </LiquidButton>}
              <PanelCloseButton testID="cof-notifications-close" label="Закрыть уведомления" onPress={requestNotificationsClose} />

            </View>
          </View>
          {__DEV__ && !selected && !confirmClear && <ActionButton label={preview.active ? 'Завершить тест' : 'Тест уведомлений · 7 видов'} variant="secondary" testID="cof-notification-preview" onPress={() => {
              if (preview.active) { preview.stop(); dismissToast(); return }
              closeNotifications('preview'); void preview.start(item => { if (AppState.currentState === 'active' && sheetRef.current === 'none') setToast({ item, count: 1 }) })
            }} />}
          {preview.active && !!preview.deviceStatus && <Text style={{ color: palette.textSecondary, fontSize: type.xs }}>{preview.deviceStatus}</Text>}
          {actionError ? <Text accessibilityRole="alert" style={{ color: palette.danger, paddingVertical: 6 }}>{actionError}</Text> : null}
          {confirmClear ? (
            <View style={[styles.detail, { backgroundColor: appearance.row }]}>
              <Text style={[styles.itemTitle, { color: palette.text }]}>Очистить историю уведомлений?</Text>
              <View style={styles.noticeActions}>
                <PanelCloseButton label="Отмена" onPress={() => setConfirmClear(false)} />
                <NoticeIconButton label="Подтвердить очистку всех уведомлений" onPress={clearAll} disabled={Boolean(busy)}>
                  <NotificationIcon name="trash" size={22} color={palette.danger} />
                </NoticeIconButton>
              </View>
            </View>
          ) : !preview.active && loading && !visibleItems.length ? (
            <View style={styles.state}><ActivityIndicator color={palette.textSecondary} /></View>
          ) : !preview.active && error && !visibleItems.length ? (
            <View style={styles.state}>
              <Text style={[styles.stateText, { color: palette.textSecondary }]}>Не удалось загрузить уведомления</Text>
              <NoticeIconButton label="Повторить загрузку уведомлений" onPress={() => void load()}><RefreshCw size={22} color={palette.text} /></NoticeIconButton>
            </View>
          ) : visibleItems.length ? (
            <ScrollView style={styles.list} keyboardShouldPersistTaps="handled" contentContainerStyle={styles.listInner} bounces={false} overScrollMode="never" showsVerticalScrollIndicator={false} showsHorizontalScrollIndicator={false}>
              {groupNotifications(visibleItems).map(group => (
                <View key={group.key} style={styles.group}>
                  <Text style={[styles.groupLabel, { color: palette.textSecondary }]}>{group.label}</Text>
                  {group.items.map(item => <NotificationSwipeRow key={item.id} testID={'notification-row-' + item.id} disabled={Boolean(busy)} onDelete={() => deleteNotice(item)}>
                    <Pressable onPress={() => openDetail(item)} accessibilityRole="button" accessibilityLabel={item.title || 'Уведомление'} accessibilityHint="Открыть подробности; свайп влево удаляет"
                      accessibilityActions={[{name:'delete',label:'Удалить уведомление'}]} onAccessibilityAction={event => { if(event.nativeEvent.actionName==='delete')deleteNotice(item) }} style={styles.notificationRow}>
                      <NotificationLead item={item} />
                    </Pressable>
                  </NotificationSwipeRow>)}
                </View>
              ))}
            </ScrollView>
          ) : (
            <View style={styles.state}><BellOff size={28} color={palette.textMuted} />
              <Text style={[styles.stateText, { color: palette.textSecondary }]}>Уведомлений нет</Text>
            </View>
          )}
      </HeaderGlassSheet>}

      {focused && notificationsOpen && selected && <NotificationDetailSheet item={selected} onClose={() => { setSelected(null); setActionError('') }}
        error={actionError} actions={hasNoticeAction(selected) ? actionButtons(selected) : undefined} />}

      {focused && sheet === 'profile' && <HeaderGlassSheet onClose={closeNotifications} maxHeight={180} testID="cof-profile-sheet" style={styles.profileSurface}>
          <ActionButton testID="cof-profile-open" accessibilityLabel="Перейти в профиль" label="Профиль" variant="secondary"
            icon={<UserCircle size={20} color={palette.text} />}
            onPress={() => { if (__DEV__) console.info('[COF UI island-v10] profile row'); closeThenNavigate(() => router.push('/profile')) }} />
          <ActionButton testID="cof-profile-logout" label="Выйти" accessibilityLabel={devMode ? 'Выйти из Dev' : 'Выйти из аккаунта'} variant="danger"
            icon={<LogOut size={20} color={palette.background} />} onPress={() => closeThenNavigate(() => { void handleSignOut() })} />
      </HeaderGlassSheet>}
      </HeaderWindowLayer>}

    </View>
  )
}

const styles = StyleSheet.create({
  shell: { flex: 1, backgroundColor: 'transparent' },
  scene: { flex: 1, minHeight: 0, position: 'relative', zIndex: 0 },
  safeScene: { flex: 1, minHeight: 0 },
  chrome: { position: 'absolute', top: 0, left: 0, right: 0, zIndex: 29, backgroundColor: 'transparent' },
  bar: {
    height: TAB_HEADER_HEIGHT, flexShrink: 0, backgroundColor: 'transparent',
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    gap: space[2], paddingHorizontal: space[3], paddingVertical: space[2], zIndex: 29,
  },
  panel: {
    flexDirection: 'row', alignItems: 'center', minHeight: TAB_HEADER_PANEL_HEIGHT,
    borderRadius: radius.pill, borderWidth: StyleSheet.hairlineWidth, borderColor: 'transparent', backgroundColor: 'transparent',
  },
  identity: { flexShrink: 0, paddingHorizontal: space[3] },
  brand: { flexShrink: 0, flexDirection: 'row', alignItems: 'center', gap: space[1] },
  brandText: { fontSize: type.sm, fontWeight: weight.bold },
  actions: { flexShrink: 0, flexDirection: 'row', alignItems: 'center', gap: 2, paddingHorizontal: space[1] },
  devBadge: { flexDirection: 'row', alignItems: 'center', gap: space[1], paddingLeft: space[1] },
  devDot: { width: 6, height: 6, borderRadius: 3 },
  devText: { fontSize: type.xs, fontWeight: weight.semibold },
  iconBtn: {
    width: TAB_HEADER_PANEL_HEIGHT,
    height: TAB_HEADER_PANEL_HEIGHT,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.pill,
  },
  actionsHitPlane: { flexDirection: 'row', gap: 2, flexShrink: 0 },
  badge: { position: 'absolute', top: space[1] + 2, right: space[2], minWidth: 16, height: 16, borderRadius: radius.pill, paddingHorizontal: 3, alignItems: 'center', justifyContent: 'center' },
  badgeText: { fontSize: 10, fontWeight: weight.bold, color: '#fff' },
  actionInk: { alignItems: 'center', justifyContent: 'center' },
  avatar: {
    width: 28,
    height: 28,
    borderRadius: radius.pill,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  avatarImage: { width: 28, height: 28, borderRadius: 14 },
  avatarText: { fontSize: type.sm, fontWeight: weight.bold },
  sheetHead: { gap: space[2], flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  sheetTitle: { minWidth: 0, fontSize: type.lg, fontWeight: weight.bold },
  popoverSurface: { padding: space[4], paddingBottom: 0 },
  profileSurface: { padding: ACTION_BUTTON_PANEL_INSET },
  popoverButtons: { flexShrink: 0, flexDirection: 'row', alignItems: 'center', gap: space[1] },
  popoverButton: { width: 44, height: 44, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center' },
  state: { alignItems: 'center', justifyContent: 'center', gap: space[2], paddingVertical: space[4] },
  stateText: { fontSize: type.sm, textAlign: 'center' },
  list: { flexGrow: 0, flexShrink: 1, minHeight: 0 },
  listInner: { paddingBottom: space[4] },
  notificationRow: { minHeight: 88, padding: space[3] },
  group: { marginBottom: space[2], gap: space[2] },
  groupLabel: { fontSize: type.xs, fontWeight: weight.semibold, paddingTop: space[2], paddingLeft: space[3] },
  detailActions: { flexDirection: 'row', alignItems: 'stretch', gap: space[2] },
  detailActionSlot: { flex: 1, minWidth: 0 },
  noticeActions: { flexDirection: 'row', justifyContent: 'flex-end', flexWrap: 'wrap', gap: space[2] },
  noticeAction: { width: 44, height: 44, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center' },
  disabledAction: { opacity: 0.6 },
  detail: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space[2], padding: space[3], marginBottom: space[4], borderRadius: radius.lg },
  itemTitle: { flex: 1, minWidth: 0, fontSize: type.sm, fontWeight: weight.semibold },
})
