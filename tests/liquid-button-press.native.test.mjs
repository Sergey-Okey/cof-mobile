import assert from 'node:assert/strict'
import test from 'node:test'
import { readFileSync } from 'node:fs'
import { liquidPressPaint } from '../components/ui/liquidPressMotion.ts'

const source = readFileSync(new URL('../components/ui/LiquidButton.tsx', import.meta.url), 'utf8')

test('material compression is continuous, bounded and returns to the exact resting shape', () => {
  assert.deepEqual(liquidPressPaint(0), { scaleX: 1, scaleY: 1, plainAlpha: 1 })
  const pressed = liquidPressPaint(1)
  assert.equal(pressed.scaleX, 0.965)
  assert.equal(pressed.scaleY, 0.895)
  const half = liquidPressPaint(0.5)
  assert.ok(half.scaleY < half.scaleX && half.scaleY > pressed.scaleY)
  assert.deepEqual(liquidPressPaint(20), pressed)
  const rebound = liquidPressPaint(-0.2)
  assert.ok(rebound.scaleY > 1 && rebound.scaleY <= 1.021000000001)
  assert.equal(rebound.plainAlpha, 1)
  assert.deepEqual(liquidPressPaint(-200), rebound)
  assert.deepEqual(liquidPressPaint(Number.NaN), liquidPressPaint(0))
  assert.deepEqual(liquidPressPaint(Number.POSITIVE_INFINITY), liquidPressPaint(0))
})

test('one existing glass surface moves independently of its stable native press target', () => {
  assert.match(source, /<AnimatedPressable \{\.\.\.props\}/)
  assert.match(source, /<Animated.View pointerEvents="none" accessible=\{false\} importantForAccessibility="no-hide-descendants"\s*style=\{\[StyleSheet.absoluteFill, Platform.OS === 'web' && styles.webBackdrop, materialMotion\]\}/)
  assert.equal((source.match(/<GlassSurface /g) ?? []).length, 1)
  assert.match(source, /clearMaterial isolated=\{independentMaterial\} nativeLiquid=\{independentMaterial\}/)
  assert.match(source, /!optical && touchStyle\]/)
  assert.match(source, /opacity: plainOpacity \* liquidPressPaint/)
  assert.doesNotMatch(source, /<GlassRim|<BlurView|<LinearGradient/)
})

test('cancel and release restore paint, callback and haptic semantics remain native', () => {
  assert.match(source, /onPressIn=\{\(event\) => \{ press\(true\); onPressIn\?\.\(event\) \}\}/)
  assert.match(source, /onPressOut=\{\(event\) => \{ press\(false\); onPressOut\?\.\(event\) \}\}/)
  assert.match(source, /onTouchCancel=\{\(event\) => \{ press\(false\); onTouchCancel\?\.\(event\) \}\}/)
  assert.match(source, /if \(!enabled \|\| disabled\) depth\.set\(0\)/)
  assert.match(source, /enabled && !disabled \? depth.get\(\) : 0/)
  assert.match(source, /depth.set\(withSpring\(down \? 1 : 0/)
  assert.match(source, /overshootClamping: down/)
  assert.match(source, /reduceMotion: ReduceMotion.System/)
  assert.match(source, /if \(feedback\) selectionFeedback\(\); onPress\(event\)/)
})

test('disabled independent composer lenses keep neutral contrast without restoring accent or generic tint', () => {
  assert.match(source, /const independentTint = colorMix\(palette.text, palette.surface3, resolved === 'dark' \? 52 : 2\)/)
  assert.match(source, /independentMaterial \? \(props.disabled \? independentTint : tinted \?\? independentTint\)/)
  assert.match(source, /tintColor=\{glassTint\}/)
})
