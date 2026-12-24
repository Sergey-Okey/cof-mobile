import type { ReactNode } from 'react'
import { Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import Animated from 'react-native-reanimated'
import { GlassSurface } from '@/components/ui/GlassSurface'
import { PanelCloseButton } from '@/components/ui/PanelCloseButton'
import { usePanelEntrance } from '@/components/ui/WorkspaceMotion'
import { radius, space, type, weight } from '@/constants/theme'
import { useTheme } from '@/lib/theme'
import { formatRelativeRu, type NotificationEntry } from '@/lib/notifications'
import { NotificationGlyph } from './NotificationLead'
import { useNotificationAppearance } from './notificationAppearance'

/** One centered, bounded glass card. The surrounding tap areas are separate siblings. */
export function NotificationDetailSheet({ item, onClose, actions, error }: { item: NotificationEntry; onClose: () => void; actions?: ReactNode; error?: string }) {
  const { palette } = useTheme()
  const appearance = useNotificationAppearance()
  const { height, width } = useWindowDimensions()
  const insets = useSafeAreaInsets()
  const motion = usePanelEntrance(true, 'center')
  const maxHeight = Math.max(180, height - insets.top - insets.bottom - space[8])
  const cardWidth = Math.min(width - insets.left - insets.right - space[6], 440)
  return <View style={[styles.host, {paddingTop: insets.top, paddingBottom: insets.bottom}]} collapsable={false}>
    <Pressable style={styles.verticalOutside} onPress={onClose} accessibilityRole="button" accessibilityLabel="Закрыть уведомление" />
    <View style={styles.middle}>
      <Pressable style={styles.sideOutside} onPress={onClose} accessible={false} />
      <Animated.View testID="cof-notification-detail" collapsable={false} accessibilityViewIsModal onAccessibilityEscape={onClose} style={[styles.card, {width:cardWidth,maxHeight}, motion]}>
        <GlassSurface isolated variant="chrome" clearMaterial nativeLiquid pointerEvents="none" testID="cof-notification-detail-glass" tintColor={appearance.glassTint} style={[StyleSheet.absoluteFill,{borderRadius:radius.dock}]}>{null}</GlassSurface>
        <View style={styles.heading}>
          <NotificationGlyph item={item} size={56} />
          <View style={styles.copy}><Text style={[styles.title,{color:palette.text}]} numberOfLines={3}>{item.title || 'Уведомление'}</Text><Text style={[styles.time,{color:palette.textMuted}]}>{formatRelativeRu(item.createdAt)}</Text></View>
          <PanelCloseButton testID="cof-notification-detail-close" label="Закрыть уведомление" onPress={onClose} />
        </View>
        <ScrollView style={styles.body} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false} showsHorizontalScrollIndicator={false}><Text style={[styles.content,{color:palette.text}]}>{item.body}</Text></ScrollView>
        {!!error && <Text accessibilityRole="alert" style={{ color: palette.danger }}>{error}</Text>}
        {!!actions && <View style={styles.actions}>{actions}</View>}
      </Animated.View>
      <Pressable style={styles.sideOutside} onPress={onClose} accessible={false} />
    </View>
    <Pressable style={styles.verticalOutside} onPress={onClose} accessible={false} />
  </View>
}
const styles = StyleSheet.create({
  host: { position: 'absolute', top: 0, bottom: 0, left: 0, right: 0, zIndex: 41, backgroundColor: 'transparent' }, verticalOutside: { flex: 1 }, sideOutside: { flex: 1 }, middle: { flexDirection: 'row', alignItems: 'stretch' },
  card: { borderRadius: radius.dock, overflow: 'hidden', padding: space[4], gap: space[3], minHeight: 164, flexShrink: 1 }, heading: { flexDirection: 'row', alignItems: 'center', gap: space[2] }, copy: { flex:1, minWidth:0,gap:space[1] }, title: { fontSize:type.lg,fontWeight:weight.semibold,lineHeight:24 }, time: { fontSize:type.xs }, body: {flexGrow:0,flexShrink:1,minHeight:0}, content: {fontSize:type.md,lineHeight:24}, actions: {alignSelf:'stretch'},
})
