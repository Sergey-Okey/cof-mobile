import { Pressable, StyleSheet, View } from 'react-native';
import type { BottomTabBarProps } from '@react-navigation/bottom-tabs';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import CheckSquare from 'lucide-react-native/dist/esm/icons/check-square.mjs';
import LayoutGrid from 'lucide-react-native/dist/esm/icons/layout-grid.mjs';
import Settings from 'lucide-react-native/dist/esm/icons/settings.mjs';
import Sparkles from 'lucide-react-native/dist/esm/icons/sparkles.mjs';
import type { LucideIcon } from 'lucide-react-native';

import { colors, radius, space } from '@/constants/theme';

const items: Record<string, { icon: LucideIcon; label: string }> = {
  index: { icon: CheckSquare, label: 'Задачи' },
  boards: { icon: LayoutGrid, label: 'Доски' },
  timi: { icon: Sparkles, label: 'Тими' },
  more: { icon: Settings, label: 'Настройки' },
};

export function AppTabBar({ state, navigation }: BottomTabBarProps) {
  const insets = useSafeAreaInsets();

  return (
    <View style={[styles.bar, { paddingBottom: Math.max(insets.bottom, space[2]) }]}>
      {state.routes.map((route, index) => {
        const meta = items[route.name];
        if (!meta) return null;
        const focused = state.index === index;
        const Icon = meta.icon;

        const onPress = () => {
          const event = navigation.emit({
            type: 'tabPress',
            target: route.key,
            canPreventDefault: true,
          });
          if (!focused && !event.defaultPrevented) {
            navigation.navigate(route.name);
          }
        };

        return (
          <Pressable
            key={route.key}
            accessibilityRole="button"
            accessibilityLabel={meta.label}
            accessibilityState={focused ? { selected: true } : {}}
            onPress={onPress}
            style={styles.item}
          >
            <Icon size={22} color={focused ? colors.accent : colors.textSecondary} />
            <View style={[styles.dot, focused && styles.dotActive]} />
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.uiBorder,
    borderTopLeftRadius: radius.lg,
    borderTopRightRadius: radius.lg,
    paddingTop: space[2],
    paddingHorizontal: space[3],
  },
  item: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    height: space[11],
    gap: space[1],
  },
  dot: {
    width: space[1],
    height: space[1],
    borderRadius: radius.pill,
    backgroundColor: 'transparent',
  },
  dotActive: {
    backgroundColor: colors.accent,
  },
});
