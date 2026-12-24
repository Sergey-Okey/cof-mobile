export type OrbTensionKind = 'strain' | 'release' | 'settled'
export type OrbHapticStrength = 'soft' | 'light' | 'medium'
export type OrbTensionHistory = Partial<Record<OrbTensionKind, number>>

// Physics events come from the UI thread; never play a delayed series of
// vibrations if JS was stalled, or buzz at every animation frame.
export const ORB_HAPTIC_SPACING_MS = 115
export const ORB_TENSION_MAX_AGE_MS = 150
const kindCooldown: Record<OrbTensionKind, number> = { strain: 320, release: 180, settled: 360 }
const threshold: Record<OrbTensionKind, number> = { strain: .30, release: .22, settled: .35 }

export function freshOrbEvent(occurredAt: number, now: number, maxAge = ORB_TENSION_MAX_AGE_MS): boolean {
  return Number.isFinite(occurredAt) && Number.isFinite(now) && now - occurredAt >= 0 && now - occurredAt <= maxAge
}

/** A bounded intensity is derived solely from measured tension. Settling is
 * always soft; release has a more tactile elastic snap than a strain tick. */
export function orbTensionCue(kind: OrbTensionKind, strength: number, occurredAt: number, now: number,
  history: OrbTensionHistory = {}, lastOrbFeedback = -Infinity): OrbHapticStrength | null {
  if (!Number.isFinite(strength) || !freshOrbEvent(occurredAt, now) ||
    now - lastOrbFeedback < ORB_HAPTIC_SPACING_MS || now - (history[kind] ?? -Infinity) < kindCooldown[kind]) return null
  const normalized = Math.min(1, Math.max(0, strength))
  if (normalized < threshold[kind]) return null
  if (kind === 'settled') return 'soft'
  if (kind === 'release') return normalized >= .65 ? 'medium' : 'light'
  return normalized >= .78 ? 'light' : 'soft'
}
