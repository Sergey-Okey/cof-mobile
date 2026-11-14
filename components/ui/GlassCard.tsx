import { ReactNode } from 'react';
import { Platform, StyleSheet, View, ViewStyle } from 'react-native';
import { BlurView } from 'expo-blur';

import { useBlurTarget } from '@/components/ui/Screen';
import { radius, space } from '@/constants/theme';
import { useTheme } from '@/lib/theme';

type GlassCardProps = {
  children: ReactNode;
  style?: ViewStyle;
  strong?: boolean;
  noPadding?: boolean;
};

export function GlassCard({ children, style, strong = false, noPadding = false }: GlassCardProps) {
  const { glass, resolved } = useTheme();
  const blurTarget = useBlurTarget();

  // Android 12+ размывает фон через BlurTargetView экрана.
  // Ниже 31 и без target — полупрозрачная подложка без blur.
  const blurMethod =
    Platform.OS === 'android' && blurTarget !== null && Platform.Version >= 31 ? 'dimezisBlurViewSdk31Plus' : 'none';

  return (
    <BlurView
      intensity={glass.blur}
      // Дефолтный tint добавил бы белый слой поверх token-оверлея, поэтому tint от resolved.
      tint={resolved}
      // В SDK 58 experimentalBlurMethod переименован в blurMethod.
      blurMethod={Platform.OS === 'android' ? blurMethod : undefined}
      blurTarget={Platform.OS === 'android' ? blurTarget ?? undefined : undefined}
      style={[styles.card, { borderColor: glass.border }, !noPadding && styles.padded, style]}
    >
      <View
        pointerEvents="none"
        style={[StyleSheet.absoluteFill, { backgroundColor: strong ? glass.surfaceStrong : glass.surface }]}
      />
      {children}
    </BlurView>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
  },
  padded: {
    padding: space[4],
  },
});
