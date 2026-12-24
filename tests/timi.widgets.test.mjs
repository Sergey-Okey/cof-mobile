import test from 'node:test'
import { readFileSync } from 'node:fs'
import { parseColor, colorMix } from '../components/timi/timiTheme.ts'
import assert from 'node:assert/strict'
import { widgetTileWidth, resolveNativeChoiceIcons, widgetTaskLocked, TIMI_CHOICE_ICONS, timiAttachmentTileSize, timiAttachmentStripHeight } from '../lib/timiWidgetLayout.ts'

test('mobile widgets allocate equal columns within available width', () => {
  assert.equal(widgetTileWidth(312, 8, 140, 4), 154)
  assert.equal(widgetTileWidth(279, 2, 140, 4), 279)
  assert.equal(widgetTileWidth(312, 4, 74, 4), 75)
  assert.equal(widgetTileWidth(250, 1, 74, 4), 250)
  assert.equal(widgetTileWidth(0, 3, 74, 4), undefined)
  assert.equal(widgetTileWidth(300, 0, 74, 4), undefined)
})
test('choice icons use semantic fallbacks for invalid and repeated model ids', () => {
  const values = resolveNativeChoiceIcons([
    {label:'Собрать бюджет',icon:'<script>'},
    {label:'Завтра',icon:'wallet'},
    {label:'Начать проект',icon:'rocket'},
    {label:'Учиться',icon:'rocket'},
    {label:'Другое',icon:' toString '},
  ])
  assert.deepEqual(values,['wallet','calendar','rocket','book','help'])
  assert.equal(new Set(values).size,values.length)
  assert.ok(values.every(value=>TIMI_CHOICE_ICONS.includes(value)))
})
test('live-widget task controls preserve shared-board read-only rules', () => {
  const restrictedBoards = new Set(['viewer'])
  const restrictedTasks = new Set(['locked'])
  assert.equal(widgetTaskLocked('personal',undefined,'owner',restrictedBoards,restrictedTasks),false)
  assert.equal(widgetTaskLocked('locked',undefined,'owner',restrictedBoards,restrictedTasks),true)
  assert.equal(widgetTaskLocked('personal',['viewer'],'owner',restrictedBoards,restrictedTasks),true)
  assert.equal(widgetTaskLocked('other',undefined,'viewer',restrictedBoards,restrictedTasks),true)
})

test('attachment tiles remain square and reserve one row in portrait and compact keyboard layouts', () => {
  assert.equal(timiAttachmentTileSize(440, 66), 88)
  assert.equal(timiAttachmentTileSize(230, 66), 56)
  assert.equal(timiAttachmentTileSize(140, 66), 48)
  assert.equal(timiAttachmentStripHeight(88, true), 96)
  assert.equal(timiAttachmentStripHeight(56, true), 64)
  assert.equal(timiAttachmentStripHeight(88, false), 0)
})
test('composer contains one horizontal glass attachment strip with preserved preview and remove controls', () => {
  const panel = readFileSync(new URL('../components/timi/TimiPanel.tsx', import.meta.url), 'utf8')
  const strip = readFileSync(new URL('../components/timi/TimiAttachmentStrip.tsx', import.meta.url), 'utf8')
  assert.equal((panel.match(/<TimiAttachmentStrip\b/g) ?? []).length, 1)
  assert.match(panel, /setBottomChromeHeight\(Math.ceil\(layout.height\)\)/)
  assert.match(strip, /<ScrollView horizontal nestedScrollEnabled/)
  assert.match(strip, /width: size, height: size/)
  assert.match(strip, /flexWrap: 'nowrap'/)
  assert.match(strip, /testID="timi-photo-preview"/)
  assert.match(strip, /testID="timi-attachment-selected"/)
  assert.match(strip, /onRemovePhoto/)
  assert.match(strip, /onRemoveFile/)
  assert.match(strip, /surface="glass"/)
})

test('short hex panel tints preserve their actual hue and alpha', () => {
  assert.deepEqual(parseColor('#fff'), {r:255,g:255,b:255,a:1})
  assert.deepEqual(parseColor('#1e1'), {r:17,g:238,b:17,a:1})
  assert.equal(parseColor('#abc8').a,136/255)
  assert.equal(colorMix('#fff','#000',50),'rgba(128,128,128,1)')
})

test('attachment and metric alignment use themed surfaces without a black photo overlay', () => {
  const strip = readFileSync(new URL('../components/timi/TimiAttachmentStrip.tsx', import.meta.url), 'utf8')
  const widgets = readFileSync(new URL('../components/timi/TimiWidget.tsx', import.meta.url), 'utf8')
  const live = readFileSync(new URL('../components/timi/TimiLiveWidgets.tsx', import.meta.url), 'utf8')
  assert.doesNotMatch(strip, /photoLabel|rgba\(0,0,0,/)
  assert.match(strip, /alignItems: 'center', justifyContent: 'center', padding: space\[1\]/)
  assert.match(strip, /tileLabel: \{ textAlign: 'center'/)
  assert.match(widgets, /stat: \{ alignItems: 'center', justifyContent: 'center'/)
  assert.match(widgets, /cardItem: \{ alignItems: 'center', justifyContent: 'center'/)
  assert.match(live, /centerMetric: \{ alignItems: 'center', justifyContent: 'center'/)
})

test('Open UI chat content: stable controls, no nested optical plate and honest commit feedback', () => {
  const component = name => readFileSync(new URL('../components/timi/' + name + '.tsx', import.meta.url), 'utf8')
  const surface = component('TimiWidgetSurface')
  const choices = component('TimiChoices')
  const widget = component('TimiWidget')
  const message = component('TimiMessage')
  const text = component('TimiResponseText')
  const live = component('TimiLiveWidgets')
  assert.doesNotMatch(surface, /<GlassSurface|<BlurView|LinearGradient/)
  assert.match(choices, /if \(disabled \|\| blockTap\.current\) return/)
  assert.match(choices, /label=\{option.label\}/)
  assert.match(widget, /if \(!onAction \|\| busy.current\) return/)
  assert.doesNotMatch(widget, /shortHint\(/)
  assert.match(widget, /accessibilityRole="alert"/)
  assert.match(message, /tool: \{ width: space\[11\], height: space\[11\]/)
  assert.match(message, /report:\{borderRadius:radius.md,borderWidth:StyleSheet.hairlineWidth/)
  assert.match(text, /copy:\{fontSize:type.md,lineHeight:26\}/)
  assert.match(live, /accessibilityRole="progressbar"/)
  assert.match(live, /showsHorizontalScrollIndicator=\{false\}/)
})
test('sign-in, profile and Timi reuse the exact same centered action button', () => {
  const button=readFileSync(new URL('../components/ui/ActionButton.tsx',import.meta.url),'utf8')
  const metrics=readFileSync(new URL('../components/ui/actionButtonMetrics.ts',import.meta.url),'utf8')
  const auth=readFileSync(new URL('../components/auth/AuthButton.tsx',import.meta.url),'utf8')
  const profile=readFileSync(new URL('../components/navigation/AppHeader.tsx',import.meta.url),'utf8')
  const choices=readFileSync(new URL('../components/timi/TimiChoices.tsx',import.meta.url),'utf8')
  assert.match(auth,/<ActionButton/)
  assert.match(profile,/<ActionButton testID="cof-profile-open"[^\n]*variant="secondary"/)
  assert.match(profile,/<ActionButton testID="cof-profile-logout"[^\n]*variant="danger"/)
  assert.match(choices,/<ActionButton[^\n]*label=\{option.label\} variant="secondary"/)
  assert.match(metrics,/ACTION_BUTTON_HEIGHT = 58/)
  assert.match(metrics,/ACTION_BUTTON_RADIUS = radius.md/)
  assert.match(button,/minHeight: ACTION_BUTTON_HEIGHT, borderRadius: ACTION_BUTTON_RADIUS/)
  assert.match(button,/alignItems: 'center', justifyContent: 'center'/)
  assert.match(button,/textAlign: 'center'/)
  assert.doesNotMatch(button,/<GlassSurface|<BlurView|LinearGradient/)
})

test('shared action button colors retain WCAG contrast in light and dark themes', async () => {
  const { colors, lightColors } = await import('../constants/theme.ts')
  const { parseColor } = await import('../components/timi/timiTheme.ts')
  const lum = value => { const {r,g,b}=parseColor(value); return [r,g,b].map(x=>x/255).map(x=>x<=.04045?x/12.92:((x+.055)/1.055)**2.4).reduce((sum,v,i)=>sum+v*[.2126,.7152,.0722][i],0) }
  const contrast=(a,b)=>(Math.max(lum(a),lum(b))+.05)/(Math.min(lum(a),lum(b))+.05)
  for(const [palette,blue,purple] of [[colors,'#85b3ff','#bcb1f8'],[lightColors,'#275b9b','#6547a9']]) {
    for(const tone of [blue,purple,palette.success,palette.warning]) assert.ok(contrast(tone,palette.surface2)>=3)
    assert.ok(contrast(palette.text,palette.surface2)>=4.5)
    assert.ok(contrast(palette.background,palette.danger)>=4.5)
  }
})
