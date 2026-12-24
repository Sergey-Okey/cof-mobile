import { useEffect } from 'react'
import { AppState, Platform } from 'react-native'
import { syncDeviceReminders } from '@/lib/deviceReminders'
import { subscribeToReminderChanges } from '@/lib/notifications'
import { useSession } from '@/lib/session'
import { useSettings } from '@/lib/settings'

export function DeviceReminderBridge() {
  const { user, devMode, loading, restoreFailed } = useSession()
  const { settings, ready } = useSettings()
  const owner = user && !devMode && settings.deviceRemindersEnabled ? user.id : null
  useEffect(() => {
    if (Platform.OS === 'web' || !ready || loading || (restoreFailed && !user)) return
    const sync = () => { void syncDeviceReminders(owner) }
    sync()
    const state = AppState.addEventListener('change', next => { if (next === 'active') sync() })
    const remove = subscribeToReminderChanges(sync)
    return () => { state.remove(); remove() }
  }, [ready, loading, restoreFailed, owner, user])
  return null
}
