import assert from 'node:assert/strict'
import test from 'node:test'
import { groupNotifications } from '../lib/notificationGroups.ts'

const now = new Date(2026, 11, 23, 12)
function notice(id, daysAgo, actionKind = null, actionId = null) {
  const createdAt = new Date(2026, 11, 23 - daysAgo, 8).toISOString()
  return { id, kind: 'reminder', title: 'Test', body: 'Test', actionKind, actionId, priority: 'normal', readAt: null, createdAt }
}
test('groups pending actions first, then today, yesterday and older; leaves data untouched', () => {
  const rows = [notice('old', 4), notice('yesterday', 1), notice('action', 9, 'accept-friend', 'friend'), notice('today', 0)]
  const before = rows.map(r => r.id)
  const groups = groupNotifications(rows, now)
  assert.deepEqual(groups.map(g => g.key), ['action', 'today', 'yesterday', 'older'])
  assert.deepEqual(groups.map(g => g.items[0].id), ['action', 'today', 'yesterday', 'old'])
  assert.deepEqual(rows.map(r => r.id), before)
})
test('unactionable and invalid-date items are not misrepresented as requiring response', () => {
  const rows = [notice('missing', 0, 'open-board'), {...notice('invalid', 2), createdAt: 'bad'}]
  assert.deepEqual(groupNotifications(rows, now).map(g => g.key), ['today','older'])
})