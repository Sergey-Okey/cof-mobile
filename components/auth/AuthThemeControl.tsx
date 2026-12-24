import { Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import Moon from 'lucide-react-native/icons/moon';
import Sun from 'lucide-react-native/icons/sun';

import { radius } from '@/constants/theme';
import { useTheme } from '@/lib/theme';

export type AuthThemeControlProps = { style: StyleProp<ViewStyle>; background: string };

export function AuthThemeControl({ style, background }: AuthThemeControlProps) {
  const { palette, resolved, setThemeMode } = useTheme();
  const dark = resolved === 'dark';
  const Icon = dark ? Sun : Moon;
  return (
    <View collapsable={false} pointerEvents="box-none" style={style}>
    <Pressable
      testID="auth-theme-toggle"
      hitSlop={6}
      accessibilityRole="button"
      accessibilityLabel={dark ? 'Переключить на светлую тему' : 'Переключить на тёмную тему'}
      onPress={() => setThemeMode(dark ? 'light' : 'dark')}
      style={({ pressed }) => [
        styles.control, { backgroundColor: background }, pressed && styles.pressed,
      ]}
    >
      <View pointerEvents="none"><Icon size={20} color={palette.textInverse} /></View>
    </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  control: { width: 52, height: 52, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center' },
  pressed: { opacity: 0.7 },
});
