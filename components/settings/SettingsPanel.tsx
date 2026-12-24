import { Alert } from '@/lib/alert'
import { LiquidButton } from '@/components/ui/LiquidButton'
import { ThemeSwitch } from '@/components/ui/ThemeSwitch'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useIsFocused, router, type Href } from 'expo-router'
import PaletteIcon from 'lucide-react-native/dist/esm/icons/palette.mjs'
import BellIcon from 'lucide-react-native/dist/esm/icons/bell-ring.mjs'
import SlidersIcon from 'lucide-react-native/dist/esm/icons/sliders-horizontal.mjs'
import TagsIcon from 'lucide-react-native/dist/esm/icons/tags.mjs'
import HardDriveIcon from 'lucide-react-native/dist/esm/icons/hard-drive.mjs'
import ChevronRight from 'lucide-react-native/dist/esm/icons/chevron-right.mjs'
import ChevronLeft from 'lucide-react-native/dist/esm/icons/chevron-left.mjs'
import Check from 'lucide-react-native/dist/esm/icons/check.mjs'
import {
  ActivityIndicator,
  AppState,
  BackHandler,
  Linking,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native'

import { Card } from '@/components/ui/Card'
import { TagManager } from '@/components/settings/TagManager'
import { radius, space, type, weight } from '@/constants/theme'
import { GlassSegments } from '@/components/ui/GlassSegments'
import { PageBlock } from '@/components/ui/WorkspaceMotion'
import { AppearanceGate } from './AppearanceGate'
import { TimiAvatar } from '@/components/timi/TimiAvatar'
import { normalizeTimiAvatar, TIMI_AVATAR_OPTIONS } from '@/components/timi/timiAvatarShape'
import { NATIVE_SUBSCRIPTIONS_VISIBLE, subscriptionLabel, useSubscriptionAccess } from '@/lib/subscription'
import { ApiError, apiRead, apiRequest } from '@/lib/api'
import { exportBackup, importBackup, selectBackupPayload, resetWorkspace, restoreServerBackup } from '@/lib/backup'

import { getDeviceReminderPermission, requestDeviceReminderPermission } from '@/lib/deviceReminders'
import { useSession } from '@/lib/session'
import { useSettings } from '@/lib/settings'
import { ACCENT_COLORS, normalizeAccentColor } from '@/lib/settingsColors'
import { useTheme } from '@/lib/theme'
import { useWorkspace } from '@/lib/workspace'

export type SettingsSection = 'Оформление' | 'Уведомления' | 'Поведение' | 'Теги' | 'Данные'
const GROUPS = [
  { title: 'Приложение', items: [{ label: 'Оформление', Icon: PaletteIcon }, { label: 'Уведомления', Icon: BellIcon }, { label: 'Поведение', Icon: SlidersIcon }] },
  { title: 'Рабочее пространство', items: [{ label: 'Теги', Icon: TagsIcon }] },
  { title: 'Данные и доступ', items: [{ label: 'Данные', Icon: HardDriveIcon }] },
] as const
const themeOptions = [{ key: 'system', label: 'Системная' }, { key: 'light', label: 'Светлая' }, { key: 'dark', label: 'Тёмная' }] as const

function ThemePreview({ scheme }: { scheme: 'dark' | 'light' | 'system' }) {
  const tones = scheme === 'system' ? ['dark', 'light'] : [scheme]
  return <View pointerEvents="none" style={styles.themePreview} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
    {tones.map(tone => <View key={tone} style={[styles.themeHalf, { backgroundColor: tone === 'dark' ? '#171717' : '#f5f5f5' }]}>
      <View style={[styles.themeBar, { backgroundColor: tone === 'dark' ? '#343434' : '#dedede' }]} />
      <View style={styles.themeBlocks}>
        {[0, 1, 2].map(n => <View key={n} style={[styles.themeBlock, { backgroundColor: tone === 'dark' ? '#343434' : '#dedede' }]} />)}
      </View>
    </View>)}
  </View>
}
function SectionTitle({ children }: { children: string }) {
  const { palette } = useTheme()
  return (
    <Text style={[styles.sectionTitle, { color: palette.textSecondary }]}>{children}</Text>
  )
}

function RowSwitch({
  label,
  hint,
  value,
  onValueChange,
  disabled,
}: {
  label: string
  hint?: string
  value: boolean
  onValueChange: (value: boolean) => void
  disabled?: boolean
}) {
  const { palette } = useTheme()
  return (
    <View style={styles.switchRow}>
      <View style={styles.switchCopy}>
        <Text style={[styles.switchLabel, { color: palette.text }]}>{label}</Text>
        {hint ? <Text style={[styles.switchHint, { color: palette.textSecondary }]}>{hint}</Text> : null}
      </View>
      <ThemeSwitch accessibilityLabel={label}
        value={value}
        disabled={disabled}
        onValueChange={onValueChange}
      />
    </View>
  )
}

function ActionButton({
  label,
  onPress,
  busy,
  disabled,
}: {
  label: string
  onPress: () => void
  busy?: boolean
  disabled?: boolean
}) {
  const { palette } = useTheme()
  return (
    <LiquidButton accessibilityRole="button" surface="plain" onPress={onPress} disabled={disabled || busy}
      style={[styles.actionBtn, { backgroundColor: palette.surface2 }, (disabled || busy) && styles.disabled]}>
      {busy ? (
        <ActivityIndicator size="small" color={palette.textSecondary} />
      ) : (
        <Text style={[styles.actionText, { color: palette.textSecondary }]}>{label}</Text>
      )}
    </LiquidButton>
  )
}

export function SettingsPanel({ section, onSectionChange }: { section: SettingsSection | null; onSectionChange: (value: SettingsSection | null) => void }) {
  const { user, devMode, signOut } = useSession()
  const focused = useIsFocused()
  const access = useSubscriptionAccess(NATIVE_SUBSCRIPTIONS_VISIBLE && (section === 'Оформление' || section === 'Данные'))
  const openPlans = () => router.push('/subscription' as Href)
  useEffect(() => {
    if (!section || !focused) return
    const handle = BackHandler.addEventListener('hardwareBackPress', () => { onSectionChange(null); return true })
    return () => handle.remove()
  }, [focused, section, onSectionChange])
  const { settings, ready, update } = useSettings()
  const { palette, resolved, mode, setThemeMode } = useTheme()
  const { data, refresh, applyPatch } = useWorkspace()
  const [devicePermission, setDevicePermission] = useState<boolean | null>(null)
  const [requestingDevice, setRequestingDevice] = useState(false)
  useEffect(() => {
    if (section !== 'Уведомления' || Platform.OS === 'web' || !user || devMode) return
    let live = true
    const check = () => { void getDeviceReminderPermission().then(allowed => { if (live) setDevicePermission(allowed) }).catch(() => undefined) }
    check()
    const state = AppState.addEventListener('change', next => { if (next === 'active') check() })
    return () => { live = false; state.remove() }
  }, [devMode, section, user])
  const changeDeviceReminders = async (enable: boolean) => {
    if (!enable) { update({ deviceRemindersEnabled: false }); return }
    if (!user || devMode || requestingDevice) return
    setRequestingDevice(true)
    try {
      const permission = await requestDeviceReminderPermission()
      setDevicePermission(permission === 'allowed')
      if (permission === 'allowed') update({ deviceRemindersEnabled: true })
      else if (permission === 'settings') Alert.alert('Уведомления выключены', 'Разреши уведомления для приложения в системных настройках.', [
        { text: 'Не сейчас', style: 'cancel' }, { text: 'Открыть настройки', onPress: () => { void Linking.openSettings().catch(() => undefined) } },
      ])
    } catch { Alert.alert('Не удалось проверить разрешение', 'Попробуй ещё раз позже.') }
    finally { setRequestingDevice(false) }
  }

  const [customAccent, setCustomAccent] = useState('')
  const [busyAction, setBusyAction] = useState<'import' | 'restore' | 'reset' | 'delete' | null>(null)
  const backupOwner = section === 'Данные' && focused && !devMode ? user?.id ?? '' : ''
  const backupRequest = useRef<AbortController | null>(null)
  const [backup, setBackup] = useState<{ owner: string; state: 'loading' | 'ready' | 'missing' | 'error'; date: string }>({ owner: '', state: 'loading', date: '' })
  const loadBackup = useCallback(async () => {
    if (!backupOwner) return
    backupRequest.current?.abort()
    const request = new AbortController()
    backupRequest.current = request
    setBackup({ owner: backupOwner, state: 'loading', date: '' })
    try {
      const result = await apiRead<{ exportedAt: string }>('/api/backup?metadata=1', request)
      if (backupRequest.current !== request) return
      setBackup({ owner: backupOwner, state: result.exportedAt ? 'ready' : 'missing', date: result.exportedAt ?? '' })
    } catch (error) {
      if (backupRequest.current === request) setBackup({ owner: backupOwner, state: error instanceof ApiError && error.status === 404 ? 'missing' : 'error', date: '' })
    } finally { if (backupRequest.current === request) backupRequest.current = null }
  }, [backupOwner])
  useEffect(() => {
    const timer = setTimeout(() => { if (backupOwner) void loadBackup() }, 0)
    return () => { clearTimeout(timer); const request = backupRequest.current; backupRequest.current = null; request?.abort() }
  }, [backupOwner, loadBackup])
  const backupState = backupOwner && backup.owner === backupOwner ? backup.state : 'loading'
  const backupDate = backupOwner && backup.owner === backupOwner ? backup.date : ''


  const tasks = useMemo(() => data?.tasks?.tasks ?? [], [data])

  const stats = useMemo(
    () => ({
      tasks: tasks.filter((task) => task.type !== 'HABIT').length,
      habits: tasks.filter((task) => task.type === 'HABIT').length,
      boards: data?.branches?.boards?.length ?? 0,
      deleted: data?.tasks?.deletedTasks?.length ?? 0,
    }),
    [tasks, data],
  )

  const accentPreview = (value: string) =>
    value === ACCENT_COLORS[0].value && resolved === 'dark' ? '#ffffff' : value
  const accentLabel = (() => {
    const index = ACCENT_COLORS.findIndex((color) => color.value === settings.accentColor)
    if (index === 0) return resolved === 'dark' ? 'Белый' : 'Графитовый'
    if (index > 0) return ACCENT_COLORS[index].name
    return 'Пользовательский'
  })()

  const recordBackup = () => update({ lastBackupDate: new Date().toISOString() })

  const showMessage = (title: string, message: string) => Alert.alert(title, message)

  const runExport = async () => {
    if (!data) return showMessage('Экспорт', 'Данные ещё не загружены')
    try {
      const mode = await exportBackup(data)
      recordBackup()
      showMessage(
        'Экспорт JSON',
        mode === 'shared'
          ? 'Файл готов: выберите, куда его сохранить.'
          : 'JSON скопирован в буфер обмена.',
      )
    } catch {
      showMessage('Экспорт', 'Не получилось сохранить файл')
    }
  }

  const runImport = async () => {
    if (!user && !devMode) return
    setBusyAction('import')
    try {
      if (devMode) {
        const local = await selectBackupPayload()
        if (!local) return
        await applyPatch(() => local.workspace)
        showMessage('Импорт', 'JSON восстановлен только в локальной среде Dev')
        return
      }
      if (!user) return
      const imported = await importBackup(user.id)
      if (!imported) return
      await refresh()
      recordBackup()
      void loadBackup()
      showMessage('Импорт', 'Данные восстановлены из файла')
    } catch (cause) {
      showMessage('Импорт', cause instanceof Error ? cause.message : 'Не удалось прочитать файл')
    } finally {
      setBusyAction(null)
    }
  }

  const runRestore = () => {
    if (!user || backupState !== 'ready') return
    const run = async () => {
      setBusyAction('restore')
      try {
        await restoreServerBackup(user.id)
        await refresh()
        recordBackup()
        void loadBackup()
        showMessage('Восстановление', 'Данные восстановлены из последней копии')
      } catch (cause) {
        showMessage(
          'Восстановление',
          cause instanceof Error ? cause.message : 'Копия не найдена',
        )
      } finally {
        setBusyAction(null)
      }
    }
    if (!settings.confirmDangerActions) {
      void run()
      return
    }
    Alert.alert('Восстановление из копии', 'Заменить текущие данные последней копией?', [
      { text: 'Отмена', style: 'cancel' },
      { text: 'Восстановить', onPress: () => void run() },
    ])
  }

  const runReset = () => {
    if ((!user && !devMode) || !data) return
    const run = async () => {
      setBusyAction('reset')
      try {
        if (devMode) await applyPatch(current => ({ ...current, tasks: { tasks: [], completionLog: [], completedTasksHistory: [] }, branches: { boards: [], branches: [], edges: [] }, tags: { tags: [] }, rewards: { rewards: [] }, user: { ...current.user, leaguePoints: 0, completedTasksCount: 0 } }))
        else if (user) { await resetWorkspace(user.id, data); await refresh() }
        showMessage('Сброс', 'Данные удалены. Профиль и вход сохранились.')
      } catch (cause) {
        showMessage('Сброс', cause instanceof Error ? cause.message : 'Не удалось сбросить')
      } finally {
        setBusyAction(null)
      }
    }
    const message = 'Удалить задачи, доску, теги и прогресс? Профиль и вход сохранятся.'
    if (!settings.confirmDangerActions) {
      void run()
      return
    }
    Alert.alert('Сброс данных', message, [
      { text: 'Отмена', style: 'cancel' },
      { text: 'Сбросить всё', style: 'destructive', onPress: () => void run() },
    ])
  }

  const removeProfile = () => {
    if (busyAction) return
    const action = async () => {
      setBusyAction('delete')
      try {
        if (devMode) {
          await applyPatch(current => ({ ...current, user: { ...current.user, profile: { name: 'Разработчик' } } }))
          showMessage('Профиль', 'Локальный профиль очищен')
        } else if (user) {
          await apiRequest<{ success: boolean }>('/api/auth/account', { method: 'DELETE' })
          await signOut()
        }
      } catch {
        showMessage('Профиль', 'Не удалось ' + (devMode ? 'очистить профиль' : 'удалить аккаунт'))
      } finally { setBusyAction(null) }
    }
    Alert.alert(devMode ? 'Очистить локальный профиль?' : 'Удалить аккаунт безвозвратно?',
      devMode ? 'Задачи останутся на этом устройстве.' : 'Будут удалены профиль, доски, задачи, теги и история Тими. Восстановление невозможно.',
      [{ text: 'Отмена', style: 'cancel' }, { text: devMode ? 'Очистить' : 'Удалить аккаунт', style: 'destructive', onPress: () => void action() }])
  }

  const applyCustomAccent = () => {
    const value = normalizeAccentColor(customAccent)
    if (value) update({ accentColor: value })
    setCustomAccent('')
  }

  if (!ready || (!user && !devMode)) {
    return (
      <View style={styles.card}>
        <Text style={[styles.muted, { color: palette.textMuted }]}>
          {ready ? 'Войдите в аккаунт, чтобы редактировать настройки' : 'Загружаем настройки…'}
        </Text>
      </View>
    )
  }

  const lastBackupText = devMode ? 'Локальная среда: экспорт и импорт JSON без сервера' : backupState === 'ready' ? new Date(backupDate).toLocaleString('ru-RU') : backupState === 'error' ? 'Не удалось проверить наличие копии' : backupState === 'missing' ? 'Резервная копия ещё не создавалась' : 'Проверяем наличие копии…'

  if (!section) return (
    <View style={styles.overview} testID="settings-overview">
      {GROUPS.map((group, index) => (
        <PageBlock key={group.title} order={index} style={styles.group}>
          <Text style={[styles.overviewTitle, { color: palette.textSecondary }]}>{group.title}</Text>
          <Card noPadding style={styles.list}>
            {group.items.map(({ label, Icon }) => (
              <LiquidButton key={label} accessibilityRole="button" surface="plain"
                style={({ pressed }) => [styles.navRow, pressed && { backgroundColor: palette.surface2 }]}
                onPress={() => onSectionChange(label)}>
                <View style={[styles.navIcon, { backgroundColor: palette.surface2 }]}><Icon size={18} color={palette.text} /></View>
                <Text style={[styles.navTitle, { color: palette.text }]}>{label}</Text>
                <ChevronRight size={18} color={palette.textSecondary} />
              </LiquidButton>
            ))}
          </Card>
        </PageBlock>
      ))}
    </View>
  )

  return (
    <View style={styles.stack} key={section} testID="settings-detail">
      <LiquidButton accessibilityRole="button" surface="plain" onPress={() => onSectionChange(null)} style={styles.back}>
        <ChevronLeft size={18} color={palette.text} /><Text style={[styles.navTitle, { color: palette.text }]}>Настройки</Text>
      </LiquidButton>
      <Text accessibilityRole="header" style={[styles.detailTitle, { color: palette.text }]}>{section}</Text>
      {section === 'Оформление' && <>
      {NATIVE_SUBSCRIPTIONS_VISIBLE && access.pending ? <Text style={[styles.muted, { color: palette.textSecondary }]}>Проверяем подписку…</Text> :
      NATIVE_SUBSCRIPTIONS_VISIBLE && access.failed ? <Card style={styles.card}><Text accessibilityRole="alert" style={[styles.muted, { color: palette.textSecondary }]}>Не удалось проверить подписку.</Text><ActionButton label="Повторить проверку" onPress={() => void access.refresh()} /></Card> :
      NATIVE_SUBSCRIPTIONS_VISIBLE && !access.hasAccess ? <AppearanceGate onOpenPlans={openPlans} /> :
      <Card order={1} style={styles.card}>
        <Text style={[styles.switchLabel, { color: palette.text }]}>Тема</Text>
        <Text style={[styles.switchHint, { color: palette.textSecondary }]}>Применяется сразу</Text>
        <View style={styles.themeRow}>
          {themeOptions.map(({ key, label }) => <Pressable key={key} testID={"cof-theme-" + key} accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ selected: mode === key }}
            style={({ pressed }) => [styles.themeOption, { borderColor: mode === key ? palette.text : 'transparent', backgroundColor: palette.surface2 }, pressed && { opacity: 0.8 }]}
            onPress={() => setThemeMode(key)}>
            <ThemePreview scheme={key} />
            <View pointerEvents="none" style={styles.themeLabel}><Text numberOfLines={1} adjustsFontSizeToFit style={[styles.switchHint, { color: palette.text }]}>{label}</Text>
              {mode === key && <Check size={12} color={palette.text} />}</View>
          </Pressable>)}
        </View>
        <View style={styles.accentBlock}>
          <Text style={[styles.switchLabel, { color: palette.text }]}>Акцент</Text>
          <Text style={[styles.switchHint, { color: palette.textSecondary }]}>{accentLabel}</Text>
          <Text style={[styles.switchHint, { color: palette.textSecondary }]}>Системные</Text>
          <View style={styles.accentRow}>
            {ACCENT_COLORS.map((color) => {
              const active = settings.accentColor === color.value
              return (
                <Pressable
                  key={color.value}
                  accessibilityLabel={`Акцент ${color.name}`}
                  accessibilityRole="button"
                  onPress={() => update({ accentColor: color.value })}
                  style={[styles.accentDot, active && { borderColor: palette.text }]}
                >
                  <View
                    style={[styles.accentFill, { backgroundColor: accentPreview(color.value) }]}
                  />
                </Pressable>
              )
            })}
          </View>
          <Text style={[styles.switchHint, { color: palette.textSecondary }]}>Свои</Text>
          <View style={styles.accentInputRow}>
            <TextInput
              value={customAccent}
              onChangeText={setCustomAccent}
              placeholder="Свой цвет: #7C3AED"
              placeholderTextColor={palette.textMuted}
              autoCapitalize="none"
              style={[
                styles.input,
                styles.accentInput,
                { color: palette.text, backgroundColor: palette.uiBorder, borderColor: palette.uiBorder },
              ]}
              onSubmitEditing={applyCustomAccent}
            />
            <ActionButton
              label="Применить"
              onPress={applyCustomAccent}
              disabled={!normalizeAccentColor(customAccent)}
            />
          </View>
        </View>
        <View style={styles.avatarHeading}><TimiAvatar size={28} /><Text style={[styles.switchLabel, { color: palette.text }]}>Иконка Тими</Text></View>
        <GlassSegments options={TIMI_AVATAR_OPTIONS.map(option => ({ key: option.value, label: option.label }))} value={normalizeTimiAvatar(data?.settings?.timiAvatarStyle)} onChange={value => { void applyPatch(current => ({ ...current, settings: { ...current.settings, timiAvatarStyle: value } })).catch(() => showMessage('Оформление', 'Не удалось сохранить иконку Тими')) }} />
        <ActionButton
          label="Сбросить оформление"
          onPress={() => {
            update({ theme: 'system', accentColor: ACCENT_COLORS[0].value, uiDensity: 'comfortable' })
            void applyPatch(current => ({ ...current, settings: { ...current.settings, timiAvatarStyle: 'sphere' } })).catch(() => showMessage('Оформление', 'Не удалось сбросить иконку Тими'))
          }}
        />
      </Card>}
      </>}
      {section === 'Поведение' && <>
      <SectionTitle>Интерфейс и отклик</SectionTitle>
      <Card order={1} style={styles.card}>
        <RowSwitch label="Анимации" value={settings.animationsEnabled} onValueChange={value => update({ animationsEnabled: value })} />
        <RowSwitch
          label="Звуки действий"
          hint="Сигналы задач и предупреждений"
          value={settings.soundEnabled}
          onValueChange={(value) => update({ soundEnabled: value })}
        />
        <RowSwitch
          label="Вибрация"
          hint="Тактильный отклик устройства"
          value={settings.hapticsEnabled}
          onValueChange={(value) => update({ hapticsEnabled: value })}
        />
      </Card>
      <SectionTitle>Подтверждения</SectionTitle>
      <Card style={styles.card}>
        <RowSwitch
          label="Подтверждать опасные действия"
          hint="Подтверждение сброса и удаления"
          value={settings.confirmDangerActions}
          onValueChange={(value) => update({ confirmDangerActions: value })}
        />
      </Card>

      </>}
      {section === 'Уведомления' && <>
      <Card order={1} style={styles.card}>
        <RowSwitch label="Получать уведомления" hint="События в центре уведомлений"
          value={settings.notificationsEnabled} onValueChange={value => update({ notificationsEnabled: value })} />
        {Platform.OS !== 'web' && !devMode && !!user && <RowSwitch
          label="Напоминания на телефоне"
          hint={settings.deviceRemindersEnabled && devicePermission === false ? 'Нет системного разрешения' : 'Разовые личные напоминания'}
          value={settings.deviceRemindersEnabled && devicePermission !== false}
          disabled={requestingDevice}
          onValueChange={(value) => { void changeDeviceReminders(value) }}
        />}

      </Card>
      {!devMode && <Card order={2} style={styles.card}>
        <Text style={[styles.switchLabel, { color: palette.text }]}>Напоминания Тими</Text>
        <Text style={[styles.muted, { color: palette.textSecondary }]}>Важные события и личные напоминания.</Text>
      </Card>}
      </>}
      {section === 'Теги' && <>
      <Card order={1} style={styles.card}>
        <TagManager />
      </Card>

      </>}
      {section === 'Данные' && <>
      <Card order={1} style={styles.card}>
        <View style={styles.statsGrid}>
          {(
            [
              { value: stats.tasks, label: 'задач' },
              { value: stats.habits, label: 'привычек' },
              { value: stats.boards, label: 'досок' },
              { value: stats.deleted, label: 'в корзине' },
            ] as const
          ).map((item) => (
            <View
              key={item.label}
              style={styles.statCell}
            >
              <Text style={[styles.statValue, { color: palette.text }]}>{item.value}</Text>
              <Text style={[styles.statLabel, { color: palette.textSecondary }]}>{item.label}</Text>
            </View>
          ))}
        </View>
        <RowSwitch
          label="Резервная копия при выходе"
          disabled={devMode}
          hint={devMode ? 'Серверные копии требуют аккаунта' : 'Данные сохраняются на сервере'}
          value={settings.autoBackup}
          onValueChange={(value) => update({ autoBackup: value })}
        />
        <View style={styles.switchRow}>
          <View style={styles.switchCopy}>
            <Text style={[styles.switchLabel, { color: palette.text }]}>Последняя резервная копия</Text>
            <Text style={[styles.switchHint, { color: palette.textSecondary }]}>
              {lastBackupText}
            </Text>
          </View>
        </View>
        {backupState === 'error' ? <ActionButton label="Повторить проверку" onPress={() => void loadBackup()} /> : <ActionButton label="Восстановить из копии" onPress={runRestore} busy={busyAction === 'restore'} disabled={devMode || backupState !== 'ready' || (Boolean(busyAction) && busyAction !== 'restore')} />}
        <View style={styles.actionGrid}>
          <View style={styles.actionCell}><ActionButton label="Экспорт в JSON" onPress={runExport} disabled={Boolean(busyAction)} /></View>
          <View style={styles.actionCell}><ActionButton label="Импорт из JSON" onPress={() => void runImport()} busy={busyAction === 'import'} disabled={Boolean(busyAction) && busyAction !== 'import'} /></View>
        </View>
        {NATIVE_SUBSCRIPTIONS_VISIBLE && <>
        <View style={styles.switchRow}><View style={styles.switchCopy}><Text style={[styles.switchLabel, { color: palette.text }]}>Доступ</Text><Text style={[styles.switchHint, { color: palette.textSecondary }]}>{devMode ? 'Dev' : access.pending ? 'Проверяем подписку…' : access.failed ? 'Не удалось проверить подписку' : subscriptionLabel(access.entitlement)}</Text></View></View>
        {access.failed ? <ActionButton label="Повторить проверку" onPress={() => void access.refresh()} /> : !access.pending && !access.hasAccess && <ActionButton label="Сравнить тарифы" onPress={openPlans} />}
        {!devMode && access.hasAccess && !access.entitlement?.permanent && <ActionButton label="Как отключить автопродление" onPress={() => { void Linking.openURL('https://cof-board.com/terms#refund').catch(() => undefined) }} />}
        </>}
        <View style={styles.dangerRow}>
          <SectionTitle>Опасные действия</SectionTitle>
          <View style={styles.switchCopy}>
            <Text style={[styles.dangerText, { color: palette.danger }]}>Сброс данных</Text>
            <Text style={[styles.switchHint, { color: palette.textMuted }]}>
              Удалит задачи, доски, теги и прогресс. Профиль сохранится.
            </Text>
          </View>
          <Pressable
            onPress={runReset}
            disabled={Boolean(busyAction)}
            style={({ pressed }) => [
              styles.dangerBtn,
              { borderColor: palette.danger },
              pressed && { backgroundColor: 'rgba(255,77,77,0.12)' },
            ]}
          >
            {busyAction === 'reset' ? (
              <ActivityIndicator size="small" color={palette.danger} />
            ) : (
              <Text style={[styles.dangerBtnText, { color: palette.danger }]}>Сбросить данные</Text>
            )}
          </Pressable>
        </View>
        <LiquidButton accessibilityRole="button" disabled={Boolean(busyAction)} onPress={removeProfile} style={[styles.dangerBtn, { borderColor: palette.danger }]}>
          {busyAction === 'delete' ? <ActivityIndicator size="small" color={palette.danger} /> : <Text style={[styles.dangerBtnText, { color: palette.danger }]}>{devMode ? 'Очистить профиль' : 'Удалить аккаунт'}</Text>}
        </LiquidButton>
      </Card>
      </>}
    </View>
  )
}

const styles = StyleSheet.create({
  stack: { gap: space[3] },
  overview: { gap: space[4] },
  group: { gap: space[2] },
  overviewTitle: { paddingHorizontal: space[5], fontSize: type.sm, fontWeight: weight.medium },
  list: { borderRadius: radius.card, padding: space[4], gap: space[1] },
  navRow: { minHeight: 60, flexDirection: 'row', alignItems: 'center', paddingHorizontal: space[2], paddingVertical: space[3], gap: space[3], borderRadius: radius.card - space[4] },
  navIcon: { width: 32, height: 32, borderRadius: radius.xs, alignItems: 'center', justifyContent: 'center' },
  navTitle: { flex: 1, fontSize: type.md, fontWeight: weight.medium },
  back: { flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', minHeight: 44, gap: space[2], paddingHorizontal: space[2] },
  detailTitle: { fontSize: type['2xl'], fontWeight: weight.bold },
  themeRow: { flexDirection: 'row', gap: space[2] },
  themeOption: { flex: 1, minWidth: 0, borderWidth: StyleSheet.hairlineWidth, borderRadius: radius.card - space[5], padding: space[1], gap: space[1] },
  themePreview: { flexDirection: 'row', borderRadius: radius.card - space[5] - space[1], overflow: 'hidden', height: 56 },
  themeHalf: { flex: 1, padding: 5, gap: 5 },
  themeBar: { height: 6, borderRadius: 3 },
  themeBlocks: { flexDirection: 'row', flex: 1, gap: 3 },
  themeBlock: { flex: 1, borderRadius: 4 },
  themeLabel: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', minHeight: 28, gap: 3 },
  avatarHeading: { flexDirection: 'row', alignItems: 'center', gap: space[2] },
  sectionTitle: {
    fontSize: type.sm,
    fontWeight: weight.semibold,
    letterSpacing: 0,
    marginTop: space[3],
    marginBottom: space[1],
  },
  card: { borderRadius: radius.card, padding: space[5], gap: space[3] },
  muted: { fontSize: type.xs, lineHeight: 18 },
  input: {
    borderRadius: radius.md,
    paddingHorizontal: space[3],
    paddingVertical: space[2],
    minHeight: 44,
    fontSize: type.sm,
  },
  inputMultiline: { minHeight: space[12], textAlignVertical: 'top' },
  button: {
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 48,
    borderRadius: radius.pill,
  },
  disabled: { opacity: 0.45 },
  buttonText: { fontSize: type.sm, fontWeight: weight.semibold },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[3],
    paddingVertical: space[2],
  },
  switchCopy: { flex: 1, gap: 2 },
  switchLabel: { fontSize: type.sm, fontWeight: weight.medium },
  switchHint: { fontSize: type.xs },
  groupLabel: { fontSize: type.xs - 1, fontWeight: weight.semibold, letterSpacing: 0.8, marginTop: space[1] },
  accentBlock: { gap: space[2] },
  accentRow: { flexDirection: 'row', flexWrap: 'wrap', gap: space[3] },
  accentDot: {
    width: space[8],
    height: space[8],
    borderRadius: radius.pill,
    borderWidth: 2,
    borderColor: 'transparent',
    alignItems: 'center',
    justifyContent: 'center',
  },
  accentFill: { width: '78%', height: '78%', borderRadius: radius.pill },
  accentInputRow: { flexDirection: 'row', alignItems: 'center', gap: space[2] },
  accentInput: { flex: 1 },
  statsGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: space[2] },
  statCell: {
    flexBasis: '47%',
    flexGrow: 1,
    padding: space[2],
    gap: 2,
  },
  statValue: { fontSize: type.xl, fontWeight: weight.bold },
  statLabel: { fontSize: type.xs },
  actionGrid: { flexDirection: 'row', gap: space[2] },
  actionCell: { flex: 1, minWidth: 0 },
  actionBtn: {
    minHeight: 44,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: space[3],
  },
  actionText: { fontSize: type.sm, fontWeight: weight.semibold, textAlign: 'center' },
  dangerRow: {
    gap: space[2],
    paddingTop: space[3],
  },
  dangerText: { fontSize: type.sm, fontWeight: weight.semibold },
  dangerBtn: {
    minHeight: space[10],
    paddingHorizontal: space[4],
    borderRadius: radius.pill,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dangerBtnText: { fontSize: type.sm, fontWeight: weight.semibold },
});
