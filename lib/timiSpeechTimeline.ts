export type TimiVoiceGrant = { text: string; grant: string }
export type TimiSpeechCue = { at: number; strength: number }

export function readTimiSpeechCues(value: unknown): TimiSpeechCue[] {
  if (!Array.isArray(value) || value.length > 420) return []
  return value.filter((x): x is TimiSpeechCue => x && typeof x.at === 'number' && Number.isFinite(x.at) &&
    x.at >= 0 && x.at <= 200 && typeof x.strength === 'number' && x.strength >= 0 && x.strength <= 1)
    .sort((a, b) => a.at - b.at)
}

export function advanceTimiSpeech(cues: readonly TimiSpeechCue[], cursor: number, time: number) {
  let index = cursor
  if (!Number.isFinite(time) || time < 0) return { index, strength: 0 }
  let strength = 0
  while (index < cues.length && cues[index]!.at <= time + .035) {
    if (time - cues[index]!.at <= .175) strength = cues[index]!.strength
    index++
  }
  return { index, strength }
}

// Sample the actual decoded PCM, never infer speech from text or a running clock.
// Cap processed frames per callback to keep the JS thread responsive.
export function timiSpeechSampleStrength(channels: readonly { frames: readonly number[] }[]): number | null {
  let sum = 0
  let count = 0
  for (const channel of channels.slice(0, 2)) {
    const stride = Math.max(1, Math.ceil(channel.frames.length / 512))
    for (let i = 0; i < channel.frames.length; i += stride) {
      const sample = channel.frames[i]
      if (typeof sample !== 'number' || !Number.isFinite(sample)) continue
      const value = Math.max(-1, Math.min(1, sample))
      sum += value * value
      count++
    }
  }
  if (!count) return null
  const rms = Math.sqrt(sum / count)
  // Noise floor + smooth gain for ordinary conversational speech levels.
  return Math.sqrt(Math.min(1, Math.max(0, (rms - .008) / .31)))
}