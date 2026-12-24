export type SheetPlacement = 'top' | 'bottom'

/** Put a long action sheet on the same side of the viewport as its trigger. */
export function getSheetPlacement(pageY: number | null | undefined, windowHeight: number): SheetPlacement {
  if (typeof pageY !== 'number' || !Number.isFinite(pageY) || !Number.isFinite(windowHeight) || windowHeight <= 0) return 'bottom'
  return Math.max(0, Math.min(windowHeight, pageY)) < windowHeight / 2 ? 'top' : 'bottom'
}
