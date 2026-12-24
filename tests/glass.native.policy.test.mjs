import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import vm from 'node:vm'
import ts from 'typescript'

const source = readFileSync(new URL('../components/ui/glassPolicy.ts', import.meta.url), 'utf8')
const exports = {}
vm.runInNewContext(ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText, { exports })
const { alphaTint, clearIosBlur, COF_LIQUID_GLASS_TINT_OPACITY, neutralLiquidGlassColor, materialForSurface, isOpticalButton, resolveSurfaceVariant } = exports

test('ordinary surfaces never enable optical effects, irrespective of platform or hardware', () => {
  for (const platform of ['ios', 'android', 'web']) {
    for (const available of [false, true]) {
      assert.equal(materialForSurface('surface', platform, available, false, available), 'solid')
      assert.equal(materialForSurface('surface', platform, available, true, available), 'solid')
    }
  }
})

test('edge-free chrome uses native blur; Liquid Glass can only be enabled with its intrinsic highlights', () => {
  assert.equal(materialForSurface('chrome', 'ios', true, false, false), 'blur')
  assert.equal(materialForSurface('chrome', 'ios', true, false, false, true), 'native')
  assert.equal(materialForSurface('chrome', 'ios', false, false, false), 'blur')
  assert.equal(materialForSurface('chrome', 'android', false, false, false), 'solid')
  assert.equal(materialForSurface('chrome', 'android', false, false, true), 'blur')
  assert.equal(materialForSurface('chrome', 'web', false, false, false), 'web')
})

test('the auth canvas remains the only provider of its existing wave backdrop', () => {
  assert.equal(materialForSurface('auth', 'ios', true, true, false), 'provided')
  assert.equal(materialForSurface('auth', 'ios', true, false, false), 'blur')
})

test('primary colored buttons remain regular glass while internal rows are never optical', () => {
  for (const surface of ['glass', 'lens', 'chrome']) assert.equal(isOpticalButton(surface), true)
  for (const surface of ['default', 'neutral', 'plain']) assert.equal(isOpticalButton(surface), false)
})

test('card and outer panel radius stays identical to the collapsed composer dock', () => {
  const themeSource = readFileSync(new URL('../constants/theme.ts', import.meta.url), 'utf8')
  const theme = {}
  vm.runInNewContext(ts.transpileModule(themeSource, { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText, { exports: theme })
  assert.equal(theme.GLASS_BLUR_PX, 90)
  assert.equal(theme.GLASS_NATIVE_BLUR_INTENSITY, 90)
  assert.equal(theme.radius.dock, 40)
  assert.equal(theme.radius.card, theme.radius.dock)
  assert.equal(theme.radius.outerPanel, theme.radius.dock)
})
test('one material per outer panel; an isolated RN modal receives its own glass', () => {
  assert.equal(resolveSurfaceVariant('panel', false), 'panel')
  assert.equal(materialForSurface('panel', 'ios', true, false, false), 'blur')
  assert.equal(materialForSurface('panel', 'ios', true, false, false, true), 'native')
  assert.equal(materialForSurface('panel', 'ios', false, false, false), 'blur')
  assert.equal(materialForSurface('panel', 'web', false, false, false), 'web')
  assert.equal(resolveSurfaceVariant('panel', true), 'surface')
  assert.equal(resolveSurfaceVariant('panel', true, true), 'panel')
  assert.equal(resolveSurfaceVariant('chrome', true), 'chrome')
})
test('translucent material preserves the project RGB hue without a black overlay', () => {
  assert.equal(alphaTint({ r: 30, g: 30, b: 30, a: 1 }, .88), 'rgba(30,30,30,0.88)')
  assert.equal(alphaTint({ r: 250, g: 250, b: 250, a: 1 }, .82), 'rgba(250,250,250,0.82)')
  assert.equal(alphaTint({ r: 48, g: 129, b: 220, a: .6 }, .75), 'rgba(48,129,220,0.45)')
})
test('clear iOS controls use an explicitly light ultra-thin blur without a full-intensity adaptive matte', () => {
  const clear = clearIosBlur('ios', true, false)
  assert.equal(clear.tint, 'systemUltraThinMaterialLight')
  assert.equal(clear.intensity, 30)
  const frosted = clearIosBlur('ios', true, false, 90)
  assert.equal(frosted.tint, 'systemThinMaterialLight')
  assert.equal(frosted.intensity, 90)
  for (const [platform, material, auth] of [['ios', false, false], ['ios', true, true], ['android', true, false], ['web', true, false]]) {
    assert.equal(clearIosBlur(platform, material, auth), null)
  }
  const surface = readFileSync(new URL('../components/ui/GlassSurface.tsx', import.meta.url), 'utf8')
  assert.match(surface, /animatedMaterialCorners, \{ overflow: 'hidden', backgroundColor: 'transparent' \}/)
  assert.match(surface, /tint=\{clearIos\?\.tint/)
})

test('approved native Liquid Glass tint stays at 70% without lowering whole-view opacity', () => {
  assert.equal(COF_LIQUID_GLASS_TINT_OPACITY, 0.70)
  const dark=neutralLiquidGlassColor({r:214,g:214,b:214},{r:44,g:44,b:44},true)
  const light=neutralLiquidGlassColor({r:43,g:43,b:43},{r:232,g:232,b:232},false)
  assert.equal(alphaTint(dark,COF_LIQUID_GLASS_TINT_OPACITY), 'rgba(115,115,115,0.7)')
  assert.equal(alphaTint(light,COF_LIQUID_GLASS_TINT_OPACITY), 'rgba(224,224,224,0.7)')
  const surface=readFileSync(new URL('../components/ui/GlassSurface.tsx', import.meta.url),'utf8')
  assert.match(surface, /neutralLiquidGlassColor\(parseColor\(palette.text\), parseColor\(palette.surface3\), resolved === 'dark'\)/)
  assert.match(surface, /!solid && Platform.OS === 'ios' && \{ opacity: 1 \}/)
})
