import assert from 'node:assert/strict'
import test from 'node:test'
import { edgeForTouch, placePopover } from '../components/ui/popoverPlacement.ts'

const bounds = { left: 12, right: 378, top: 62, bottom: 802 }
const place = (anchor, extra = {}) => placePopover({ anchor, bounds, screenHeight: 844, preferredWidth: 280, maxHeight: 380, ...extra })

test('top-half profile touches safe top rather than floating below trigger', () => {
  const p = place({ x: 327, y: 112, width: 44, height: 44 }, { preferredWidth: 'full' })
  assert.equal(p.side, 'top')
  assert.equal(p.top, 62)
  assert.equal(p.bottom, undefined)
  assert.equal(p.left, 12)
  assert.equal(p.width, 366)
  assert.equal(p.maxHeight, 380)
})

test('bottom-half board picker touches safe bottom, not its trigger', () => {
  const p = place({ x: 90, y: 700, width: 282, height: 44 })
  assert.equal(p.side, 'bottom')
  assert.equal(p.bottom, 802)
  assert.equal(p.top, undefined)
  assert.equal(p.left, 92)
  assert.equal(p.maxHeight, 380)
})

test('keyboard-safe bottom stays pinned to keyboard edge; width never exceeds available space', () => {
  const p = place({ x: 295, y: 690, width: 110, height: 44, edge: 'bottom' }, {
    bounds: { left: 16, right: 305, top: 30, bottom: 300 }, preferredWidth: 360,
  })
  assert.equal(p.side, 'bottom')
  assert.equal(p.width, 289)
  assert.equal(p.left, 16)
  assert.equal(p.bottom, 300)
  assert.equal(p.maxHeight, 270)
})

test('orientation and remeasurement preserve the originally touched edge', () => {
  assert.equal(edgeForTouch(180, 400), 'top')
  assert.equal(edgeForTouch(225, 400), 'bottom')
  const p = place({ x: 80, y: 50, width: 60, height: 44, edge: 'bottom' }, {
    screenHeight: 400, bounds: { left: 44, right: 800, top: 24, bottom: 366 },
  })
  assert.equal(p.side, 'bottom')
  assert.equal(p.bottom, 366)
  assert.equal(p.maxHeight, 342)
})
