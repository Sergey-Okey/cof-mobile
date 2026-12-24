type VoiceHold = { held: boolean; released: boolean; cancelled: boolean; finishing: boolean; recording: boolean }

// Release before recording is a cancellation, never a delayed microphone start.
// Multiple native touch end/press out events claim at most one send.
export function releaseVoiceHold(session: VoiceHold | null): 'ignore' | 'send' | 'cancel' {
  if (!session?.held || session.released || session.cancelled || session.finishing) return 'ignore'
  session.released = true
  if (session.recording) return 'send'
  session.cancelled = true
  return 'cancel'
}

export function claimVoiceFinish(session: VoiceHold): boolean {
  if (session.finishing) return false
  session.finishing = true
  return true
}
// The raw touch sequence outlives the original button’s press/retention region.
// Ignore other fingers and accept the initiating finger’s actual end/cancel only.
type TouchIdentity = { identifier: number }
export function heldVoiceTouchEnded(owner: number | null, event: {
  identifier: number
  touches?: readonly TouchIdentity[]
  changedTouches?: readonly TouchIdentity[]
}): boolean {
  if (owner === null) return false
  if (event.touches?.some(touch => touch.identifier === owner)) return false
  if (event.changedTouches?.length) return event.changedTouches.some(touch => touch.identifier === owner)
  return event.identifier === owner
}
