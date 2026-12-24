import { LiquidButton } from '@/components/ui/LiquidButton';
import { GlassSurface } from '@/components/ui/GlassSurface';
import Animated from 'react-native-reanimated';
import { colorMix } from '@/components/timi/timiTheme';
import { usePanelEntrance } from '@/components/ui/WorkspaceMotion';
import type { SheetPlacement } from '@/lib/sheetPlacement';
import { SheetDragHandle } from '@/components/ui/SheetDragHandle';
import { useState, type ReactNode } from 'react';
import { ActivityIndicator, Image, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, View, type GestureResponderEvent } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context'

import { radius, space, type, weight } from '@/constants/theme';
import { userInitial } from '@/lib/friends';
import { useTheme } from '@/lib/theme';
import { useThemedStyles, type Palette } from '@/lib/themedStyles';

// Avatar loading is native; inaccessible or unsupported URLs fall back to initials.
export function UserAvatar({ name, avatar, size = 44 }: { name: string; avatar?: string; size?: number }) {
  const styles = useThemedStyles(createStyles)
  const [failed, setFailed] = useState('')
  const image = avatar && failed !== avatar && /^(https:\/\/|data:image\/(?:png|jpeg|webp);base64,)/i.test(avatar)
  return (
    <View style={[styles.avatar, { width: size, height: size, borderRadius: size / 2, overflow: 'hidden' }]}>
      {image ? <Image source={{ uri: avatar }} style={{ width: size, height: size }} onError={() => setFailed(avatar || '')} />
        : <Text style={[styles.avatarText, { fontSize: Math.round(size * 0.4) }]}>{userInitial(name)}</Text>}
    </View>
  )
}

export { GlassSegments as Segmented } from '@/components/ui/GlassSegments';

// Native glass layout with a clear outside dismissal area.
export function SheetModal({
  visible = true,
  title,
  onClose,
  children,
  footer,
  placement = 'bottom',
}: {
  visible?: boolean;
  title: string;
  onClose: () => void;
  children: ReactNode;
  footer?: ReactNode;
  placement?: SheetPlacement;
}) {
  const styles = useThemedStyles(createStyles);
  const { top, bottom, left, right } = useSafeAreaInsets();
  const atTop = placement === 'top';
  const entrance = usePanelEntrance(visible, placement);
  return (
    <Modal visible={visible} animationType="none" transparent presentationStyle="overFullScreen" onRequestClose={onClose}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={[styles.overlay, atTop && styles.overlayTop]}>
        <Pressable style={styles.backdrop} onPress={onClose} />
        <Animated.View accessibilityViewIsModal onAccessibilityEscape={onClose} style={[styles.sheetWrap, entrance]}><GlassSurface variant="panel" isolated testID="cof-shared-sheet" style={[styles.sheet, { paddingLeft: left + space[4], paddingRight: right + space[4] }, atTop ? { paddingTop: top + space[4], borderTopLeftRadius: 0, borderTopRightRadius: 0 } : { paddingBottom: bottom + space[4], borderBottomLeftRadius: 0, borderBottomRightRadius: 0 }]}>
          {!atTop && <SheetDragHandle onClose={onClose} />}
          <View style={styles.sheetHead}>
            <Text style={styles.sheetTitle} numberOfLines={2}>
              {title}
            </Text>
            <Pressable
              hitSlop={12}
              onPress={onClose}
              accessibilityRole="button"
              accessibilityLabel="Закрыть"
              style={({ pressed }) => [styles.sheetCloseBtn, pressed && styles.pressed]}
            >
              <Text style={styles.sheetClose}>Закрыть</Text>
            </Pressable>
          </View>
          <ScrollView style={styles.sheetScroll} contentContainerStyle={styles.sheetBody} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false} showsHorizontalScrollIndicator={false}>{children}</ScrollView>
          {footer ? <View style={styles.sheetFooter}>{footer}</View> : null}
        </GlassSurface></Animated.View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

export function PrimaryButton({
  label,
  onPress,
  busy = false,
  danger = false,
  disabled = false,
}: {
  label: string;
  onPress: (event: GestureResponderEvent) => void;
  busy?: boolean;
  danger?: boolean;
  disabled?: boolean;
}) {
  const styles = useThemedStyles(createStyles);
  const { palette } = useTheme();
  const off = disabled || busy;
  return (
    <LiquidButton surface="glass" highlight={!danger} tint={colorMix(danger ? palette.danger : palette.accent, palette.surface2, 24)}
      onPress={onPress}
      disabled={off}
      accessibilityRole="button"
      style={[
        styles.button,
        danger && styles.buttonDanger,
        off && styles.buttonOff,
      ]}
    >
      {busy ? (
        <ActivityIndicator size="small" color={danger ? palette.danger : palette.text} />
      ) : (
        <Text style={[styles.buttonText, danger && styles.buttonTextDanger]} numberOfLines={2}>
          {label}
        </Text>
      )}
    </LiquidButton>
  );
}

export function SecondaryButton({
  label,
  onPress,
  busy = false,
  disabled = false,
  danger = false,
}: {
  label: string;
  onPress: (event: GestureResponderEvent) => void;
  busy?: boolean;
  disabled?: boolean;
  danger?: boolean;
}) {
  const styles = useThemedStyles(createStyles);
  const { palette } = useTheme();
  const off = disabled || busy;
  return (
    <LiquidButton surface="glass" tint={danger ? colorMix(palette.danger, palette.surface2, 18) : colorMix(palette.text, palette.surface2, 6)}
      onPress={onPress}
      disabled={off}
      accessibilityRole="button"
      style={[
        styles.button,
        styles.buttonSecondary,
        danger && styles.buttonDanger,
        off && styles.buttonOff,
      ]}
    >
      {busy ? (
        <ActivityIndicator size="small" color={palette.textSecondary} />
      ) : (
        <Text
          style={[styles.buttonSecondaryText, danger && styles.buttonTextDanger]}
          numberOfLines={2}
        >
          {label}
        </Text>
      )}
    </LiquidButton>
  );
}

const createStyles = (palette: Palette) =>
  StyleSheet.create({
    avatar: {
      alignItems: 'center',
      backgroundColor: palette.surface3,
      justifyContent: 'center',
    },
    avatarText: {
      color: palette.text,
      fontWeight: weight.bold,
    },
    pressed: {
      opacity: 0.7,
    },
    overlay: {
      backgroundColor: 'transparent',
      flex: 1,
      justifyContent: 'flex-end',
    },
    overlayTop: { justifyContent: 'flex-start' },
    backdrop: { ...StyleSheet.absoluteFill },
    sheetWrap: { width: '100%', maxHeight: '90%', flexShrink: 1, minHeight: 0 },
    sheet: {
      backgroundColor: palette.surface,
      overflow: 'hidden',
      borderColor: palette.uiBorder,
      borderRadius: radius.card,
      borderWidth: StyleSheet.hairlineWidth,
      marginHorizontal: 0,
      marginBottom: 0,
      maxHeight: '100%', flexShrink: 1, minHeight: 0,
      padding: space[4],
      gap: space[2],
    },
    sheetHandle: {
      alignSelf: 'center',
      width: 40,
      height: 4,
      borderRadius: radius.pill,
      backgroundColor: palette.surface3,
      marginBottom: space[2],
    },
    sheetHead: {
      alignItems: 'center',
      flexDirection: 'row',
      justifyContent: 'space-between',
      gap: space[3],
    },
    sheetTitle: {
      flex: 1,
      color: palette.text,
      fontSize: type['2xl'],
      fontWeight: weight.bold,
      letterSpacing: -0.4,
    },
    sheetCloseBtn: {
      minHeight: 36,
      paddingHorizontal: space[3],
      borderRadius: radius.pill,
      backgroundColor: palette.uiBorder,
      justifyContent: 'center',
    },
    sheetClose: {
      color: palette.textSecondary,
      fontSize: type.xs,
      fontWeight: weight.semibold,
    },
    sheetScroll: { flexGrow: 0, flexShrink: 1, minHeight: 0 },
    sheetBody: {
      gap: space[2],
      paddingTop: space[1], paddingBottom: space[1],
    },
    sheetFooter: {
      flexDirection: 'row',
      gap: space[2],
      marginTop: space[3],
    },
    button: {
      alignItems: 'center',
      borderRadius: radius.pill,
      justifyContent: 'center',
      minHeight: 44,
      paddingHorizontal: space[4],
    },
    buttonSecondary: {},
    buttonDanger: {},
    buttonOff: {
      opacity: 0.45,
    },
    buttonText: {
      color: palette.text,
      fontSize: type.sm,
      fontWeight: weight.semibold,
    },
    buttonTextDanger: {
      color: palette.danger,
    },
    buttonSecondaryText: {
      textAlign: 'center',
      color: palette.text,
      fontSize: type.sm,
      fontWeight: weight.semibold,
    },
  })
