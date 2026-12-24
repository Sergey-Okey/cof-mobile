import { useSyncExternalStore } from 'react'
import { Modal, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native'
import Animated from 'react-native-reanimated'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { GlassSurface } from '@/components/ui/GlassSurface'
import { LiquidButton } from '@/components/ui/LiquidButton'
import { usePanelEntrance } from '@/components/ui/WorkspaceMotion'
import { radius, space, type, weight } from '@/constants/theme'
import { useTheme } from '@/lib/theme'
import { webAlertQueue } from '@/lib/alert'
import type { AppAlertRequest } from '@/lib/alertQueue'
import { EDITOR_INSET, EDITOR_CONTROL_RADIUS } from './editorMetrics'

/** Only RN Web needs a host; native iOS/Android keep their actual system alerts. */
export function WebAlertHost() {
  return Platform.OS === 'web' ? <WebAlertSubscriber /> : null
}

function WebAlertSubscriber() {
  const request = useSyncExternalStore(webAlertQueue.subscribe, webAlertQueue.getSnapshot, webAlertQueue.getSnapshot)
  return request ? <AlertPanel key={request.id} request={request} /> : null
}

function AlertPanel({ request }: { request: AppAlertRequest }) {
  const { palette } = useTheme()
  const insets = useSafeAreaInsets()
  const entrance = usePanelEntrance(true, 'bottom')
  const vertical = request.buttons.length > 2
  const dismiss = () => { webAlertQueue.dismiss(request.id) }
  return (
    <Modal visible transparent animationType="none" presentationStyle="overFullScreen" onRequestClose={dismiss}>
      <View style={[styles.overlay, { paddingTop: Math.max(insets.top, space[2]) }]}>
        {request.options?.cancelable && <Pressable style={StyleSheet.absoluteFill} accessibilityRole="button"
          accessibilityLabel="Закрыть диалог" testID="cof-alert-dismiss" onPress={dismiss} />}
        <Animated.View style={[styles.panelWrap, entrance]} role="alertdialog" accessibilityViewIsModal
          accessibilityLabel={request.title} onAccessibilityEscape={dismiss}>
          <GlassSurface isolated variant="panel" tintColor={palette.surface} testID="cof-alert-dialog"
            style={[styles.panel, { paddingLeft: insets.left, paddingRight: insets.right }]}>
            <View style={styles.header}>
              <Text testID="cof-alert-title" accessibilityRole="header" style={[styles.title, { color: palette.text }]}>{request.title}</Text>
            </View>
            <ScrollView style={styles.body} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false} contentContainerStyle={styles.messageWrap} showsHorizontalScrollIndicator={false}>
              {!!request.message && <Text testID="cof-alert-message" style={[styles.message, { color: palette.textSecondary }]}>{request.message}</Text>}
            </ScrollView>
            <View style={[styles.actions, vertical && styles.actionsVertical, { paddingBottom: Math.max(insets.bottom, EDITOR_INSET) }]}>
              {request.buttons.map((button, index) => {
                const label = button.text || 'OK'
                const destructive = button.style === 'destructive'
                const primary = !destructive && button.style !== 'cancel' && (button.isPreferred || (!vertical && index === request.buttons.length - 1))
                const tint = destructive ? palette.danger : primary ? palette.text : palette.surface2
                return <LiquidButton key={index} testID={'cof-alert-action-' + index}
                  accessibilityRole="button" accessibilityLabel={label}
                  onPress={() => webAlertQueue.choose(request.id, index)}
                  surface="glass" tint={tint} highlight={destructive || primary}
                  style={[styles.action, vertical && styles.actionVertical]}>
                  <Text style={[styles.actionText, { color: destructive || primary ? palette.background : palette.text }]}>{label}</Text>
                </LiquidButton>
              })}
            </View>
          </GlassSurface>
        </Animated.View>
      </View>
    </Modal>
  )
}

const styles = StyleSheet.create({
  overlay: { flex: 1, backgroundColor: 'transparent', alignItems: 'center', justifyContent: 'flex-end' },
  panelWrap: { width: '100%', maxWidth: 560, minHeight: 0, maxHeight: '100%', flexShrink: 1 },
  panel: { width: '100%', minHeight: 0, maxHeight: '100%', flexShrink: 1,
    borderTopLeftRadius: radius.outerPanel, borderTopRightRadius: radius.outerPanel, borderBottomLeftRadius: 0, borderBottomRightRadius: 0,
    borderWidth: 0 },
  header: { paddingHorizontal: EDITOR_INSET, paddingTop: EDITOR_INSET, paddingBottom: space[2] },
  title: { fontSize: type.xl, fontWeight: weight.semibold },
  body: { flexGrow: 0, flexShrink: 1, minHeight: 0 },
  messageWrap: { paddingHorizontal: EDITOR_INSET, paddingBottom: space[2] },
  message: { fontSize: type.md, lineHeight: 23 },
  actions: { paddingHorizontal: EDITOR_INSET, paddingTop: space[3], gap: space[2], flexDirection: 'row' },
  actionsVertical: { flexDirection: 'column' },
  action: { flex: 1, minWidth: 0, minHeight: 48, borderRadius: EDITOR_CONTROL_RADIUS,
    alignItems: 'center', justifyContent: 'center', paddingHorizontal: space[3], paddingVertical: space[2] },
  actionVertical: { flex: 0, width: '100%' },
  actionText: { fontSize: type.sm, fontWeight: weight.semibold, textAlign: 'center' },
})
