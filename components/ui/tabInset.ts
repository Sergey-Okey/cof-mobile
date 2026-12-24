import { StyleSheet } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { space } from '@/constants/theme';
import { useHeaderOverlayInset } from '@/components/navigation/headerMetrics';

export const TAB_ITEM_HEIGHT = space[12] + space[1];
export const TAB_BAR_HEIGHT = TAB_ITEM_HEIGHT + space[2] + StyleSheet.hairlineWidth;
export const tabBarBottomPadding = (bottom: number) => Math.max(bottom, space[2]);

export function useTabBarOffset(gap = space[3] as number): number {
  const { bottom } = useSafeAreaInsets();
  return TAB_BAR_HEIGHT + tabBarBottomPadding(bottom) + gap;
}

export function useTabInset(): { paddingBottom: number; paddingTop?: number } {
  const header = useHeaderOverlayInset();
  const bottom = useTabBarOffset() + space[2];
  // Dev previews outside the tab shell retain their own top spacing.
  return { paddingBottom: bottom, ...(header > 0 ? { paddingTop: header + space[3] } : {}) };
}
