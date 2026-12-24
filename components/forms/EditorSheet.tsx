import { useEffect, useState, type ReactNode } from 'react'
import { Keyboard, KeyboardAvoidingView, Modal, Platform, ScrollView, StyleSheet, Text, View } from 'react-native'
import Animated from 'react-native-reanimated'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { PanelCloseButton } from '@/components/ui/PanelCloseButton'
import { radius, space, type, weight } from '@/constants/theme'
import { useTheme } from '@/lib/theme'
import { usePanelEntrance } from '@/components/ui/WorkspaceMotion'
import { GlassSurface } from '@/components/ui/GlassSurface'
import { EDITOR_INSET } from './editorMetrics'

/** Creation/edit editors are always bottom-docked; unlike popovers they never follow the trigger. */
export function EditorSheet({ title, icon, children, footer, onClose, busy = false, testID, formHeight }: {
  title: string; icon?: ReactNode; children: ReactNode; footer?: ReactNode; onClose: () => void; busy?: boolean; testID?: string; formHeight?: number
}) {
  const { palette } = useTheme()

  const insets = useSafeAreaInsets()
  const [keyboardOpen, setKeyboardOpen] = useState(false)
  const transition = usePanelEntrance(true, 'bottom')
  useEffect(() => {
    const show = Keyboard.addListener(Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow', () => setKeyboardOpen(true))
    const hide = Keyboard.addListener(Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide', () => setKeyboardOpen(false))
    return () => { show.remove(); hide.remove() }
  }, [])
  const close = () => { if (!busy) onClose() }
  const bottomPadding = keyboardOpen ? EDITOR_INSET : Math.max(insets.bottom, EDITOR_INSET)
  return (
    <Modal visible transparent presentationStyle="overFullScreen" animationType="none" onRequestClose={close}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={[styles.overlay, { paddingTop: Math.max(insets.top, space[2]) }]}>
        <Animated.View accessibilityViewIsModal onAccessibilityEscape={close} style={[styles.sheetWrap, formHeight ? { height: formHeight } : null, transition]}>
          <GlassSurface variant="panel" isolated tintColor={palette.surface} testID={testID}
            style={[styles.sheet, formHeight ? styles.sheetFill : null, { paddingLeft: insets.left, paddingRight: insets.right }]}>
            <View style={styles.header}>
              {icon}
              <Text accessibilityRole="header" numberOfLines={2} style={[styles.title, { color: palette.text }]}>{title}</Text>
              <PanelCloseButton disabled={busy} onPress={close} />
            </View>
            <ScrollView style={[styles.body, formHeight ? styles.bodyFill : null]} keyboardShouldPersistTaps="handled" keyboardDismissMode="interactive" showsVerticalScrollIndicator={false}
              contentContainerStyle={[styles.content, !footer && { paddingBottom: bottomPadding }]} showsHorizontalScrollIndicator={false}>
              {children}
            </ScrollView>
            {footer && <View style={[styles.footer, { paddingBottom: bottomPadding }]}>{footer}</View>}
          </GlassSurface>
        </Animated.View>
      </KeyboardAvoidingView>
    </Modal>
  )
}

const styles = StyleSheet.create({
  overlay: { flex: 1, backgroundColor: 'transparent', alignItems: 'center', justifyContent: 'flex-end' },
  sheetWrap: { width: '100%', maxWidth: 560, maxHeight: '100%', minHeight: 0, flexShrink: 1 },
  sheet: { width: '100%', maxHeight: '100%', flexShrink: 1, minHeight: 0, borderTopLeftRadius: radius.outerPanel,
    borderTopRightRadius: radius.outerPanel, borderBottomLeftRadius: 0, borderBottomRightRadius: 0,
    borderWidth: 0 },
  sheetFill: { flex: 1 },
  header: { flexDirection: 'row', alignItems: 'center', gap: space[2], paddingHorizontal: EDITOR_INSET, paddingTop: EDITOR_INSET, paddingBottom: space[2] },
  title: { flex: 1, minWidth: 0, fontSize: type.lg, lineHeight: 24, fontWeight: weight.semibold },
  body: { flexGrow: 0, flexShrink: 1, minHeight: 0 },
  bodyFill: { flexGrow: 1 },
  content: { paddingHorizontal: EDITOR_INSET, paddingTop: space[2], paddingBottom: space[2], gap: space[3] },
  footer: { paddingHorizontal: EDITOR_INSET, paddingTop: space[3] },
})
