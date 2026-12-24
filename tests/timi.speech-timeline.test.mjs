import assert from 'node:assert/strict'
import test from 'node:test'
import { advanceTimiSpeech, readTimiSpeechCues } from '../lib/timiSpeechTimeline.ts'

test('metки слов срабатывают по позиции реального проигрывателя без повторов', () => {
  const cues = readTimiSpeechCues([{ at: .45, strength: .8 }, { at: .1, strength: .6 }, { at: -1, strength: .9 }])
  assert.deepEqual(advanceTimiSpeech(cues, 0, .02), { index: 0, strength: 0 })
  const beat = advanceTimiSpeech(cues, 0, .09)
  assert.deepEqual(beat, { index: 1, strength: .6 })
  assert.deepEqual(advanceTimiSpeech(cues, beat.index, .11), { index: 1, strength: 0 })
  assert.deepEqual(advanceTimiSpeech(cues, beat.index, .45), { index: 2, strength: .8 })
  assert.deepEqual(advanceTimiSpeech(cues, 0, 1.0), { index: 2, strength: 0 })
  assert.deepEqual(advanceTimiSpeech([], 0, .5), { index: 0, strength: 0 })
})

test('decoded PCM controls speech strength including actual silence and rejects missing samples', async () => {
  const { timiSpeechSampleStrength } = await import('../lib/timiSpeechTimeline.ts')
  assert.equal(timiSpeechSampleStrength([]), null)
  assert.equal(timiSpeechSampleStrength([{frames:[NaN, Infinity]}]), null)
  assert.equal(timiSpeechSampleStrength([{frames:[0,0,0]}]), 0)
  const quiet=timiSpeechSampleStrength([{frames:[.05,-.05,.05,-.05]}])
  const louder=timiSpeechSampleStrength([{frames:[.2,-.2,.2,-.2]}])
  assert.ok(quiet>0 && louder>quiet && louder<=1)
  assert.equal(timiSpeechSampleStrength([{frames:[1,-1,1,-1]}]),1)
})
test('native player samples decoded audio only while playing; unavailable PCM falls back to actual timestamps', async () => {
  const { readFileSync }=await import('node:fs')
  const hook=readFileSync(new URL('../lib/useTimiVoice.ts',import.meta.url),'utf8')
  assert.match(hook,/player\.addListener\('audioSampleUpdate'/)
  assert.match(hook,/!current\.started[\s\S]*?!player\.playing/)
  assert.match(hook,/timiSpeechSampleStrength\(sample\.channels\)/)
  assert.match(hook,/current\.lastSampleAt > 250/)
  assert.match(hook,/player\.setAudioSamplingEnabled\(false\)/)
  assert.doesNotMatch(hook,/onSpeechBeat\?\.\(0\.52\)/)
})