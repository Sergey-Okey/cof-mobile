// Meter history is normalized loudness (not audio PCM); never synthesize
// missing samples or draw amplitude where the recorder supplied silence.
export const RECORDING_WIDTH = 224
export const RECORDING_HEIGHT = 36
export const RECORDING_SAMPLE_COUNT = 25
const MID = RECORDING_HEIGHT / 2

export function recordingLevels(samples: readonly number[]): number[] {
  'worklet'
  const levels: number[] = []
  const start = samples.length - RECORDING_SAMPLE_COUNT
  for (let index = 0; index < RECORDING_SAMPLE_COUNT; index++) {
    const level = samples[start + index]
    levels.push(Number.isFinite(level) ? Math.min(1, Math.max(0, level)) : 0)
  }
  return levels
}

export function interpolateRecordingLevels(from: readonly number[], to: readonly number[], progress: number): number[] {
  'worklet'
  const t = Math.max(0, Math.min(1, progress))
  return to.map((value, index) => {
    const initial = from[index] ?? 0
    return initial + (value - initial) * t
  })
}

export function recordingWavePath(levels: readonly number[], quiet: boolean): string {
  'worklet'
  if (quiet) {
    const level = levels[levels.length - 1] ?? 0
    return level > 0 ? 'M0 ' + MID + ' H' + RECORDING_WIDTH * level : 'M0 ' + MID
  }
  const step = RECORDING_WIDTH / RECORDING_SAMPLE_COUNT
  let path = 'M0 ' + MID
  for (let index = 0; index < RECORDING_SAMPLE_COUNT; index++) {
    const level = levels[index] ?? 0
    if (level <= 0.01) continue
    const x = step * (index + 0.5)
    const extent = level * (MID - 3)
    path += ' M' + x + ' ' + (MID - extent) + ' V' + (MID + extent)
  }
  return path
}
