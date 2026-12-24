import { createAudioPlayer, setAudioModeAsync, type AudioPlayer } from 'expo-audio'
import { Directory, File, Paths } from 'expo-file-system'
import { AppState, Platform } from 'react-native'

export type TimiVoiceClip = { uri: string; durationMs: number }
type StoredClip = TimiVoiceClip & { owner: string; expiresAt: number }
const TTL = 15 * 60_000
const MAX_CLIPS = 8
const MAX_BYTES = 640_000
const clips = new Map<string, StoredClip>()
const listeners = new Set<() => void>()
let player: AudioPlayer | undefined
let currentId: string | null = null
let playbackTimer: ReturnType<typeof setTimeout> | undefined
let playbackGeneration = 0
let speechControl: { stop: () => Promise<void>; canPlay: () => boolean } | undefined
let initialized = false
const notify = () => { for (const listener of listeners) listener() }
const directory = () => new Directory(Paths.cache, 'cof-timi-local-voice')

function ensureDirectory() {
  const dir = directory()
  if (!initialized) {
    dir.create({ idempotent: true, intermediates: true })
    // No recording metadata or URI survives a process restart. Only clear our own generated files.
    for (const item of dir.list()) {
      if (item instanceof File && /^voice-[0-9]+-[a-z0-9]+\.m4a$/.test(item.name)) {
        try { item.delete() } catch { /* cache */ }
      }
    }
    initialized = true
  }
  return dir
}

export function stopTimiClipPlayback() {
  playbackGeneration++
  clearTimeout(playbackTimer)
  const prior = player
  player = undefined
  currentId = null
  if (prior) {
    try { prior.pause(); prior.release() } catch { /* already stopped */ }
  }
  notify()
}

function discard(id: string) {
  const clip = clips.get(id)
  if (!clip) return
  if (currentId === id) stopTimiClipPlayback()
  clips.delete(id)
  try { const file = new File(clip.uri); if (file.exists) file.delete() } catch { /* cache */ }
  notify()
}

export function clearTimiVoiceClips(owner: string | undefined) {
  if (!owner) return
  for (const [id, clip] of clips) if (clip.owner === owner) discard(id)
}

export function retainTimiVoiceClip(owner: string, id: string, clip: TimiVoiceClip) {
  if (Platform.OS === 'web' || !owner || !clip.uri.startsWith('file://') || !clip.durationMs || clip.durationMs > 31_000) return
  try {
    const source = new File(clip.uri)
    if (!source.exists || !source.size || source.size > MAX_BYTES) return
    const dest = new File(ensureDirectory(), 'voice-' + Date.now() + '-' + Math.random().toString(36).slice(2) + '.m4a')
    source.copy(dest)
    while (clips.size >= MAX_CLIPS) {
      const oldest = clips.keys().next().value
      if (oldest) discard(oldest); else break
    }
    const stored = { owner, uri: dest.uri, durationMs: clip.durationMs, expiresAt: Date.now() + TTL }
    clips.set(id, stored)
    setTimeout(() => { if (clips.get(id) === stored) discard(id) }, TTL)
    notify()
  } catch { /* Transcript still works if local playback cannot be retained. */ }
}

export function subscribeTimiVoiceClips(listener: () => void) {
  listeners.add(listener)
  return () => { listeners.delete(listener) }
}

export function getTimiVoiceClip(owner: string | undefined, id: string) {
  const clip = clips.get(id)
  return owner && clip?.owner === owner && clip.expiresAt > Date.now() ? clip : null
}

export function playingTimiVoiceClip() { return currentId }

export function connectTimiSpeechControl(control: NonNullable<typeof speechControl>) {
  speechControl = control
  return () => { if (speechControl === control) speechControl = undefined }
}

export async function playTimiVoiceClip(owner: string | undefined, id: string) {
  if (currentId === id) { stopTimiClipPlayback(); return true }
  stopTimiClipPlayback()
  if (AppState.currentState !== 'active' || !speechControl?.canPlay()) return false
  const sequence = playbackGeneration
  try {
    await speechControl.stop()
    if (sequence !== playbackGeneration || !speechControl?.canPlay()) return false
    const clip = getTimiVoiceClip(owner, id)
    if (!clip || !new File(clip.uri).exists) return false
    await setAudioModeAsync({ allowsRecording: false, playsInSilentMode: true, allowsBackgroundRecording: false })
    if (sequence !== playbackGeneration || AppState.currentState !== 'active' || !speechControl?.canPlay()) return false
    const next = createAudioPlayer(clip.uri)
    player = next
    currentId = id
    next.addListener('playbackStatusUpdate', status => {
      if (player !== next) return
      if (status.playing) clearTimeout(playbackTimer)
      if (status.didJustFinish) stopTimiClipPlayback()
    })
    playbackTimer = setTimeout(() => { if (player === next && !next.playing) stopTimiClipPlayback() }, 5000)
    next.play()
    notify()
    return true
  } catch {
    if (sequence === playbackGeneration) stopTimiClipPlayback()
    return false
  }
}