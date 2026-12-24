import assert from 'node:assert/strict'
import test from 'node:test'
import { readFileSync } from 'node:fs'
import { freshOrbEvent, orbTensionCue, ORB_HAPTIC_SPACING_MS } from '../lib/orbFeedbackPolicy.ts'

const now = 10000
const cue = (kind, strength, history = {}, lastOrbFeedback = -Infinity, occurredAt = now) =>
  orbTensionCue(kind, strength, occurredAt, now, history, lastOrbFeedback)

test('real measured strain, release and settling map to distinct bounded haptic strengths', () => {
  assert.equal(cue('strain', .29), null)
  assert.equal(cue('strain', .30), 'soft')
  assert.equal(cue('strain', .78), 'light')
  assert.equal(cue('release', .21), null)
  assert.equal(cue('release', .22), 'light')
  assert.equal(cue('release', .65), 'medium')
  assert.equal(cue('release', 10), 'medium')
  assert.equal(cue('settled', .34), null)
  assert.equal(cue('settled', 1), 'soft')
  for (const invalid of [-1, Number.NaN, Number.POSITIVE_INFINITY]) assert.equal(cue('strain', invalid), null)
})

test('threshold events cannot vibrate in a burst, even when collision and tension overlap', () => {
  assert.equal(cue('strain', 1, { strain: now - 319 }), null)
  assert.equal(cue('strain', 1, { strain: now - 320 }), 'light')
  assert.equal(cue('release', 1, { release: now - 179 }), null)
  assert.equal(cue('release', 1, { release: now - 180 }), 'medium')
  assert.equal(cue('settled', .5, { settled: now - 359 }), null)
  assert.equal(cue('settled', .5, { settled: now - 360 }), 'soft')
  assert.equal(cue('release', 1, {}, now - ORB_HAPTIC_SPACING_MS + 1), null)
  assert.equal(cue('release', 1, {}, now - ORB_HAPTIC_SPACING_MS), 'medium')
})

test('lost frames and stale/future timestamps do not replay deferred haptics', () => {
  assert.equal(freshOrbEvent(now - 150, now), true)
  assert.equal(freshOrbEvent(now - 151, now), false)
  assert.equal(freshOrbEvent(now + 1, now), false)
  assert.equal(freshOrbEvent(Number.NaN, now), false)
  assert.equal(cue('release', 1, {}, -Infinity, now - 151), null)
})

test('orb dispatch rechecks settings, staleness and shared spacing without fake sound', () => {
  const source = readFileSync(new URL('../lib/uiFeedback.ts', import.meta.url), 'utf8')
  const orb = source.slice(source.indexOf('let lastOrbFeedback'))
  assert.match(orb, /getSettings\(\).then\(\(\{ hapticsEnabled \}\)/)
  assert.match(orb, /!hapticsEnabled \|\| !freshOrbEvent\(occurredAt, now, maxAge\) \|\| now - lastOrbDispatch < ORB_HAPTIC_SPACING_MS/)
  assert.match(orb, /orbTensionCue\(kind, strength, occurredAt, now, lastTensionByKind, lastOrbFeedback\)/)
  assert.match(orb, /kind === 'release' \? Haptics.AndroidHaptics.Gesture_End/)
  assert.match(orb, /dispatchOrbHaptic\('impact'/)
  assert.doesNotMatch(orb, /createAudioPlayer|task-complete|\.play\(|new Audio|setInterval|setTimeout/)
})
