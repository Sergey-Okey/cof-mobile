import { createAudioPlayer, type AudioPlayer } from 'expo-audio'
import * as Haptics from 'expo-haptics'
import { AppState, Platform } from 'react-native'

import { getSettings } from './settings'
import { notificationHapticCue, notificationHapticFresh, type NotificationHapticCue } from './notificationHaptics'
import type { NotificationEntry } from './notifications'
import { freshOrbEvent, ORB_HAPTIC_SPACING_MS, ORB_TENSION_MAX_AGE_MS, orbTensionCue, type OrbHapticStrength, type OrbTensionHistory, type OrbTensionKind } from './orbFeedbackPolicy'

let player: AudioPlayer | undefined
let lastSelection = 0

export function selectionFeedback() {
  const now = Date.now()
  if (now - lastSelection < 45) return
  lastSelection = now
  void getSettings().then(({ hapticsEnabled }) => {
    if (hapticsEnabled) return Haptics.selectionAsync()
  }).catch(() => undefined)
}

export function completionFeedback() {
  void getSettings().then(({ hapticsEnabled, soundEnabled }) => {
    if (hapticsEnabled) void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => undefined)
    if (!soundEnabled) return
    // Same 620/820 Hz success cue and envelope as carbon-core composables/useFeedback.ts.
    player ??= createAudioPlayer(require('../assets/audio/task-complete.wav'))
    const cue = player
    return cue.seekTo(0).then(() => cue.play())
  }).catch(() => undefined)
}

let lastOrbFeedback = -Infinity
let lastOrbDispatch = -Infinity
const lastTensionByKind: OrbTensionHistory = {}

function dispatchOrbHaptic(kind: OrbTensionKind | 'impact', strength: OrbHapticStrength, occurredAt: number, maxAge: number) {
  void getSettings().then(({ hapticsEnabled }) => {
    const now = Date.now()
    if (!hapticsEnabled || !freshOrbEvent(occurredAt, now, maxAge) || now - lastOrbDispatch < ORB_HAPTIC_SPACING_MS) return
    lastOrbDispatch = now
    if (Platform.OS === 'android') {
      const effect = kind === 'release' ? Haptics.AndroidHaptics.Gesture_End
        : strength === 'soft' ? Haptics.AndroidHaptics.Segment_Frequent_Tick : Haptics.AndroidHaptics.Segment_Tick
      return Haptics.performAndroidHapticsAsync(effect)
    }
    const style = strength === 'medium' ? Haptics.ImpactFeedbackStyle.Medium
      : strength === 'light' ? Haptics.ImpactFeedbackStyle.Light : Haptics.ImpactFeedbackStyle.Soft
    return Haptics.impactAsync(style)
  }).catch(() => undefined)
}

/** The physics engine supplies measured collision speed. A single shared time
 * gate prevents competing impact and elastic events from stacking vibrations. */
export function orbImpactFeedback(speed: number, occurredAt = Date.now()) {
  const now = Date.now()
  if (!Number.isFinite(speed) || speed <= 0 || !freshOrbEvent(occurredAt, now, 120) || now - lastOrbFeedback < ORB_HAPTIC_SPACING_MS) return
  lastOrbFeedback = now
  dispatchOrbHaptic('impact', speed >= 220 ? 'light' : 'soft', occurredAt, 120)
}

/** The caller emits actual threshold crossings, real finger release and a
 * physically settled rebound. This helper never schedules fake audio/haptics. */
export function orbTensionFeedback(kind: OrbTensionKind, strength: number, occurredAt = Date.now()) {
  const now = Date.now()
  const cue = orbTensionCue(kind, strength, occurredAt, now, lastTensionByKind, lastOrbFeedback)
  if (!cue) return
  lastTensionByKind[kind] = now
  lastOrbFeedback = now
  dispatchOrbHaptic(kind, cue, occurredAt, ORB_TENSION_MAX_AGE_MS)
}


const shownNotificationIds = new Set<string>()
const notificationAndroid: Record<NotificationHapticCue, Haptics.AndroidHaptics> = {
  plan: Haptics.AndroidHaptics.Clock_Tick,
  timi: Haptics.AndroidHaptics.Segment_Frequent_Tick,
  reminder: Haptics.AndroidHaptics.Long_Press,
  'friend-request': Haptics.AndroidHaptics.Gesture_Start,
  'friend-accepted': Haptics.AndroidHaptics.Confirm,
  'board-invite': Haptics.AndroidHaptics.Context_Click,
  'board-member': Haptics.AndroidHaptics.Segment_Tick,
  generic: Haptics.AndroidHaptics.Virtual_Key,
}

/** One real hardware cue per displayed toast, never on a history read or rerender. */
export function notificationHapticFeedback(item: Pick<NotificationEntry, 'id' | 'kind' | 'actionKind'>, at = Date.now()) {
  if (Platform.OS === 'web' || AppState.currentState !== 'active' || !item.id || shownNotificationIds.has(item.id)) return
  shownNotificationIds.add(item.id)
  if (shownNotificationIds.size > 256) shownNotificationIds.delete(shownNotificationIds.values().next().value!)
  const cue = notificationHapticCue(item)
  void getSettings().then(({ hapticsEnabled }) => {
    if (!hapticsEnabled || AppState.currentState !== 'active' || !notificationHapticFresh(at, Date.now())) return
    if (Platform.OS === 'android') return Haptics.performAndroidHapticsAsync(notificationAndroid[cue])
    switch (cue) {
      case 'plan': return Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light)
      case 'timi': return Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Soft)
      case 'reminder': return Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium)
      case 'friend-request': return Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning)
      case 'friend-accepted': return Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success)
      case 'board-invite': return Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Rigid)
      case 'board-member': return Haptics.selectionAsync()
      default: return Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light)
    }
  }).catch(() => undefined)
}
