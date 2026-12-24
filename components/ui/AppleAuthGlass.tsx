import type { ViewStyle } from 'react-native';
import type { SharedValue } from 'react-native-reanimated';

export type AppleGlassProps = {
  dark: boolean;
  tint?: string;
  scheme?: 'light' | 'dark';


  interactive?: boolean;
  corners?: ViewStyle;
  animatedRadius?: SharedValue<number>;
};

export function hasAppleAuthGlass() { return false; }
export function AppleAuthGlass(_props: AppleGlassProps) { return null; }
