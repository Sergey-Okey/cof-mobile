export type PopoverEdge = 'top' | 'bottom'
export type PopoverAnchor = { x: number; y: number; width: number; height: number; edge?: PopoverEdge }
export type PopoverBounds = { left: number; top: number; right: number; bottom: number }

type PlacementInput = {
  anchor: PopoverAnchor
  bounds: PopoverBounds
  screenHeight: number
  preferredWidth: number | 'full'
  maxHeight: number
  alignment?: 'start' | 'end'
}

const clamp = (n: number, min: number, max: number) => Math.min(Math.max(n, min), Math.max(min, max))

export function edgeForTouch(y: number, screenHeight: number): PopoverEdge {
  return y <= screenHeight / 2 ? 'top' : 'bottom'
}

/** Dock vertically to the touched half's safe edge, never float next to its trigger.
 * Bounds already exclude safe areas and keyboard; horizontal alignment still follows the trigger.
 */
export function placePopover({ anchor, bounds, screenHeight, preferredWidth,
  maxHeight, alignment = 'end' }: PlacementInput) {
  const width = Math.min(Math.max(0, bounds.right - bounds.left),
    preferredWidth === 'full' ? Number.MAX_SAFE_INTEGER : preferredWidth)
  const left = clamp(alignment === 'end' ? anchor.x + anchor.width - width : anchor.x,
    bounds.left, bounds.right - width)
  // Keep the original edge through rotation, keyboard appearance and remeasurement.
  const side = anchor.edge ?? edgeForTouch(anchor.y + anchor.height / 2, screenHeight)
  return {
    left, width, side,
    top: side === 'top' ? bounds.top : undefined,
    bottom: side === 'bottom' ? bounds.bottom : undefined,
    maxHeight: Math.max(0, Math.min(maxHeight, bounds.bottom - bounds.top)),
  }
}
