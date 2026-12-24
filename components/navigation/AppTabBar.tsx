import { useCallback, useLayoutEffect, useRef, type ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import type { BottomTabBarProps } from 'expo-router/js-tabs';
import Animated, { cancelAnimation, Easing, ReduceMotion, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import BarChart2 from 'lucide-react-native/dist/esm/icons/bar-chart-2.mjs';
import CalendarDays from 'lucide-react-native/dist/esm/icons/calendar-days.mjs';
import CircleCheck from 'lucide-react-native/dist/esm/icons/circle-check.mjs';
import Svg, { Circle, Path, Rect } from 'react-native-svg';
import { normalizeTimiAvatar, TIMI_AVATAR_DOTS, TIMI_COMPACT_SPHERE_DOTS } from '@/components/timi/timiAvatarShape';
import { colorMix } from '@/components/timi/timiTheme';
import { useWorkspace } from '@/lib/workspace';
import UsersRound from 'lucide-react-native/dist/esm/icons/users-round.mjs';

import type { LucideIcon } from 'lucide-react-native';

import { radius, space } from '@/constants/theme';
import { GlassSurface } from '@/components/ui/GlassSurface';
import { FluidSelectionLens } from '@/components/ui/FluidSelectionLens';
import { useFluidSelection } from '@/components/ui/useFluidSelection';
import { TAB_BAR_HEIGHT, TAB_ITEM_HEIGHT, tabBarBottomPadding } from '@/components/ui/tabInset';
import { useTabBarVisibility } from './TabBarVisibility';
import { useMotionEnabled } from '@/components/ui/WorkspaceMotion';
import { shouldPlayTabIcon, tabIconPose, TAB_ICON_ANIMATION_MS } from './tabIconMotion';
import { selectionFeedback } from '@/lib/uiFeedback';
import { useTheme } from '@/lib/theme';

const items: Record<string, { icon?: LucideIcon; label: string }> = {
  board: { label: 'Тими' },
  index: { icon: CircleCheck, label: 'Задачи' },
  calendar: { icon: CalendarDays, label: 'Календарь' },
  friends: { icon: UsersRound, label: 'Общие доски и друзья' },
  analytics: { icon: BarChart2, label: 'Аналитика' },
  more: { label: 'Настройки' },
};

const ICON_SIZE = 30;

// Animate only the decorative glyph after a real route commit. It never owns
// hit testing or layout, so the existing fluid lens can follow a preview drag.
function TabIconMotion({ name, focused, children }: { name: string; focused: boolean; children: ReactNode }) {
  const enabled = useMotionEnabled();
  const previouslyFocused = useRef(focused);
  const progress = useSharedValue(1);
  useLayoutEffect(() => {
    const play = shouldPlayTabIcon(previouslyFocused.current, focused, enabled);
    previouslyFocused.current = focused;
    cancelAnimation(progress);
    progress.set(1);
    if (play) {
      progress.set(0);
      progress.set(withTiming(1, {
        duration: TAB_ICON_ANIMATION_MS,
        easing: Easing.linear,
        reduceMotion: ReduceMotion.System,
      }));
    }
    return () => cancelAnimation(progress);
  }, [enabled, focused, progress]);
  const pose = useAnimatedStyle(() => {
    const { translateY, rotate, scaleX, scaleY } = tabIconPose(name, enabled && focused ? progress.get() : 1);
    return { transform: [{ translateY }, { rotate: rotate + 'deg' }, { scaleX }, { scaleY }] };
  });
  return (
    <Animated.View pointerEvents="none" accessible={false} importantForAccessibility="no-hide-descendants"
      testID={'cof-navigation-icon-' + name} style={[styles.glyph, pose]}>{children}</Animated.View>
  );
}

function TimiTabMark({ filled, color }: { filled: boolean; color: string }) {
  const { data } = useWorkspace();
  const variant = normalizeTimiAvatar(data?.settings?.timiAvatarStyle);
  const dots = variant === 'sphere' && !filled ? TIMI_COMPACT_SPHERE_DOTS : TIMI_AVATAR_DOTS[variant];

  return (
    <Svg width={ICON_SIZE} height={ICON_SIZE} viewBox="0 0 48 48" testID="timi-avatar">
      {variant !== 'sphere' && <Circle cx={24} cy={24} r={22} stroke={color} fill="none" strokeWidth={filled ? 2 : 1.4} opacity={0.65} />}
      {dots.map(([x, y, r, opacity], index) => (
        <Circle key={index} cx={x} cy={y} r={Math.max(filled ? 1.75 : 1.6, r * (filled ? 1.3 : 1.15))}
          fill={color} opacity={Math.max(filled ? 0.9 : 0.72, opacity ?? 1)} />
      ))}
    </Svg>
  );
}

function FilledTabGlyph({ name, color }: { name: string; color: string }) {
  return (
    <Svg width={ICON_SIZE} height={ICON_SIZE} viewBox="0 0 24 24" fill={color}>
      {name === 'index' && (
        <Path fillRule="evenodd" d="M12 2a10 10 0 1 1 0 20 10 10 0 0 1 0-20ZM7.05 12.06a.95.95 0 0 0 0 1.35l2.8 2.8a.95.95 0 0 0 1.35 0l6.16-6.16A.95.95 0 1 0 16 8.7l-5.48 5.48-2.13-2.12a.95.95 0 0 0-1.34 0Z" />
      )}
      {name === 'calendar' && <>
        <Path fillRule="evenodd" d="M6 4h12a4 4 0 0 1 4 4v1H2V8a4 4 0 0 1 4-4ZM2 10.7h20V18a4 4 0 0 1-4 4H6a4 4 0 0 1-4-4v-7.3ZM7 13h2v2H7v-2Zm4 0h2v2h-2v-2Zm4 0h2v2h-2v-2Zm-8 4h2v2H7v-2Zm4 0h2v2h-2v-2Zm4 0h2v2h-2v-2Z" />
        <Rect x={6.4} y={1.6} width={2} height={5} rx={1} />
        <Rect x={15.6} y={1.6} width={2} height={5} rx={1} />
      </>}
      {name === 'friends' && <>
        <Circle cx={9} cy={7.4} r={4} />
        <Path d="M2 21v-2.5a6.7 6.7 0 0 1 6.7-6.7h.6a6.7 6.7 0 0 1 6.7 6.7V21H2ZM16.3 4a3.7 3.7 0 1 1 0 7.4 4.5 4.5 0 0 1-1.5-.3 5.8 5.8 0 0 0 0-6.8A3.8 3.8 0 0 1 16.3 4ZM15.2 12.8c4.5-.7 6.8 2 6.8 5.8V21h-4.3v-2.5c0-2.3-.9-4.2-2.5-5.7Z" />
      </>}
      {name === 'analytics' && <>
        <Rect x={3} y={13} width={4.5} height={8.5} rx={1.5} />
        <Rect x={9.75} y={6.5} width={4.5} height={15} rx={1.5} />
        <Rect x={16.5} y={2.5} width={4.5} height={19} rx={1.5} />
      </>}
      {name === 'more' && [5, 12, 19].map(x => <Circle key={x} cx={x} cy={12} r={2.6} />)}
    </Svg>
  );
}

function OutlinedMore({ color }: { color: string }) {
  return <Svg width={ICON_SIZE} height={ICON_SIZE} viewBox="0 0 24 24">
    {[5, 12, 19].map(x => <Circle key={x} cx={x} cy={12} r={1.8} fill="none" stroke={color} strokeWidth={1.75} />)}
  </Svg>;
}
export function AppTabBar({ state, emitter, navigateToTab }: BottomTabBarProps) {
  const { bottom } = useSafeAreaInsets();
  const { palette, accent } = useTheme();
  const { hidden, progress } = useTabBarVisibility();
  const active = state.routes[state.index];
  const boardActive = active?.name === 'board';
  const offscreen = hidden && boardActive;
  const travel = TAB_BAR_HEIGHT + tabBarBottomPadding(bottom) + 2;
  const motion = useAnimatedStyle(() => ({ transform: [{ translateY: boardActive ? progress.get() * travel : 0 }] }));
  const routes = state.routes.filter(route => !!items[route.name]);
  const activeIndex = routes.findIndex(route => route.key === active?.key);
  const select = useCallback((index: number) => {
    const route = state.routes.filter(item => !!items[item.name])[index];
    if (!route) return;
    const event = emitter.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
    if (active?.key !== route.key && !event.defaultPrevented) { selectionFeedback(); navigateToTab(route.key); }
  }, [state.routes, active?.key, emitter, navigateToTab]);
  const fluid = useFluidSelection({ count: routes.length, selected: Math.max(0, activeIndex), disabled: offscreen, onSelect: select, inset: 1, navigation: true });
  const shown = fluid.previewIndex ?? activeIndex;

  return (
    <Animated.View pointerEvents={offscreen ? 'none' : 'box-none'} accessibilityElementsHidden={offscreen}
      importantForAccessibility={offscreen ? 'no-hide-descendants' : 'auto'} style={[styles.dock, motion]}>
      <GlassSurface variant="chrome" clearMaterial nativeLiquid preserveLiquid testID="cof-bottom-navigation" style={[
        styles.bar,
        { paddingBottom: tabBarBottomPadding(bottom), borderTopColor: palette.uiBorder },
      ]}>
        {/* PanResponder handlers and the commit-time ref callback do not read refs during render. */}
        {/* eslint-disable-next-line react-hooks/refs */}
        <View ref={fluid.rowRef} collapsable={false} onLayout={fluid.onRowLayout} style={styles.row} {...fluid.responders}>
          {/* Reanimated evaluates its animated style separately, not in this render. */}
          {/* eslint-disable-next-line react-hooks/refs */}
          <FluidSelectionLens motionStyle={fluid.lensStyle} insetY={0} prominent />
          {routes.map((route, index) => {
            const meta = items[route.name];
            const focused = activeIndex === index;
            const highlighted = shown === index;
            const Icon = meta.icon;
            const color = highlighted || focused ? colorMix(palette.text, accent, 72) : palette.textSecondary;
            return (
              <Pressable key={route.key} onLayout={event => fluid.onItemLayout(index, event)}
                accessibilityRole="button" accessibilityLabel={meta.label}
                accessibilityState={{ selected: focused }} aria-selected={focused}
                onPressIn={() => fluid.pressIn(index)} onPressOut={fluid.pressOut} onPress={() => fluid.press(index)}
                style={({ pressed }) => [styles.item, pressed && styles.pressed]}>
                <TabIconMotion name={route.name} focused={focused}>
                  {route.name === 'board' ? <TimiTabMark filled={focused} color={color} /> :
                    focused ? <FilledTabGlyph name={route.name} color={color} /> :
                      Icon ? <Icon size={ICON_SIZE} strokeWidth={1.85} color={color} /> : <OutlinedMore color={color} />}
                </TabIconMotion>
              </Pressable>
            );
          })}
        </View>
      </GlassSurface>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  dock: { position: 'absolute', left: 0, right: 0, bottom: 0 },
  bar: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopLeftRadius: radius.dock, borderTopRightRadius: radius.dock,
    paddingTop: space[2], paddingHorizontal: space[3],
  },
  row: { flexDirection: 'row', alignItems: 'center', width: '100%', height: TAB_ITEM_HEIGHT },
  item: { flex: 1, height: TAB_ITEM_HEIGHT, alignItems: 'center', justifyContent: 'center' },
  glyph: { width: ICON_SIZE, height: ICON_SIZE, alignItems: 'center', justifyContent: 'center' },
  pressed: { opacity: 0.88 },
});