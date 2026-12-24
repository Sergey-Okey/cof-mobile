/** One continuous press depth drives bounded paint-only deformation. A negative
 * spring overshoot represents release; zero is exactly the original geometry. */
export function liquidPressPaint(depth: number) {
  'worklet'
  const t = Number.isFinite(depth) ? Math.max(-0.2, Math.min(1, depth)) : 0
  return {
    // The glass is compressed more vertically than horizontally, then settles.
    scaleX: 1 - 0.035 * t,
    scaleY: 1 - 0.105 * t,
    // Plain/neutral controls never shimmer or bounce their hit areas.
    plainAlpha: 1 - 0.14 * Math.max(0, t),
  }
}
