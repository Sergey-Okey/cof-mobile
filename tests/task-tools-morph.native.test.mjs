import assert from 'node:assert/strict'
import test from 'node:test'
import { taskToolsBack } from '../components/tasks/taskToolsNavigation.ts'
import { placePopover } from '../components/ui/popoverPlacement.ts'

test('tag and board selections from filters return to the same surface', () => {
  assert.equal(taskToolsBack('tags'), 'filters')
  assert.equal(taskToolsBack('boards-from-filters'), 'filters')
})

test('direct board picker or filter root dismiss rather than open another modal', () => {
  assert.equal(taskToolsBack('boards'), null)
  assert.equal(taskToolsBack('filters'), null)
})

test('morphing the available height preserves the original anchored edge through keyboard changes', () => {
  const base = { anchor: { x: 90, y: 680, width: 280, height: 44, edge: 'bottom' }, screenHeight: 844,
    preferredWidth: 'full', maxHeight: 460 }
  const open = placePopover({ ...base, bounds: { left: 0, right: 390, top: 0, bottom: 844 } })
  const keyboard = placePopover({ ...base, bounds: { left: 0, right: 390, top: 0, bottom: 320 } })
  assert.equal(open.side, 'bottom')
  assert.equal(keyboard.side, 'bottom')
  assert.equal(keyboard.bottom, 320)
  assert.equal(keyboard.maxHeight, 320)
})
