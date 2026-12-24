import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { createAlertQueue } from '../lib/alertQueue.ts'

test('alert displays all choices and only runs the selected exact callback once', () => {
  const queue = createAlertQueue()
  const calls = []
  const buttons = ['Наблюдатель', 'Редактор', 'Администратор', 'Отмена']
    .map((text, index) => ({ text, style: index === 3 ? 'cancel' : 'default', onPress: () => calls.push(text) }))
  const id = queue.enqueue('Роль', 'Роль на доске', buttons)
  assert.deepEqual(queue.getSnapshot().buttons.map(item => item.text), buttons.map(item => item.text))
  assert.equal(queue.choose(id, 9), false)
  assert.deepEqual(calls, [])
  assert.equal(queue.choose(id, 1), true)
  assert.equal(queue.choose(id, 1), false)
  assert.deepEqual(calls, ['Редактор'])
  assert.equal(queue.getSnapshot(), null)
})

test('normal cancel and destructive labels preserve independent callbacks and no implicit confirmation', () => {
  const queue = createAlertQueue(); let deleted = 0; let cancelled = 0
  const buttons = [{ text: 'Отмена', style: 'cancel', onPress: () => cancelled++ },
    { text: 'Удалить', style: 'destructive', onPress: () => deleted++ }]
  const first = queue.enqueue('Удаление', 'Удалить задачу?', buttons)
  assert.equal(queue.dismiss(first), false)
  assert.equal(deleted, 0)
  assert.equal(queue.choose(first, 0), true)
  assert.equal(cancelled, 1)
  assert.equal(deleted, 0)
  const next = queue.enqueue('Удаление', 'Удалить задачу?', buttons)
  assert.equal(queue.choose(next, 1), true)
  assert.equal(deleted, 1)
})

test('alerts queued while another is visible are FIFO; callbacks may create a new alert', () => {
  const queue = createAlertQueue(); const seen = []
  const detach = queue.subscribe(() => seen.push(queue.getSnapshot()?.title ?? null))
  const first = queue.enqueue('Первый', undefined, [{ text: 'OK', onPress: () => queue.enqueue('Третий') }])
  const second = queue.enqueue('Второй')
  assert.equal(queue.getSnapshot().title, 'Первый')
  assert.equal(queue.getSnapshot().buttons[0].text, 'OK')
  assert.equal(queue.choose(first, 0), true)
  assert.equal(queue.getSnapshot().id, second)
  assert.equal(queue.choose(second, 0), true)
  const third = queue.getSnapshot()
  assert.equal(third.title, 'Третий')
  assert.equal(queue.choose(third.id, 0), true)
  assert.deepEqual(seen, ['Первый', 'Второй', 'Третий', null])
  detach()
})

test('outside dismissal is permitted only by cancelable and does not choose a button', () => {
  const queue = createAlertQueue(); const calls = []
  const id = queue.enqueue('Диалог', '', [{ text: 'Удалить', style: 'destructive', onPress: () => calls.push('removed') }],
    { cancelable: true, onDismiss: () => calls.push('dismissed') })
  assert.equal(queue.dismiss(id), true)
  assert.equal(queue.dismiss(id), false)
  assert.deepEqual(calls, ['dismissed'])
})

test('facade preserves system native alerts and web has real accessible choice host', () => {
  const read = path => readFileSync(new URL(path, import.meta.url), 'utf8')
  const facade = read('../lib/alert.ts')
  const host = read('../components/forms/WebAlertHost.tsx')
  assert.match(facade, /Platform\.OS === 'web'/)
  assert.match(facade, /NativeAlert\.alert\(\.\.\.args\)/)
  assert.match(host, /role="alertdialog"/)
  assert.match(host, /testID="cof-alert-dialog"/)
  assert.match(host, /request\.buttons\.map/)
  assert.match(host, /webAlertQueue\.choose\(request\.id, index\)/)
  assert.doesNotMatch(host, /window\.alert\(/)
})
