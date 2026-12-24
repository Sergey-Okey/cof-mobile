// Keep real optical surfaces explicit: a regular card never draws native glass
// or a fullscreen backdrop, including when a native optical API is available.
export type GlassVariant = 'surface' | 'chrome' | 'panel' | 'auth';
export type GlassMaterial = 'solid' | 'native' | 'web' | 'blur' | 'provided';

// UIKit Liquid Glass intrinsically reflects light at its edges. The public
// API cannot disable that reflection separately; use native blur for the
// requested edge-free material, with existing fluid animations intact.
export const NATIVE_GLASS_EDGE_HIGHLIGHTS = false;

// User-approved COF chrome: 70% themed pigment, not opacity on the GlassView.
// Keep the native refraction and controls at full opacity.
export const COF_LIQUID_GLASS_TINT_OPACITY = 0.70;

export function materialForSurface(
  variant: GlassVariant,
  platform: string,
  nativeGlass: boolean,
  backdropProvided: boolean,
  androidBlur: boolean,
  edgeHighlights = NATIVE_GLASS_EDGE_HIGHLIGHTS,
): GlassMaterial {
  if (variant === 'surface') return 'solid';
  if (backdropProvided) return 'provided';
  if ((variant === 'chrome' || variant === 'panel') && platform === 'ios' && nativeGlass && edgeHighlights) return 'native';
  if (platform === 'web') return 'web';
  if (platform === 'android' && !androidBlur) return 'solid';
  return 'blur';
}
export type ButtonSurface = 'default' | 'neutral' | 'plain' | 'glass' | 'lens' | 'chrome';

// Only deliberate action/lens/chrome buttons request a bounded optical layer.
// Ordinary controls and internal rows stay solid/plain.
export function isOpticalButton(surface: ButtonSurface): boolean {
  return surface === 'glass' || surface === 'lens' || surface === 'chrome';
}
export function resolveSurfaceVariant(variant: GlassVariant, parentOptical: boolean, isolated = false): GlassVariant {
  // A glass child panel inside another panel/primary composer is an opaque
  // themed element. Explicit compact action buttons (chrome) remain optical.
  return parentOptical && !isolated && variant === 'panel' ? 'surface' : variant;
}
// Preserve RGB hue exactly when applying translucency; never mix a visible
// black mask over an optical surface.
export function alphaTint(color: { r: number; g: number; b: number; a: number }, opacity: number): string {
  const alpha = Math.min(1, Math.max(0, color.a * opacity));
  return 'rgba(' + [color.r, color.g, color.b, Number(alpha.toFixed(4))].join(',') + ')';
}
// Expo maps its default tint to UIKit .regular, which inserts a strong
// system-adaptive matte at full intensity. A clear control should use the
// explicit lighter ultra-thin material and only a fraction of that effect.
// Keep dense modal/navigation material and Android/Web unchanged.
export function clearIosBlur(platform: string, clearMaterial: boolean, auth: boolean, frostedIntensity?: number) {
  if (platform !== 'ios' || !clearMaterial || auth) return null;
  // Use one UIKit blur effect. The explicitly light system material avoids the dark adaptive matte.
  return frostedIntensity === undefined
    ? { tint: 'systemUltraThinMaterialLight' as const, intensity: 30 }
    : { tint: 'systemThinMaterialLight' as const, intensity: frostedIntensity };
}

// Opacity and pigment are separate. At 70%, a dark page token would
// turn clear glass into a charcoal plate. Lift the glass tone towards text
// in dark mode, and keep it almost neutral-white in the light theme.
export function neutralLiquidGlassColor(text: {r:number;g:number;b:number}, surface: {r:number;g:number;b:number}, dark: boolean) {
  const weight = dark ? .42 : .04;
  const blend = (a:number,b:number) => Math.round(a * weight + b * (1 - weight));
  return { r: blend(text.r,surface.r), g: blend(text.g,surface.g), b: blend(text.b,surface.b), a: 1 };
}
