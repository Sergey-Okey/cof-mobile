import test from 'node:test'
import assert from 'node:assert/strict'
import { getSheetPlacement } from '../lib/sheetPlacement.ts'

test('long action sheets stay on the trigger half in portrait and landscape', () => {
  assert.equal(getSheetPlacement(120, 844), 'top')
  assert.equal(getSheetPlacement(800, 844), 'bottom')
  assert.equal(getSheetPlacement(195, 390), 'bottom')
  assert.equal(getSheetPlacement(100, 390), 'top')
})
test('invalid or accessibility events safely fall back to bottom', () => {
  assert.equal(getSheetPlacement(undefined, 844), 'bottom')
  assert.equal(getSheetPlacement(NaN, 844), 'bottom')
  assert.equal(getSheetPlacement(120, 0), 'bottom')
})
