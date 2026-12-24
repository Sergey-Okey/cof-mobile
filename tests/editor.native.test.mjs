import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { registerHooks } from 'node:module'
import test from 'node:test'
const hooks = registerHooks({ resolve(specifier, context, next) {
  if (specifier === '../../lib/calendar' && context.parentURL?.endsWith('/components/forms/editorFormRules.ts')) return next('../../lib/calendar.ts', context)
  return next(specifier, context)
}})
const { compactEditorDate, formatEditorTimeInput, isEditorTime, taskScheduleFields } = await import('../components/forms/editorFormRules.ts')
hooks.deregister()

test('schedule fields use local date, optional time and strict bounds', () => {
  assert.equal(compactEditorDate('2028-02-29'), '29.02.2028')
  assert.equal(compactEditorDate('2026-02-29'), 'Дата')
  assert.equal(compactEditorDate(''), 'Дата')
  assert.equal(formatEditorTimeInput('1a2:3-4X5'), '12:34')
  assert.equal(formatEditorTimeInput('00'), '00')
  assert.equal(isEditorTime('00:00'), true)
  assert.equal(isEditorTime('23:59'), true)
  assert.equal(isEditorTime('24:00'), false)
  assert.equal(isEditorTime('09:60'), false)
  assert.equal(isEditorTime(''), false)
})

test('habit and non-daily task saves never inherit clock schedule', () => {
  assert.deepEqual(taskScheduleFields('HABIT', '2026-12-23', '09:00'), { targetDate: '', targetTime: '' })
  assert.deepEqual(taskScheduleFields('TASK_MONTH', '2026-12-23', '09:00'), { targetDate: '2026-12-23', targetTime: '' })
  assert.deepEqual(taskScheduleFields('TASK_DAY', ' 2026-12-23 ', ' 09:00 '), { targetDate: '2026-12-23', targetTime: '09:00' })
  assert.deepEqual(taskScheduleFields('TASK_DAY', '', ''), { targetDate: '', targetTime: '' })
})

test('task edit, event and tag sheets share a single tinted native sheet and fixed footer; inline creation shares fields', () => {
  const read = path => readFileSync(new URL(path, import.meta.url), 'utf8')
  const sheet = read('../components/forms/EditorSheet.tsx')
  assert.equal((sheet.match(/<Modal\b/g) || []).length, 1)
  assert.equal((sheet.match(/<GlassSurface\b/g) || []).length, 1)
  assert.match(sheet, /variant="panel" isolated tintColor=\{palette\.surface\}/)
  assert.match(sheet, /radius\.outerPanel/)
  assert.match(sheet, /keyboardShouldPersistTaps="handled"/)
  assert.match(sheet, /justifyContent: 'flex-end'/)
  assert.doesNotMatch(sheet, /originY|editorSheetEdge/)
  assert.match(sheet, /<\/ScrollView>\s*\{footer &&/)
  for (const path of ['../components/tasks/TaskForm.tsx', '../components/calendar/CalendarEvents.tsx', '../components/settings/TagManager.tsx']) {
    const source = read(path)
    assert.match(source, /<EditorSheet\b/)
    assert.doesNotMatch(source, /<Modal\b|<GlassSurface\b/)
  }
  const task = read('../components/tasks/TaskForm.tsx')
  assert.match(task, /<EditorField value=\{title\}/)
  assert.match(task, /<ScheduleFields[\s\S]+<EditorField value=\{description\}[\s\S]+styles\.tagGroup/)
  assert.doesNotMatch(task, /<EditorDetails\b/)
  assert.match(task, /return inline \? <InlineTaskEditor[^>]*>\{content\}<\/InlineTaskEditor>[\s\S]+: <EditorSheet[\s\S]+>\{content\}<\/EditorSheet>/)
  assert.match(task, /tagEditorOpen \? <>/)
})

test('creation and edit sheet is always flush bottom; no black tint or glass opacity animation', () => {
  const sheet = readFileSync(new URL('../components/forms/EditorSheet.tsx', import.meta.url), 'utf8')
  assert.match(sheet, /backgroundColor: 'transparent'/)
  assert.match(sheet, /justifyContent: 'flex-end'/)
  assert.match(sheet, /borderTopLeftRadius: radius\.outerPanel/)
  assert.match(sheet, /borderBottomLeftRadius: 0/)
  assert.match(sheet, /keyboardOpen \? EDITOR_INSET : Math\.max\(insets\.bottom, EDITOR_INSET\)/)
  assert.match(sheet, /paddingBottom: bottomPadding/)
  assert.match(sheet, /animationType="none"/)
  assert.doesNotMatch(sheet, /originY|rgba\(0,0,0,|opacity:/)
  assert.match(sheet, /withSpring\(|usePanelEntrance\(true, 'bottom'\)/)
})