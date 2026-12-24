import { createContext, useContext, type ComponentRef, type ReactNode, type RefObject } from 'react';
import { PixelRatio, Platform, StyleSheet, View, type StyleProp, type ViewStyle, type ViewProps } from 'react-native';
import Animated, { type SharedValue, useAnimatedStyle } from 'react-native-reanimated';
import { BlurView } from 'expo-blur';
import { AppleAuthGlass, hasAppleAuthGlass } from './AppleAuthGlass';
import { colorMix, parseColor } from '@/components/timi/timiTheme';
import { useActiveBlurTarget, useBlurTarget } from '@/components/ui/Screen';
import { GLASS_BLUR_PX, GLASS_NATIVE_BLUR_INTENSITY } from '@/constants/theme';
import { useTheme } from '@/lib/theme';

import { alphaTint, clearIosBlur, COF_LIQUID_GLASS_TINT_OPACITY, materialForSurface, neutralLiquidGlassColor, resolveSurfaceVariant, type GlassVariant } from './glassPolicy';

type GlassSurfaceProps = Pick<ViewProps, 'accessibilityViewIsModal' | 'onAccessibilityEscape' | 'pointerEvents'> & {
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
  target?: RefObject<ComponentRef<typeof View> | null>;
  testID?: string;
  // Liquid Glass is opt-in. Ordinary surfaces stay solid; outer panels opt in.
  variant?: GlassVariant;
  isolated?: boolean; // Native Modal has a separate visual backdrop.
  animatedRadius?: SharedValue<number>;
  tintColor?: string;
  clearMaterial?: boolean; // optical effect only, with no matte fill behind it
  nativeLiquid?: boolean; // clear glass pigment and material family
  preserveLiquid?: boolean; // true by default: native Liquid Glass, not a frosted substitute
  recordingFocus?: boolean; // transient composer-only stronger blur, never an additional plate
  backdropProvided?: boolean;
  optical?: boolean;
  interactive?: boolean;
  highlight?: boolean;
  onLayout?: import('react-native').ViewProps['onLayout'];
};

const OpticalContext = createContext(false);
const SharedChromeContext = createContext(false);
export const useSharedChromeMaterial = () => useContext(SharedChromeContext);

// For composers whose optical backdrop is deliberately a separate absolute
// sibling of their content, mark the content boundary without adding a view.
export function OpticalSurfaceBoundary({ children, sharedMaterial = false }: { children: ReactNode; sharedMaterial?: boolean }) {
  const parentShared = useContext(SharedChromeContext);
  return <OpticalContext.Provider value><SharedChromeContext.Provider value={sharedMaterial || parentShared}>{children}</SharedChromeContext.Provider></OpticalContext.Provider>;
}

type MaterialProps = {
  target?: GlassSurfaceProps['target'];
  variant: 'chrome' | 'panel' | 'auth';
  backdropProvided: boolean;
  corners: ViewStyle;
  animatedRadius?: SharedValue<number>;
  interactive: boolean;
  tintColor?: string;
  baseColor?: string;
  clearMaterial: boolean;
  nativeLiquid: boolean;
  preserveLiquid: boolean;
  recordingFocus: boolean;
};

// Only outer panels, navigation/composer, deliberate actions and auth mount optical layers.
// Ordinary rows do not subscribe to blur-target changes.
function SurfaceMaterial({ target, variant, backdropProvided, corners, animatedRadius, interactive, tintColor, baseColor, clearMaterial, nativeLiquid, preserveLiquid, recordingFocus }: MaterialProps) {
  const { palette, resolved } = useTheme();
  const contextTarget = useBlurTarget();
  const globalTarget = useActiveBlurTarget();
  const blurTarget = target ?? contextTarget ?? globalTarget;
  const dark = resolved === 'dark';
  const auth = variant === 'auth';
  const material = materialForSurface(variant, Platform.OS, hasAppleAuthGlass(), backdropProvided,
    blurTarget?.current != null && Number(Platform.Version) >= 31, recordingFocus ? false : nativeLiquid && clearMaterial && preserveLiquid);
  const frosted = nativeLiquid && !preserveLiquid;
  const clearIos = clearIosBlur(Platform.OS, clearMaterial, auth, frosted || recordingFocus ? GLASS_NATIVE_BLUR_INTENSITY : undefined);
  const blurIntensity = recordingFocus ? (Platform.OS === 'android' ? 45 : 100) : (clearIos && nativeLiquid ? GLASS_NATIVE_BLUR_INTENSITY : clearIos?.intensity) ?? (!auth && Platform.OS === 'android' ? 32 : GLASS_NATIVE_BLUR_INTENSITY);
  const blurReductionFactor = Platform.OS === 'android'
    ? (4 * blurIntensity) / (GLASS_BLUR_PX * PixelRatio.get()) : undefined;
  const cssBlur = 'blur(' + GLASS_BLUR_PX + 'px)';
  const webFilter = { backdropFilter: cssBlur, WebkitBackdropFilter: cssBlur } as ViewStyle;

  const source = parseColor(baseColor ?? tintColor ?? palette.surface);
  const rgb = 'rgb(' + [source.r, source.g, source.b].join(',') + ')';
  const chrome = variant === 'chrome';
  const matte = colorMix(rgb, chrome ? palette.surface3 : palette.surface, source.a * 100);
  // Maintain the project surface hue; explicit semantic tints keep their own color.
  const tone = matte;
  const opticalOpacity = dark ? (chrome ? 0.66 : 0.74) : chrome ? 0.64 : 0.76;
  // Flat, uniformly tinted blur fallback. Native Liquid Glass owns its own optical highlights.
  const fill = clearMaterial ? (tintColor ?? 'transparent') : alphaTint(parseColor(tone), opticalOpacity);
  const animatedMaterialCorners = useAnimatedStyle(() => animatedRadius ? { borderRadius: animatedRadius.get() } : {});
  return (
    <>
      {material === 'native' ? (
        <AppleAuthGlass dark={dark} tint={tintColor} interactive={interactive} corners={corners} animatedRadius={animatedRadius} scheme={nativeLiquid ? resolved : undefined} />
      ) : material === 'web' ? (
        <Animated.View pointerEvents="none" testID="cof-clear-glass-blur" style={[
          StyleSheet.absoluteFill, corners, animatedMaterialCorners, webFilter,

        ]} />
      ) : material === 'blur' ? (
        <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, corners, animatedMaterialCorners, { overflow: 'hidden', backgroundColor: 'transparent' }]}>
          <BlurView pointerEvents="none" style={StyleSheet.absoluteFill}
            intensity={blurIntensity}
            tint={clearIos?.tint ?? (auth ? 'systemUltraThinMaterial' : clearMaterial ? 'default' : dark ? 'systemUltraThinMaterialDark' : 'systemUltraThinMaterialLight')}
            blurReductionFactor={blurReductionFactor} blurMethod={Platform.OS === 'android' ? 'dimezisBlurViewSdk31Plus' : undefined}
            blurTarget={Platform.OS === 'android' ? blurTarget ?? undefined : undefined} />
        </Animated.View>
      ) : material === 'solid' ? (
        <View pointerEvents="none" style={[StyleSheet.absoluteFill, corners, { backgroundColor: clearMaterial ? fill : tone }]} />
      ) : null}
      {(material === 'web' || material === 'blur' || (material === 'provided' && clearMaterial)) && !auth && (!clearMaterial || !!tintColor) && (
        <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, corners, animatedMaterialCorners, { backgroundColor: fill }]} />
      )}
      {auth && (
        <View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: alphaTint(parseColor(palette.surface), dark ? 0.72 : 0.80) }]} />
      )}
    </>
  );
}

export function GlassSurface({
  children, style, target, testID, variant = 'surface', isolated = false, backdropProvided = false,
  onLayout, animatedRadius, tintColor, clearMaterial = false, nativeLiquid = false, preserveLiquid = true, recordingFocus = false, interactive = false, highlight = false,
  accessibilityViewIsModal, onAccessibilityEscape, pointerEvents,
}: GlassSurfaceProps) {
  const { palette, glass, accent, resolved } = useTheme();
  const parentOptical = useContext(OpticalContext);
  const sharedChrome = useContext(SharedChromeContext);
  const effective = resolveSurfaceVariant(variant, parentOptical, isolated);
  const solid = effective === 'surface';
  const animatedCorners = useAnimatedStyle(() => animatedRadius ? { borderRadius: animatedRadius.get() } : {});
  const clip = StyleSheet.flatten(style);
  const ownBackground = typeof clip?.backgroundColor === 'string' && clip.backgroundColor !== 'transparent'
    ? clip.backgroundColor : undefined;
  const panelBase = variant === 'panel'
    ? (tintColor ?? ownBackground ?? (highlight ? colorMix(accent, palette.surface, 7) : palette.surface)) : undefined;

  const panelColor = panelBase ? parseColor(panelBase) : null;
  const panelSolid = panelColor ? colorMix('rgb(' + [panelColor.r, panelColor.g, panelColor.b].join(',') + ')', palette.surface, panelColor.a * 100) : undefined;
  // A native regular material without an explicit tint may look black in a
  // dark system scheme. Give all chrome its project surface hue by default.
  const neutralTintBase = panelSolid ?? palette.surface;
  const nativeTintBase = resolved === 'dark'
    ? colorMix(palette.surface3, neutralTintBase, 35) : neutralTintBase;
  // True clear surfaces must never inherit the dark/default matte tint.
  // Deliberately colored glass controls get only a translucent pigment, not an opaque plate.
  const materialTint = clearMaterial ? (nativeLiquid
    ? alphaTint(tintColor ? parseColor(tintColor) : neutralLiquidGlassColor(parseColor(palette.text), parseColor(palette.surface3), resolved === 'dark'), COF_LIQUID_GLASS_TINT_OPACITY)
    : tintColor ? alphaTint(parseColor(tintColor), 0.24) : undefined) : variant === 'panel' || (variant === 'chrome' && !tintColor)
    ? alphaTint(parseColor(nativeTintBase), resolved === 'dark' ? 0.48 : 0.38)
    : tintColor;
  const corners: ViewStyle = {
    borderRadius: clip?.borderRadius,
    borderTopLeftRadius: clip?.borderTopLeftRadius, borderTopRightRadius: clip?.borderTopRightRadius,
    borderBottomLeftRadius: clip?.borderBottomLeftRadius, borderBottomRightRadius: clip?.borderBottomRightRadius,
  };

  return (
    <Animated.View testID={testID} onLayout={onLayout} pointerEvents={pointerEvents} accessibilityViewIsModal={accessibilityViewIsModal} onAccessibilityEscape={onAccessibilityEscape} style={[
      // Card edges are a quiet separator; optical chrome doesn't add a perimeter to the material.
      effective !== 'chrome' && { borderWidth: StyleSheet.hairlineWidth, borderColor: glass.border },
      solid && { backgroundColor: panelBase ?? (highlight ? colorMix(accent, palette.surface, 7) : palette.surface) },
      style,
      clearMaterial && !solid && { backgroundColor: 'transparent', borderWidth: 0 },
      variant === 'panel' && { backgroundColor: solid ? panelSolid : 'transparent' },
      !solid && Platform.OS === 'ios' && { opacity: 1 },
      animatedCorners,
    ]}>
      {effective !== 'surface' && <SurfaceMaterial
        variant={effective} target={target} backdropProvided={backdropProvided || (!isolated && sharedChrome && effective === 'chrome' && clearMaterial)}
        corners={corners} animatedRadius={animatedRadius} interactive={interactive} tintColor={materialTint} baseColor={panelBase} clearMaterial={clearMaterial} nativeLiquid={nativeLiquid} preserveLiquid={preserveLiquid} recordingFocus={recordingFocus} />}
      <OpticalContext.Provider value={(!isolated && parentOptical) || !solid}>{children}</OpticalContext.Provider>
    </Animated.View>
  );
}
