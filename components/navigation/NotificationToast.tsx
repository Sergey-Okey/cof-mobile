import { useCallback, useEffect, useState } from 'react'
import { Pressable, StyleSheet, View, type GestureResponderEvent } from 'react-native'
import { HeaderGlassSheet } from './HeaderGlassSheet'
import { PanelCloseButton } from '@/components/ui/PanelCloseButton'
import { NotificationLead } from './NotificationLead'
import { useNotificationAppearance } from './notificationAppearance'
import { radius, space } from '@/constants/theme'
import type { NewNotificationToast } from '@/lib/notificationToast'
import { notificationHapticFeedback } from '@/lib/uiFeedback'

export function NotificationToast({ toast, onDismiss, onOpen }: {
  toast: NewNotificationToast; onDismiss: (id: string) => void; onOpen: (event: GestureResponderEvent) => void
}) {
  const appearance = useNotificationAppearance()
  const [closing, setClosing] = useState(false)
  const requestDismiss = useCallback(() => setClosing(true), [])
  const finishDismiss = useCallback(() => onDismiss(toast.item.id), [onDismiss, toast.item.id])
  const { id, kind, actionKind } = toast.item
  useEffect(() => { notificationHapticFeedback({ id, kind, actionKind }) }, [id, kind, actionKind])
  useEffect(() => {
    if (closing) return
    const timer = setTimeout(requestDismiss, 6500)
    return () => clearTimeout(timer)
  }, [toast.item.id, closing, requestDismiss])
  return <HeaderGlassSheet presentation="toast" maxHeight={255} cornerRadius={radius.dock} tintColor={appearance.glassTint} testID="cof-notification-toast" onClose={requestDismiss} closing={closing} onClosed={finishDismiss} style={styles.surface}>
    <View style={styles.row}>
      <Pressable onPress={onOpen} accessibilityRole="button" accessibilityLabel={'Открыть уведомление ' + toast.item.title} style={styles.link}>
        <NotificationLead item={toast.item} toast count={toast.count} />
      </Pressable>
      <PanelCloseButton testID="cof-notification-toast-close" label="Скрыть уведомление" onPress={requestDismiss} />
    </View>
  </HeaderGlassSheet>
}
const styles = StyleSheet.create({
  surface: { padding: space[4] },
  row: { flexDirection: 'row', alignItems: 'center', gap: space[2] },
  link: { flex: 1, minWidth: 0 },
})
