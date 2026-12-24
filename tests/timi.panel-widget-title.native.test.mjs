import test from 'node:test'
import assert from 'node:assert/strict'
import { registerHooks } from 'node:module'
import { readFileSync } from 'node:fs'

const hooks = registerHooks({ resolve(specifier, context, next) {
  try { return next(specifier, context) }
  catch (error) {
    if (error.code !== 'ERR_MODULE_NOT_FOUND' || !specifier.startsWith('./') || /\.[a-z]+$/i.test(specifier)) throw error
    return next(specifier + '.ts', context)
  }
} })
const { timiPanelWidgetTitle } = await import('../lib/timiPanelWidgetTitle.ts')
hooks.deregister()

test('composer title follows visible widget, not a stale or hidden response', () => {
  for (const [kind,label] of [['tasks','Задачи'],['habits','Привычки'],['stats','Статистика'],['calendar','Календарь'],['boards','Доски']]) {
    assert.equal(timiPanelWidgetTitle(true,kind,{kind:'cards',title:'Другое'}),label)
    assert.equal(timiPanelWidgetTitle(false,kind,{kind:'cards',title:'Другое'}),null)
  }
  assert.equal(timiPanelWidgetTitle(true,null,{kind:'list',title:'  План\nдел  '}),'План дел')
  assert.equal(timiPanelWidgetTitle(true,null,{kind:'stats'}),'Статистика')
  assert.equal(timiPanelWidgetTitle(true,null,{kind:'list',title:'     '}),'Список')
  assert.equal(timiPanelWidgetTitle(true,null,{kind:'cards',presentation:'sequence',title:'Этапы'}),null)
  assert.equal(timiPanelWidgetTitle(true,null,null),null)
})

test('external title suppresses only the duplicate heading, never the live-widget close or date navigation', () => {
  const widget = readFileSync(new URL('../components/timi/TimiWidget.tsx', import.meta.url), 'utf8')
  const live = readFileSync(new URL('../components/timi/TimiLiveWidgets.tsx', import.meta.url), 'utf8')
  assert.match(widget, /embedded = false, externalTitle = false/)
  assert.match(widget, /widget.title && !\(embedded && externalTitle\)/)
  assert.match(live, /externalTitle = false/)
  assert.match(live, /\{!externalTitle && <>[\s\S]*?timi-live-widget-title[\s\S]*?<\/>\}[\s\S]*?accessibilityLabel="Закрыть виджет"[\s\S]*?onPress=\{onClose\}/)
  assert.equal((live.match(/externalTitle && styles.externalHeading/g)??[]).length,1)
})

test('composer title has a symmetric measured slot with the same corner row offset and no duplicate heading', () => {
  const panel = readFileSync(new URL('../components/timi/TimiPanel.tsx', import.meta.url), 'utf8')
  assert.match(panel,/left: CORNER_BUTTON_SIZE \+ space\[2\] \+ cornerInsetDelta \* dockProgress.get\(\)/)
  assert.match(panel,/right: CORNER_BUTTON_SIZE \+ space\[2\] \+ cornerInsetDelta \* dockProgress.get\(\)/)
  assert.match(panel,/top: cornerDrop \* dockProgress.get\(\), height: CORNER_BUTTON_SIZE/)
  assert.match(panel,/testID="timi-composer-widget-title"/)
  assert.match(panel,/externalTitle=\{!!widgetTitle\}/)
})
