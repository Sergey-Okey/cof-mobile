import { ReactNode } from 'react';
import { Platform, StyleSheet, View, ViewStyle } from 'react-native';
import { BlurView } from 'expo-blur';

import { radius, space } from '@/constants/theme';
import { useTheme } from '@/lib/theme';

type GlassCardProps = {
  children: ReactNode;
  style?: ViewStyle;
  strong?: boolean;
  noPadding?: boolean;
};

export function GlassCard({ children, style, strong = false, noPadding = false }: GlassCardProps) {
  const { glass } = useTheme();

  return (
    <BlurView
      intensity={glass.blur}
      // В SDK 58 experimentalBlurMethod переименован в blurMethod.
      // Android размывает только через blurTarget (BlurTargetView), без него — полупрозрачная подложка.
      blurMethod={Platform.OS === 'android' ? 'none' : undefined}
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