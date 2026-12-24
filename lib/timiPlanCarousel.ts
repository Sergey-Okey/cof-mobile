import type { TimiWidget } from './timi'

// Only the explicit presentation marker on a real structured plan opts in.
// Generic cards, comparisons, metrics, lists and action rows stay unchanged.
export function isTimiPlanCarousel(widget: TimiWidget): boolean {
  return widget.kind === 'cards' && widget.presentation === 'sequence' &&
    widget.items.length > 1 && widget.items.every(item => !!item.label.trim() && !item.actions?.length)
}
export function carouselGeometry(rawWidth: number, gap: number, peek: number) {
  const width = Math.max(0, Math.floor(rawWidth))
  const inset = Math.min(peek + gap, Math.floor(width / 8))
  const cardWidth = Math.max(1, width - inset * 2)
  return { width, inset, cardWidth, interval: cardWidth + gap }
}

export function clampCarouselIndex(index: number, count: number) {
  return Math.max(0, Math.min(Math.max(0, count - 1), Number.isFinite(index) ? Math.round(index) : 0))
}

export function carouselIndexAt(offset: number, interval: number, count: number) {
  return clampCarouselIndex(interval > 0 ? offset / interval : 0, count)
}