import { Platform } from 'react-native'
import { AndroidImportance, IosAuthorizationStatus } from 'expo-notifications'
import * as Notifications from 'expo-notifications'
import { apiRead } from './api'
import { DEVICE_REMINDER_SCOPE, planDeviceReminders, type ServerReminder } from './deviceReminderPlan'
import { NOTIFICATION_PREVIEW_SCOPE } from './notificationPreview'

const channelId = 'cof-personal-reminders'
let work = Promise.resolve()
let version = 0

Notifications.setNotificationHandler({
  handleNotification: async (notification) => {
    const managed = notification.request.content.data?.scope === DEVICE_REMINDER_SCOPE || (__DEV__ && notification.request.content.data?.scope === NOTIFICATION_PREVIEW_SCOPE)
    return { shouldShowBanner: managed, shouldShowList: managed, shouldPlaySound: false, shouldSetBadge: false }
  },
})

async function ensureChannel() {
  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync(channelId, {
      name: 'Личные напоминания COF',
      importance: AndroidImportance.DEFAULT,
    })
  }
}

function allowed(permission: Notifications.NotificationPermissionsStatus) {
  return permission.granted || permission.ios?.status === IosAuthorizationStatus.PROVISIONAL
}

export async function getDeviceReminderPermission(): Promise<boolean> {
  return allowed(await Notifications.getPermissionsAsync())
}

export async function requestDeviceReminderPermission(): Promise<'allowed' | 'denied' | 'settings' | 'unsupported'> {
  await ensureChannel()
  const current = await Notifications.getPermissionsAsync()
  if (allowed(current)) return 'allowed'
  if (!current.canAskAgain) return 'settings'
  const next = await Notifications.requestPermissionsAsync({
    ios: { allowAlert: true, allowSound: false, allowBadge: false },
  })
  return allowed(next) ? 'allowed' : next.canAskAgain ? 'denied' : 'settings'
}

export function syncDeviceReminders(owner: string | null) {
  const generation = ++version
  const live = () => generation === version
  work = work.catch(() => undefined).then(async () => {
    if (!live()) return
    const list = async () => (await Notifications.getAllScheduledNotificationsAsync())
      .map(row => ({ identifier: row.identifier, data: row.content.data }))
    const permission = owner ? await Notifications.getPermissionsAsync() : null
    const enabledOwner = owner && permission && allowed(permission) ? owner : null
    const cancel = async (ids: string[]) => {
      for (const id of ids) {
        if (!live()) return
        await Notifications.cancelScheduledNotificationAsync(id)
      }
    }
    const current = await list()
    if (!live()) return
    await cancel(planDeviceReminders(enabledOwner, null, current, Date.now()).cancel)
    if (!enabledOwner || !live()) return
    const response = await apiRead<{ reminders: ServerReminder[] }>('/api/reminders', new AbortController())
    if (!live() || !Array.isArray(response.reminders)) return
    await ensureChannel()
    const { cancel: outdated, add } = planDeviceReminders(enabledOwner, response.reminders, await list(), Date.now())
    if (!live()) return
    await cancel(outdated)
    for (const item of add) {
      if (!live()) return
      if (item.at <= Date.now() + 1500) continue
      const identifier = await Notifications.scheduleNotificationAsync({
        content: {
          title: 'COF · Напоминание',
          body: 'Открой COF, чтобы посмотреть детали.',
          data: { scope: DEVICE_REMINDER_SCOPE, owner: enabledOwner, id: item.id, at: item.at },
        },
        trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: item.at, channelId },
      })
      if (!live()) await Notifications.cancelScheduledNotificationAsync(identifier)
    }
  })
  return work.catch(() => undefined)
}

/** Only development previews use this separate scope; real reminder reconciliation never touches it. */
export async function schedulePreviewDeviceReminder(delayMs: number): Promise<{ status: 'allowed' | 'denied' | 'settings' | 'unsupported'; identifier?: string }> {
  if (!__DEV__) return { status: 'unsupported' }
  const status = await requestDeviceReminderPermission()
  if (status !== 'allowed') return { status }
  const identifier = await Notifications.scheduleNotificationAsync({
    content: { title: 'COF · Напоминание', body: '[Тест] Открой COF, чтобы посмотреть детали.', data: { scope: NOTIFICATION_PREVIEW_SCOPE } },
    trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: Date.now() + delayMs, channelId },
  })
  return { status, identifier }
}
export async function cancelPreviewDeviceReminder(identifier: string) {
  if (!__DEV__) return
  const scheduled = await Notifications.getAllScheduledNotificationsAsync()
  if (scheduled.some(row => row.identifier === identifier && row.content.data?.scope === NOTIFICATION_PREVIEW_SCOPE)) await Notifications.cancelScheduledNotificationAsync(identifier)
}
