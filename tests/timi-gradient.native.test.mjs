import assert from 'node:assert/strict'
import test from 'node:test'
import { readFileSync } from 'node:fs'

test('Timi edge glow uses the platform inset shadow without a filled shape or custom gradient bands', () => {
  const glow = readFileSync(new URL('../components/ui/InsetAccentGlow.tsx', import.meta.url), 'utf8')
  assert.match(glow, /backgroundColor: 'transparent'/)
  assert.match(glow, /boxShadow: \[\{ offsetX: 0, offsetY: 0, blurRadius: 28, spreadDistance: 5, color: tone, inset: true \}\]/)
  assert.match(glow, /borderRadius: corner.get\(\)/)
  assert.match(glow, /pointerEvents="none"/)
  assert.doesNotMatch(glow, /<Svg|<Path|glowBands|glowRingPath|<BlurView|<GlassSurface/)
})

test('Each tab has an isolated page canvas and Timi adds no opaque overlay', () => {
  const tabs = readFileSync(new URL('../app/(tabs)/_layout.tsx', import.meta.url), 'utf8')
  const screen = readFileSync(new URL('../components/ui/Screen.tsx', import.meta.url), 'utf8')
  const workspace = readFileSync(new URL('../components/timi/TimiWorkspace.tsx', import.meta.url), 'utf8')
  assert.match(tabs, /style=\{\{ flex: 1, backgroundColor: palette.background \}\}/)
  assert.match(tabs, /sceneStyle: \{ backgroundColor: palette.background \}/)
  assert.match(screen, /backgroundColor: transparent \? 'transparent' : palette.background/)
  assert.match(workspace, /<Screen safeTop=\{false\} horizontalInset=\{0\} transparent>/)
  assert.match(workspace, /opacity: voiceActive \? 0 : 1/)
  assert.doesNotMatch(workspace, /backgroundColor: palette.background/)
})

test('Header and Timi use Telegram-style bounded clear glass, never an opaque backing or duplicate blur', () => {
  const header = readFileSync(new URL('../components/navigation/AppHeader.tsx', import.meta.url), 'utf8')
  const composer = readFileSync(new URL('../components/timi/TimiPanel.tsx', import.meta.url), 'utf8')
  assert.doesNotMatch(header, /headerBacking|<BlurView\b/)
  assert.match(header, /bar:\s*\{[\s\S]*?backgroundColor: 'transparent'/)
  assert.equal((header.match(/<GlassSurface variant="chrome" clearMaterial nativeLiquid pointerEvents="none"/g) ?? []).length, 2)
  assert.match(header, /testID="cof-header-identity-glass" style=\{\[StyleSheet.absoluteFill, \{ borderRadius: radius.pill \}\]\}/)
  assert.match(header, /testID="cof-header-actions-glass" style=\{\[StyleSheet.absoluteFill, \{ borderRadius: radius.pill \}\]\}/)
  assert.equal((composer.match(/<GlassSurface variant="chrome" clearMaterial nativeLiquid pointerEvents="none"/g) ?? []).length, 1)
  assert.match(composer, /testID="timi-composer-clear-glass" style=\{\[StyleSheet.absoluteFill, \{ borderRadius: COMPOSER_RADIUS \}\]\}/)
  assert.match(composer, /<OpticalSurfaceBoundary sharedMaterial>/)
  assert.doesNotMatch(composer, /<BlurView\b|<GlassSurface variant="panel"/)
  assert.match(composer, /composerClip:\s*\{[^}]*backgroundColor: 'transparent'/)
  assert.doesNotMatch(composer, /composerClip:\s*\{[^}]*overflow:/)
  assert.match(composer, /<View style=\{styles.limitBox\} testID="timi-locked-input"/)
  const material = readFileSync(new URL('../components/ui/GlassSurface.tsx', import.meta.url), 'utf8')
  assert.match(material, /nativeLiquid && clearMaterial && preserveLiquid/)
  assert.match(material, /sharedChrome && effective === 'chrome' && clearMaterial/)
  assert.match(material, /clearMaterial \? \(tintColor \?\? 'transparent'\)/)
})
