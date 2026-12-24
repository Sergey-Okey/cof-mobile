import { useCallback, useEffect, useRef, useState } from 'react'
import type { NotificationEntry } from '@/lib/notifications'
import { createNotificationPreviewCases, previewHistory, NOTIFICATION_PREVIEW_START_MS, NOTIFICATION_PREVIEW_INTERVAL_MS, NOTIFICATION_PREVIEW_DEVICE_DELAY_MS } from '@/lib/notificationPreview'
import { schedulePreviewDeviceReminder, cancelPreviewDeviceReminder } from '@/lib/deviceReminders'

export function useNotificationPreview() {
  const [active, setActive] = useState(false)
  const [rows, setRows] = useState<NotificationEntry[]>([])
  const [deviceStatus, setDeviceStatus] = useState('')
  const activeRef = useRef(false)
  const isActive = useCallback(() => activeRef.current, [])
  const generation = useRef(0)
  const timers = useRef<ReturnType<typeof setTimeout>[]>([])
  const deviceId = useRef<string | null>(null)
  const cancel = useCallback(() => {
    activeRef.current = false; generation.current += 1
    for (const timer of timers.current) clearTimeout(timer)
    timers.current = []
    if (deviceId.current) void cancelPreviewDeviceReminder(deviceId.current).catch(() => undefined)
    deviceId.current = null
  }, [])
  useEffect(() => cancel, [cancel])
  const stop = useCallback(() => { cancel(); setActive(false); setRows([]); setDeviceStatus('') }, [cancel])
  const start = useCallback(async (deliver: (item: NotificationEntry) => void) => {
    if (!__DEV__) return
    cancel(); const token = generation.current; activeRef.current = true; setActive(true); setRows(previewHistory(Date.now())); setDeviceStatus('')
    try {
      const device = await schedulePreviewDeviceReminder(NOTIFICATION_PREVIEW_DEVICE_DELAY_MS)
      if (token !== generation.current) { if (device.identifier) void cancelPreviewDeviceReminder(device.identifier).catch(() => undefined); return }
      deviceId.current = device.identifier ?? null
      setDeviceStatus(device.status === 'allowed' ? 'Системное напоминание запланировано' : 'Системные уведомления недоступны')
      console.info('[COF QA notifications] device reminder', device.status)
    } catch {
      if (token !== generation.current) return
      setDeviceStatus('Не удалось запланировать системное напоминание')
    }
    if (token !== generation.current) return
    const cases = createNotificationPreviewCases(Date.now())
    timers.current = cases.map((entry,index) => setTimeout(() => {
      if (token !== generation.current) return
      const item = { ...entry, createdAt: new Date().toISOString() }
      setRows(current => [item, ...current]); deliver(item)
      console.info('[COF QA notifications] delivered', item.kind)
    }, NOTIFICATION_PREVIEW_START_MS + index * NOTIFICATION_PREVIEW_INTERVAL_MS))
  }, [cancel])
  return { active, activeRef, isActive, rows, setRows, deviceStatus, unread: rows.filter(row => !row.readAt).length, start, stop }
}
