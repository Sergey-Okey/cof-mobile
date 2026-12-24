import { StyleSheet, View, type ViewStyle } from 'react-native';
import { GlassView, isGlassEffectAPIAvailable, isLiquidGlassAvailable } from 'expo-glass-effect';
import Animated, { type SharedValue, useAnimatedStyle } from 'react-native-reanimated';

type Props = {
  dark: boolean;
  tint?: string;
  scheme?: 'light' | 'dark';


  interactive?: boolean;
  corners?: ViewStyle;
  animatedRadius?: SharedValue<number>;
};
const AnimatedGlass = Animated.createAnimatedComponent(GlassView);

export function hasAppleAuthGlass() {
  return isGlassEffectAPIAvailable() && isLiquidGlassAvailable();
}

export function AppleAuthGlass({ tint, interactive = false, corners, animatedRadius, scheme = 'light' }: Props) {
  const shape = useAnimatedStyle(() => animatedRadius ? { borderRadius: animatedRadius.get() } : {});
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill} collapsable={false}>
      <AnimatedGlass style={[StyleSheet.absoluteFill, corners, shape]}
        glassEffectStyle="clear" isInteractive={interactive}
        colorScheme={scheme} tintColor={tint} />
    </View>
  );
}
