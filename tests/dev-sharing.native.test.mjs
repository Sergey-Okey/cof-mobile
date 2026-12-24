import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createDevSharingState, updateDevMembership, updateDevBoardAccess, updateDevRelation, searchDevPeople } from '../lib/devSharing.ts'

test('Dev relations are isolated fixtures and only incoming requests can be accepted', () => {
  const initial = createDevSharingState()
  assert.equal(updateDevRelation(initial, 'real-account', 'request'), initial)
  assert.equal(updateDevRelation(initial, 'dev-person-03', 'accept'), initial)
  const accepted = updateDevRelation(initial, 'dev-person-02', 'accept')
  assert.equal(accepted.relations['dev-person-02'], 'friend')
  assert.equal(initial.relations['dev-person-02'], 'incoming')
  assert.deepEqual(searchDevPeople('уЧАсТник 04').map(item => item.id), ['dev-person-04'])
  assert.deepEqual(searchDevPeople('person@example.test'), [])
})

test('Dev sharing restricts role mutation to actual local owner-board IDs and known friends', () => {
  const initial = createDevSharingState()
  assert.equal(updateDevMembership(initial, ['dev-board'], 'other-board', 'dev-person-01', 'editor'), initial)
  assert.equal(updateDevMembership(initial, ['dev-board'], 'dev-board', 'dev-person-02', 'editor'), initial)
  const membership = updateDevMembership(initial, ['dev-board'], 'dev-board', 'dev-person-01', 'viewer')
  assert.equal(membership.memberships['dev-board']['dev-person-01'], 'viewer')
  assert.deepEqual(updateDevMembership(membership, ['dev-board'], 'dev-board', 'dev-person-01', null).memberships['dev-board'], {})
  assert.deepEqual(initial.memberships, {})
})

test('accepted Dev board example exposes no change to workspace or real shared-board roles', () => {
  const initial = createDevSharingState()
  const joined = updateDevBoardAccess(initial, 'dev-shared-invite', 'accept')
  assert.ok(joined.joined.includes('dev-shared-invite'))
  assert.ok(!joined.pending.includes('dev-shared-invite'))
  assert.equal(updateDevBoardAccess(joined, 'remote-board', 'join'), joined)
  assert.ok(!updateDevBoardAccess(joined, 'dev-shared-invite', 'leave').joined.includes('dev-shared-invite'))
})

test('Dev routes guard local UI and retain the signed-in backend panels', () => {
  const read = path => readFileSync(new URL('../' + path, import.meta.url), 'utf8')
  const friends = read('app/(tabs)/friends.tsx'), local = read('components/friends/DevSharingPanel.tsx'), profile = read('app/profile.tsx')
  assert.match(friends, /localDev \? <DevSharingPanel/)
  assert.match(friends, /<BoardsPanel/)
  assert.match(friends, /<FriendsPanel/)
  assert.match(local, /LOCAL_DEV_ENABLED && devMode \? <LocalSharing/)
  assert.doesNotMatch(local, /apiRead|apiRequest|fetch\(|https:\/\//)
  assert.match(local, /!board.shared && \(!board.role \|\| board.role === 'owner'\)/)
  assert.match(local, /только просмотр/)
  assert.match(profile, /if \(devMode && LOCAL_DEV_ENABLED\)/)
  assert.match(profile, /await applyPatch\(current =>/)
  assert.match(profile, /await updateProfile\(/)
})
