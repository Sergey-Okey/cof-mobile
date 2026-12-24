import assert from 'node:assert/strict'
import test from 'node:test'
import { readFileSync } from 'node:fs'
import { notificationHapticCue, notificationHapticFresh } from '../lib/notificationHaptics.ts'
import { createNotificationPreviewCases } from '../lib/notificationPreview.ts'

test('seven server notification kinds produce seven distinct tactile cues', () => {
  const items = createNotificationPreviewCases(Date.now())
  assert.deepEqual(items.map(notificationHapticCue), ['plan','timi','reminder','friend-request','friend-accepted','board-invite','board-member'])
  assert.equal(new Set(items.map(notificationHapticCue)).size, 7)
  assert.equal(notificationHapticCue({kind:'unknown',actionKind:null}), 'generic')
  assert.equal(notificationHapticFresh(100,1100),true)
  assert.equal(notificationHapticFresh(100,1101),false)
})
test('haptic dispatch is scoped to real toast appearance, settings, foreground and unique IDs', () => {
  const feedback=readFileSync(new URL('../lib/uiFeedback.ts',import.meta.url),'utf8')
  const toast=readFileSync(new URL('../components/navigation/NotificationToast.tsx',import.meta.url),'utf8')
  assert.ok(feedback.includes('shownNotificationIds.has(item.id)'))
  assert.ok(feedback.includes('!hapticsEnabled || AppState.currentState'))
  assert.ok(feedback.includes('performAndroidHapticsAsync(notificationAndroid[cue])'))
  assert.ok(toast.includes('notificationHapticFeedback({ id, kind, actionKind })'))
})
