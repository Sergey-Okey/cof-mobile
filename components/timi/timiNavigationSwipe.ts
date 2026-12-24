export function timiNavigationSwipe(dx: number, dy: number, threshold = 26): boolean | null {
  if (Math.abs(dy) < threshold || Math.abs(dy) < Math.abs(dx) * 1.4) return null
  return dy > 0
}

// The sheet and navigation track the drag before committing visibility.
export function timiNavigationSwipeProgress(start: number, dy: number, travel = 96): number {
  return Math.max(0, Math.min(1, start + dy / Math.max(1, travel)))
}
