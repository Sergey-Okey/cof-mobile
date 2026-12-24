import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { recordingLevels, interpolateRecordingLevels, recordingWavePath, RECORDING_SAMPLE_COUNT, RECORDING_WIDTH } from '../components/timi/timiRecordingGeometry.ts'

test('recording meter right-aligns the real samples, clamps invalid readings, and resets silence', () => {
  const levels = recordingLevels([0.3, -1, 2, NaN, 0.7])
  assert.equal(levels.length, RECORDING_SAMPLE_COUNT)
  assert.deepEqual(levels.slice(-5), [0.3, 0, 1, 0, 0.7])
  assert.ok(levels.slice(0, -5).every(value => value === 0))
  assert.equal(recordingWavePath(recordingLevels([]), false), 'M0 18')
  assert.equal(recordingWavePath(recordingLevels([0]), true), 'M0 18')
})

test('interrupted recording transitions begin at their currently visible values', () => {
  const first = recordingLevels([0.8])
  const second = recordingLevels([0.4])
  const visible = interpolateRecordingLevels(first, second, 0.5)
  assert.ok(Math.abs(visible.at(-1) - 0.6) < 1e-10)
  const update = recordingLevels([0.9])
  assert.deepEqual(interpolateRecordingLevels(visible, update, 0), visible)
  assert.deepEqual(interpolateRecordingLevels(visible, update, 1), update)
  assert.equal(recordingWavePath(recordingLevels([1]), true), 'M0 18 H' + RECORDING_WIDTH)
  assert.match(recordingWavePath(recordingLevels([1]), false), / V33$/)
})

test('attachment controls keep the shared material, real loading state and explicit 44pt removal', () => {
  const source = readFileSync(new URL('../components/timi/TimiAttachmentStrip.tsx', import.meta.url), 'utf8')
  assert.match(source, /surface="glass"/)
  assert.match(source, /GlassSurface variant="chrome" clearMaterial/)
  assert.match(source, /accessibilityState=\{\{disabled,busy:isLoading\}\}/)
  assert.match(source, /busy,loading==='file',onPickFile/)
  assert.match(source, /photoDisabled = busy \|\| !canPickPhoto/)
  assert.match(source, /width: 44, height: 44/)
  assert.match(source, /U?\w*useTransition\(1, 0, 170\)/)
  assert.doesNotMatch(source, /BlurView|LinearGradient|GlassView/)
})

test('hold release cancels pending microphone preparation and can send a recording exactly once', async ()=>{
  const { releaseVoiceHold, claimVoiceFinish } = await import('../lib/timiVoiceHold.ts')
  const session = overrides => ({ held:true, released:false, cancelled:false, finishing:false, recording:false, ...overrides })
  const preparing=session({})
  assert.equal(releaseVoiceHold(preparing),'cancel')
  assert.equal(preparing.cancelled,true)
  preparing.recording=true
  assert.equal(releaseVoiceHold(preparing),'ignore')
  const live=session({recording:true})
  assert.equal(releaseVoiceHold(live),'send')
  assert.equal(releaseVoiceHold(live),'ignore')
  assert.equal(claimVoiceFinish(live),true)
  assert.equal(claimVoiceFinish(live),false)
  assert.equal(releaseVoiceHold(session({recording:true,held:false})),'ignore')
  assert.equal(releaseVoiceHold(session({recording:true,cancelled:true})),'ignore')
})

test('real voice transcript retains only local bounded audio, honours account and uses explicit playback',async()=>{
  const {readFileSync}=await import('node:fs')
  const hook=readFileSync(new URL('../lib/useTimiVoice.ts',import.meta.url),'utf8')
  const store=readFileSync(new URL('../lib/timiVoiceClips.ts',import.meta.url),'utf8')
  const chat=readFileSync(new URL('../lib/timi.tsx',import.meta.url),'utf8')
  assert.match(hook,/if \(accepted\) completionFeedback\(\)/)
  assert.match(hook,/session\.request\.abort\(\)/)
  assert.match(hook,/latest\.current\.owner === session\.owner/)
  assert.match(store,/TTL = 15 \* 60_000/)
  assert.match(store,/MAX_CLIPS = 8/)
  assert.match(store,/source\.copy\(dest\)/)
  assert.match(store,/clip\?\.owner === owner/)
  assert.match(store,/createAudioPlayer\(clip\.uri\)/)
  assert.match(chat,/retainTimiVoiceClip\(user\.id, id, options\.voiceClip\)/)
  assert.doesNotMatch(chat,/appendMessage\(\{[^}]*voiceClip:/)
})
test('speech RMS drives a continuous measured level rather than re-triggering a synthetic beat', () => {
  const workspace = readFileSync(new URL('../components/timi/TimiWorkspace.tsx', import.meta.url), 'utf8')
  assert.match(workspace, /const level = Number.isFinite\(strength\) \? Math.min\(1, Math.max\(0, strength\)\) : 0/)
  assert.match(workspace, /wordPulse.set\(withTiming\(level, \{ duration: level > 0 \? 90 : 170/)
  assert.doesNotMatch(workspace, /wordPulse.set\(withSequence/)
})

test('a held recording follows its initiating touch across the full composer until real release', async () => {
  const { heldVoiceTouchEnded, releaseVoiceHold } = await import('../lib/timiVoiceHold.ts')
  const owner = 0, second = 1
  const touch = identifier => ({ identifier })
  const event = (identifier, remaining, changed) => ({ identifier, touches: remaining.map(touch), changedTouches: changed.map(touch) })
  assert.equal(heldVoiceTouchEnded(owner, event(owner, [owner], [owner])), false)
  assert.equal(heldVoiceTouchEnded(owner, event(second, [owner], [second])), false)
  assert.equal(heldVoiceTouchEnded(owner, event(owner, [second], [owner])), true)
  assert.equal(heldVoiceTouchEnded(owner, event(owner, [], [owner])), true)
  assert.equal(heldVoiceTouchEnded(null, event(owner, [], [owner])), false)
  const recording = { held:true, released:false, cancelled:false, finishing:false, recording:true }
  assert.equal(releaseVoiceHold(recording), 'send')
  assert.equal(releaseVoiceHold(recording), 'ignore')
})
test('raw touch end/cancel is owned by the full composer, not the original pressable', () => {
  const panel = readFileSync(new URL('../components/timi/TimiPanel.tsx', import.meta.url), 'utf8')
  assert.match(panel, /testID="timi-composer"[^>]+\.\.\.voiceTouchEndHandlers/)
  assert.match(panel, /const voiceTouchEndHandlers = \{ onTouchEnd: endVoiceTouch, onTouchCancel: cancelVoiceTouch \}/)
  assert.match(panel, /if \(voiceHoldTriggered\.current && voiceTouchId\.current !== null\) return false/)
  assert.doesNotMatch(panel, /captureVoiceMove|releaseVoicePress|voiceOrigin/)
  assert.doesNotMatch(panel, /const holdHandlers[^\n]*onTouchMove/)
})
