export const TAB_ICON_ANIMATION_MS = 260;

type TabIconPose = { translateY: number; rotate: number; scaleX: number; scaleY: number };

/** A preview or repeated selection cannot start an animation. */
export function shouldPlayTabIcon(previouslyFocused: boolean, focused: boolean, enabled: boolean) {
  return enabled && focused && !previouslyFocused;
}

/** Small normalized glyph-only gestures; every curve starts and ends at rest. */
export function tabIconPose(name: string, progress: number): TabIconPose {
  'worklet';
  const rest = { translateY: 0, rotate: 0, scaleX: 1, scaleY: 1 };
  if (!Number.isFinite(progress) || progress <= 0 || progress >= 1) return rest;
  // Sine envelope keeps the peak small and ensures the outline settles exactly.
  const pulse = Math.sin(Math.PI * progress);
  const sway = pulse * Math.sin(2 * Math.PI * progress);
  switch (name) {
    case 'board': // One soft breath in Timi's dot sphere.
      return { ...rest, scaleX: 1 + .085 * pulse, scaleY: 1 + .085 * pulse };
    case 'index': // Satisfying compressed checkmark.
      return { ...rest, scaleX: 1 + .065 * pulse, scaleY: 1 - .115 * pulse };
    case 'calendar': // A small page tilt that returns to the upright calendar.
      return { ...rest, rotate: 8 * sway, translateY: -1 * pulse };
    case 'friends': // The two silhouettes gather together and settle.
      return { ...rest, scaleX: 1 - .105 * pulse, scaleY: 1 + .045 * pulse };
    case 'analytics': // An ascending bar-like lift (not a layout shift).
      return { ...rest, translateY: -3 * pulse, scaleY: 1 + .075 * pulse };
    case 'more': // Two tiny oscillations in the ellipsis.
      return { ...rest, rotate: 7 * pulse * Math.sin(4 * Math.PI * progress) };
    default:
      return rest;
  }
}
