// The scroll viewport is the whole transparent tab scene. Obstacles reserve
// content space, not clipping rectangles. Offsets are measured in that canvas.
export function timiFeedPadding(headerHeight: number, composerHeight: number, topGap: number, bottomGap: number) {
  return { paddingTop: Math.max(0, headerHeight) + topGap, paddingBottom: Math.max(0, composerHeight) + bottomGap }
}

export function timiAnswerScrollOffset(messageTop: number, reservedTop: number, contentHeight: number, viewportHeight: number) {
  return Math.max(0, Math.min(messageTop - reservedTop, Math.max(0, contentHeight - viewportHeight)))
}

// An already visible final reply stays visible if keyboard/composer grows.
export function timiIsNearEnd(contentHeight: number, viewportHeight: number, offset: number, threshold = 48) {
  return Math.max(0, contentHeight - viewportHeight - offset) <= threshold
}
