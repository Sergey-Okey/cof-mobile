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
const { timiTaskPickerScope, filterTimiPickerTasks } = await import('../lib/timiTaskPicker.ts')
hooks.deregister()
const task = (id, fields = {}) => ({ id, title: id, done: false, type: 'TASK_DAY', tagIds: [], createdAt: 1, ...fields })
const board = (id, ids, fields = {}) => ({ id, name: id, branches: [{ taskIds: ids, directTaskIds: ['direct'], milestones: [{ taskIds: ['stage'] }] }], ...fields })
const tasks = [task('own'), task('own'), task('direct'), task('stage'), task('outside'), task('habit', { type: 'HABIT' }), task('purchase', { type: 'PURCHASE' }), task('done', { done: true }), task('archived', { archivedAt: 1 }), task('deleted'), task('shared', { sharedBoardIds: ['shared-board'] }), task('cross'), task('embedded')]
const personal = board('own-board', ['own', 'habit', 'purchase', 'done', 'archived', 'deleted', 'shared', 'cross', 'embedded'])
const shared = { id: 'shared-board', role: 'owner', shared: true, branches: [{ taskIds: ['cross'] }], tasks: [task('embedded')] }
const data = { branches: { activeBoardId: personal.id, boards: [personal, shared] }, tasks: { tasks, deletedTasks: [task('deleted')] } }

test('only active, personal board-linked task IDs survive; no habits, shared tasks or trash', () => {
  const before = JSON.stringify(data)
  assert.deepEqual(timiTaskPickerScope(data).tasks.map(row => row.id), ['own', 'direct', 'stage'])
  assert.equal(JSON.stringify(data), before, 'querying does not modify workspace')
})

test('missing, unresolved, shared, or non-owner active boards fail closed', () => {
  assert.deepEqual(timiTaskPickerScope(null), { board: null, tasks: [] })
  for (const activeBoardId of [undefined, 'missing', shared.id]) {
    assert.deepEqual(timiTaskPickerScope({ ...data, branches: { ...data.branches, activeBoardId } }).tasks, [])
  }
  for (const role of ['copy', 'viewer', 'editor', 'member']) {
    assert.deepEqual(timiTaskPickerScope({ ...data, branches: { ...data.branches, boards: [{ ...personal, role }, shared] } }).tasks, [])
  }
})

test('search is case-insensitive, word-based, ё-aware, and preserves task identity', () => {
  const row = task('a', { title: 'Отчёт за неделю' })
  const rows = [row, task('b', { title: 'Подготовить письмо' })]
  assert.equal(filterTimiPickerTasks(rows, ' НЕДЕЛЮ   отчет ')[0], row)
  assert.deepEqual(filterTimiPickerTasks(rows, 'нет'), [])
  assert.deepEqual(filterTimiPickerTasks(rows, '  '), rows)
})

test('native entry is a bounded shared editor and draft-only selection', () => {
  const source = readFileSync(new URL('../components/timi/TimiTaskPicker.tsx', import.meta.url), 'utf8')
  assert.match(source, /<EditorSheet title="Выбрать задачу"/)
  assert.match(source, /useWorkspace\(\)/)
  assert.match(source, /onSelect\(task\)/)
  assert.match(source, /committed\.current = true/)
  assert.match(source, /onClose\(\)/)
  assert.doesNotMatch(source, /<GlassSurface|apiRequest\(|toggleTask\(|applyPatch\(|send\(/)
})
