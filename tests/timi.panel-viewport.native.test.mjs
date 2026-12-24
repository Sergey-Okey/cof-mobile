import assert from 'node:assert/strict'
import test from 'node:test'
import { readFileSync } from 'node:fs'
const panel = readFileSync(new URL('../components/timi/TimiPanel.tsx', import.meta.url), 'utf8')
const button = readFileSync(new URL('../components/ui/LiquidButton.tsx', import.meta.url), 'utf8')
test('reply options are immediately usable, no collapsed state or arbitrary 220-point cap', () => {
  assert.doesNotMatch(panel, /foldedReply|showReplyToggle|replyToggle|Math.min\(220/)
  assert.match(panel, /availableReplyHeight = Math.max\(0, panelRoom - replyTopInset - replyBottomInset - 8\)/)
  assert.match(panel, /<TimiChoices disabled=\{locked\}/)
  assert.match(panel, /availableReplyHeight < 68 \|\| !!editing \|\| tray/)
})
test('scroll viewport is the bounded actual rounded panel and content goes beneath measured chrome', () => {
  assert.match(panel, /StyleSheet.absoluteFill, styles.replyViewport, cornerMotion/)
  assert.match(panel, /paddingTop: replyTopInset, paddingBottom: replyBottomInset/)
  assert.match(panel, /replyViewport: \{ overflow: 'hidden' \}/)
  assert.match(panel, /setReplyContentHeight\(Math.ceil\(layout.height\)\)/)
  assert.match(panel, /setBottomChromeHeight\(Math.ceil\(layout.height\)\)/)
  assert.match(panel, /setTopChromeHeight\(Math.ceil\(layout.y \+ layout.height\)\)/)
})
test('only explicit composer action lenses receive independent clear material', () => {
  assert.equal((panel.match(/surface="lens" independentMaterial/g) ?? []).length, 4)
  assert.match(button, /independentMaterial = false/)
  assert.match(button, /isolated=\{independentMaterial\} nativeLiquid=\{independentMaterial\}/)
  assert.match(panel, /<OpticalSurfaceBoundary sharedMaterial>/)
})
