import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { isTimiPlanCarousel, carouselGeometry, carouselIndexAt, clampCarouselIndex } from '../lib/timiPlanCarousel.ts'

const items = [{ label: 'Первый этап', hint: 'Настоящая задача' }, { label: 'Второй этап' }]
test('only a genuine marked plan with multiple read-only cards becomes a carousel', () => {
  assert.equal(isTimiPlanCarousel({ kind: 'cards', title: 'План', items }), false)
  assert.equal(isTimiPlanCarousel({ kind: 'cards', presentation: 'sequence', items }), true)
  for (const kind of ['stats', 'list']) assert.equal(isTimiPlanCarousel({ kind, presentation: 'sequence', items }), false)
  assert.equal(isTimiPlanCarousel({ kind: 'cards', presentation: 'sequence', items: [items[0]] }), false)
  assert.equal(isTimiPlanCarousel({ kind: 'cards', presentation: 'sequence', items: [{ label: 'a', actions: ['remove'] }, items[1]] }), false)
})

test('card centering, neighbor peek, cancellation and bounds at narrow and wide sizes', () => {
  for (const width of [200, 240, 280, 320, 390, 430, 700]) {
    const { cardWidth, interval, inset } = carouselGeometry(width, 8, 12)
    assert.equal(cardWidth + 2 * inset, width)
    assert.equal(interval, cardWidth + 8)
    assert.ok(inset > 8)
    assert.equal(carouselIndexAt(interval * .2, interval, 5), 0)
    assert.equal(carouselIndexAt(interval * .64, interval, 5), 1)
    assert.equal(carouselIndexAt(interval * 30, interval, 5), 4)
    assert.equal(carouselIndexAt(-interval, interval, 5), 0)
    assert.equal(carouselIndexAt(interval * 3, interval, 5), 3)
  }
  assert.equal(clampCarouselIndex(4, 2), 1)
  assert.equal(carouselIndexAt(12, 0, 0), 0)
})

test('native Monogram interaction uses real items, alternative controls and no completion fabrication', () => {
  const component = readFileSync(new URL('../components/timi/TimiPlanCarousel.tsx', import.meta.url), 'utf8')
  const widget = readFileSync(new URL('../components/timi/TimiWidget.tsx', import.meta.url), 'utf8')
  const source = readFileSync(new URL('../lib/timi.tsx', import.meta.url), 'utf8')
  assert.match(source, /kind: 'cards', presentation: 'sequence', title, items: items.slice\(0, 12\).map/)
  assert.match(source, /const title = 'Этапы плана'/)
  assert.match(source, /taskTitles.slice\(0, 3\).map/)
  assert.match(widget, /isTimiPlanCarousel\(widget\) \? \(\s*<TimiPlanCarousel items=\{widget.items\}/)
  assert.match(component, /snapToInterval=\{interval\}/)
  assert.match(component, /Предыдущая карточка/)
  assert.match(component, /Следующая карточка/)
  assert.match(component, /animated: settings.animationsEnabled && !reduceMotion/)
  assert.match(component, /accessibilityRole="adjustable"/)
  assert.doesNotMatch(component, /progressbar|выполнено|<GlassSurface|LinearGradient/)
})