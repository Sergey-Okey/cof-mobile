/** Visual-only capsule-to-sheet geometry. No control is transformed. */
export function islandSheetFrame(progress: number, width: number, height: number, safeTop: number, radius: number) {
  'worklet'
  const t = Math.max(0, Math.min(1, progress))
  const w = Math.max(1, width), h = Math.max(1, height)
  const initialWidth = Math.min(w, 126)
  const initialHeight = Math.min(h, 30)
  const initialY = Math.max(0, Math.min(safeTop - 34, 20))
  const visualWidth = initialWidth + (w - initialWidth) * t
  return {
    left: (w - visualWidth) / 2,
    top: initialY * (1 - t),
    width: visualWidth,
    height: initialHeight + (h - initialHeight) * t,
    borderRadius: Math.min(initialHeight / 2 + (radius - initialHeight / 2) * t, (initialHeight + (h - initialHeight) * t) / 2),
  }
}
