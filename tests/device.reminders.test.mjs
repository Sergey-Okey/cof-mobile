import assert from 'node:assert/strict'
import test from 'node:test'
import { DEVICE_REMINDER_SCOPE as scope, DEVICE_REMINDER_LIMIT, planDeviceReminders } from '../lib/deviceReminderPlan.ts'

const now = Date.parse('2026-12-19T18:00:00Z')
const at = value => new Date(now + value).toISOString()
const local = (identifier, id, owner, date, tag = scope) => ({ identifier, data: { scope: tag, owner, id, at: Date.parse(date) } })

test('настраивает только ближайшие будущие личные напоминания, без дубликатов', () => {
  const input = [{ id: 'expired', at: at(-3000) }, { id: 'bad', at: 'invalid' }, ...Array.from({ length: 25 }, (_, i) =>
    ({ id: 'rem-' + i, at: at((25 - i) * 4000), text: 'Не показывать на экране блокировки' }))]
  input.push({ ...input.at(-1), at: at(61_000) })
  const { cancel, add } = planDeviceReminders('a', input, [], now)
  assert.deepEqual(cancel, [])
  assert.equal(add.length, DEVICE_REMINDER_LIMIT)
  assert.deepEqual(add[0], { id: 'rem-24', at: now + 4000 })
})

test('сохраняет совпадающие записи, снимает перенесённые и не трогает другие уведомления', () => {
  const existing = [local('old', 'moved', 'a', at(8000)), local('same', 'same', 'a', at(7000)),
    local('duplicate', 'same', 'a', at(7000)), local('previous-account', 'same', 'b', at(7000)),
    local('calendar', 'cal', 'a', at(8000), 'calendar') ]
  const next = planDeviceReminders('a', [{ id: 'same', at: at(7000) }, { id: 'moved', at: at(9000) }], existing, now)
  assert.deepEqual(next.cancel, ['old', 'duplicate', 'previous-account'])
  assert.deepEqual(next.add, [{ id: 'moved', at: now + 9000 }])
  assert.deepEqual(planDeviceReminders('a', null, existing, now).cancel, ['previous-account'])
  assert.deepEqual(planDeviceReminders(null, null, existing, now).cancel, ['old', 'same', 'duplicate', 'previous-account'])
})
