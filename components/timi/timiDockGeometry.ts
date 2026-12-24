export function timiScreenCorner(
  platform: string, width: number, height: number, bottom: number, sides: number,
): number {
  const shortSide = Math.min(width, height)
  const safeEdge = Math.max(bottom, sides)
  // Expo Go provides safe-area geometry, not an exact display corner radius.
  // Some Android insets include the system navigation bar; cap its influence.
  const insetWeight = platform === 'ios' ? 0.6 : 0.25
  const estimate = shortSide * 0.111 + Math.min(safeEdge, 36) * insetWeight
  return Math.round(Math.max(30, Math.min(64, estimate)))
}

export function timiCornerClearance(radius: number, centerY: number, diameter: number, baseInset: number): number {
  const controlRadius = diameter / 2
  const clearanceRadius = Math.max(0, radius - controlRadius - 2)
  const vertical = Math.max(0, radius - centerY)
  const across = Math.sqrt(Math.max(0, clearanceRadius ** 2 - vertical ** 2))
  const needed = radius - across - controlRadius
  return Math.max(0, Math.min(14, Math.ceil(needed - baseInset)))
}
