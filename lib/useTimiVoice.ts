import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { AppState, Platform } from 'react-native'
import { getRecordingPermissionsAsync, RecordingPresets, requestRecordingPermissionsAsync, setAudioModeAsync, useAudioPlayer, useAudioRecorder } from 'expo-audio'
import { useFocusEffect } from 'expo-router'
import { File, Paths } from 'expo-file-system'
import type { SharedValue } from 'react-native-reanimated'

import { ApiError, apiRequest } from './api'
import { advanceTimiSpeech, readTimiSpeechCues, timiSpeechSampleStrength, type TimiVoiceGrant, type TimiSpeechCue } from './timiSpeechTimeline'
import { completionFeedback, selectionFeedback } from './uiFeedback'
import { claimVoiceFinish, releaseVoiceHold } from './timiVoiceHold'
import { clearTimiVoiceClips, connectTimiSpeechControl, stopTimiClipPlayback, type TimiVoiceClip } from './timiVoiceClips'

const maxMs = 30_000
const minMs = 350
const maxBytes = 640_000
const recorderOptions = { ...RecordingPresets.HIGH_QUALITY, numberOfChannels: 1, bitRate: 64_000, isMeteringEnabled: true }
type VoicePhase = 'idle' | 'preparing' | 'recording' | 'transcribing'
type VoiceSession = {
  held: boolean
  owner?: string
  localOnly: boolean
  released: boolean
  cancelled: boolean
  finishing: boolean
  recording: boolean
  timer?: ReturnType<typeof setTimeout>
  request: AbortController
}

type VoicePlayback = { sequence: number; owner?: string; lastSampleAt: number; lastPulseAt: number; request: AbortController; file: string | null; cues: TimiSpeechCue[]; cursor: number; loaded: boolean; started: boolean; timer?: ReturnType<typeof setTimeout>; stallTimer?: ReturnType<typeof setTimeout> }
const PLAYBACK_OPTIONS = { updateInterval: 80 }

function clearAudioMode() {
  return setAudioModeAsync({ allowsRecording: false, allowsBackgroundRecording: false }).catch(() => undefined)
}

function cleanFile(uri: string | null | undefined) {
  if (!uri?.startsWith('file://')) return
  try { const file = new File(uri); if (file.exists) file.delete() } catch { /* cache */ }
}

export function useTimiVoice({ enabled, owner, localOnly = false, onTranscript, onSpeechBeat, recordingSamples }: {
  enabled: boolean
  owner?: string
  localOnly?: boolean
  recordingSamples: SharedValue<number[]>
  onTranscript: (text: string, clip: TimiVoiceClip) => boolean
  onSpeechBeat?: (strength: number) => void
}) {
  const recorder = useAudioRecorder(recorderOptions)
  const player = useAudioPlayer(null, PLAYBACK_OPTIONS)
  const [phase, setPhase] = useState<VoicePhase>('idle')
  const [error, setError] = useState('')
  const [speaking, setSpeaking] = useState(false)
  const [playing, setPlaying] = useState(false)
  const active = useRef<VoiceSession | null>(null)
  const available = useRef(false)
  const focused = useRef(false)
  const speechId = useRef(0)
  const playback = useRef<VoicePlayback | null>(null)
  const latest = useRef({ enabled, owner, localOnly, onTranscript, onSpeechBeat })
  useLayoutEffect(() => { latest.current = { enabled, owner, localOnly, onTranscript, onSpeechBeat } }, [enabled, owner, localOnly, onTranscript, onSpeechBeat])

  // Poll the recorder's native dBFS meter only while recording. Missing meter
  // values become silence, not a fabricated waveform. Shared values avoid
  // rendering the chat and composer every 50ms.
  useEffect(() => {
    recordingSamples.set([])
    if (phase !== 'recording') return
    let history: number[] = []
    let level = 0
    const timer = setInterval(() => {
      try {
        const status = recorder.getStatus()
        if (!status.isRecording) return
        const db = status.metering
        const measured = typeof db === 'number' && Number.isFinite(db)
          ? Math.max(0, Math.min(1, (db + 55) / 55)) : 0
        level += (measured - level) * (measured > level ? 0.72 : 0.38)
        history = [...history.slice(-24), level]
        recordingSamples.set(history)
      } catch { /* Recorder may stop between samples. */ }
    }, 50)
    return () => { clearInterval(timer); recordingSamples.set([]) }
  }, [phase, recorder, recordingSamples])

  const stopSpeech = useCallback(async () => {
    const sequence = ++speechId.current
    const activePlayback = playback.current
    playback.current = null
    if (activePlayback) {
      clearTimeout(activePlayback.timer)
      clearTimeout(activePlayback.stallTimer)
      activePlayback.request.abort()
      try { if (player.isAudioSamplingSupported) player.setAudioSamplingEnabled(false) } catch { /* optional native sampling */ }
      try { player.pause(); player.replace(null) } catch { /* Player released on unmount. */ }
      cleanFile(activePlayback.file)
    }
    await Promise.resolve()
    if (speechId.current === sequence) { setPlaying(false); setSpeaking(false) }
  }, [player])

  useEffect(() => {
    const sampleListener = player.addListener('audioSampleUpdate', (sample) => {
      const current = playback.current
      if (!current?.loaded || !current.started || !focused.current || !player.playing || current.owner !== latest.current.owner) return
      const now = Date.now()
      if (now - current.lastPulseAt < 80) return
      const strength = timiSpeechSampleStrength(sample.channels)
      if (strength === null) return
      current.lastSampleAt = now
      current.lastPulseAt = now
      latest.current.onSpeechBeat?.(strength)
    })
    const listener = player.addListener('playbackStatusUpdate', (status) => {
      const current = playback.current
      if (!current?.loaded || !focused.current || current.owner !== latest.current.owner) return
      if (status.didJustFinish && current.started) { void stopSpeech(); return }
      if (!status.playing) {
        if (current.started) {
          setPlaying(false)
          if (!current.stallTimer) current.stallTimer = setTimeout(() => {
            if (playback.current !== current || player.playing) return
            void stopSpeech()
            setError('Озвучка прервана. Ответ остался в чате.')
          }, 5000)
        }
        return
      }
      if (!current.started) {
        current.started = true
        clearTimeout(current.timer)
        // A start event alone is not an audio waveform.
      }
      clearTimeout(current.stallTimer)
      current.stallTimer = undefined
      setPlaying(true)
      const next = advanceTimiSpeech(current.cues, current.cursor, status.currentTime)
      current.cursor = next.index
      if (Date.now() - current.lastSampleAt > 250) latest.current.onSpeechBeat?.(next.strength)
    })
    return () => { sampleListener.remove(); listener.remove() }
  }, [player, stopSpeech])

  const speak = useCallback((reply: TimiVoiceGrant | null) => {
    if (!focused.current || AppState.currentState !== 'active' || active.current || latest.current.localOnly) return
    if (!reply?.text || !reply.grant) {
      setError('Фирменная озвучка недоступна. Ответ остался в чате.')
      return
    }
    stopTimiClipPlayback()
    void stopSpeech()
    const sequence = ++speechId.current
    const current: VoicePlayback = { sequence, owner: latest.current.owner, lastSampleAt: 0, lastPulseAt: 0, request: new AbortController(), file: null, cues: [], cursor: 0, loaded: false, started: false }
    playback.current = current
    setError('')
    setPlaying(false)
    setSpeaking(true)
    const mine = () => focused.current && playback.current === current && AppState.currentState === 'active' && current.owner === latest.current.owner
    current.timer = setTimeout(() => current.request.abort(), 24_000)
    void (async () => {
      try {
        const payload = await apiRequest<{ audio: string; cues?: unknown }>('/api/ai/speech', {
          method: 'POST', signal: current.request.signal, body: JSON.stringify(reply),
        })
        clearTimeout(current.timer)
        if (!mine()) return
        if (typeof payload.audio !== 'string' || payload.audio.length < 16 || payload.audio.length > 2_500_000 ||
          !/^[A-Za-z0-9+/]+={0,2}$/u.test(payload.audio)) throw new Error('Invalid audio')
        const file = new File(Paths.cache, 'timi-response-' + Date.now() + '-' + sequence + '.mp3')
        current.file = file.uri
        await file.create()
        await file.write(payload.audio, { encoding: 'base64' })
        if (!mine()) { cleanFile(file.uri); return }
        await setAudioModeAsync({ allowsRecording: false, playsInSilentMode: true, allowsBackgroundRecording: false })
        if (!mine()) { cleanFile(file.uri); return }
        current.cues = readTimiSpeechCues(payload.cues)
        player.replace(file.uri)
        current.loaded = true
        // Android sampling requires RECORD_AUDIO. The recording permission was
        // already requested by the user; never prompt again for playback.
        if (player.isAudioSamplingSupported && (Platform.OS === 'ios' || Platform.OS === 'android')) {
          try {
            const permitted = Platform.OS === 'ios' || (await getRecordingPermissionsAsync()).granted
            if (permitted && mine()) player.setAudioSamplingEnabled(true)
          } catch { /* Provider timestamps remain a fallback on unsupported devices. */ }
        }
        if (!mine()) { cleanFile(file.uri); return }
        current.timer = setTimeout(() => {
          if (!mine() || current.started) return
          void stopSpeech()
          setError('Не удалось начать озвучку. Ответ остался в чате.')
        }, 8000)
        player.play()
      } catch {
        if (mine()) {
          void stopSpeech()
          setError('Фирменный голос сейчас недоступен. Ответ остался в чате.')
        } else cleanFile(current.file)
      }
    })()
  }, [player, stopSpeech])

  const finish = useCallback(async (session: VoiceSession, send: boolean) => {
    if (!claimVoiceFinish(session)) return
    clearTimeout(session.timer)
    let uri: string | null | undefined
    let transcript: string | undefined
    let durationMs = 0
    try {
      const elapsed = recorder.getStatus().durationMillis; durationMs = elapsed
      await recorder.stop()
      uri = recorder.uri
      await clearAudioMode()
      if (!send || session.cancelled || !focused.current) return
      if (!uri || elapsed < minMs) {
        setError('Запись слишком короткая. Удерживай и говори после сигнала.')
        return
      }
      const file = new File(uri)
      if (!file.exists || !file.size || file.size > maxBytes) {
        setError('Запись не сохранилась или слишком длинная. Попробуй ещё раз.')
        return
      }
      if (session.localOnly) {
        setError('Dev: запись проверена локально и удалена. Распознавание и озвучка не подключены; записи на сервер не отправлялись.')
        return
      }
      setPhase('transcribing')
      const audio = await file.base64()
      if (session.cancelled || !focused.current) return
      session.timer = setTimeout(() => session.request.abort(), 25_000)
      const result = await apiRequest<{ text: string }>('/api/ai/voice', {
        method: 'POST', signal: session.request.signal, body: JSON.stringify({ audio }),
      })
      const text = result.text?.trim()
      if (!text || !focused.current || session.cancelled || !latest.current.enabled || latest.current.owner !== session.owner) return
      transcript = text
    } catch (issue) {
      if (!session.cancelled && focused.current) {
        setError(issue instanceof ApiError ? issue.message : 'Не удалось обработать запись. Попробуй ещё раз.')
      }
    } finally {
      clearTimeout(session.timer)
      // При ошибке остановки не оставляем запись активной.
      try { if (recorder.getStatus().isRecording) await recorder.stop() } catch {}
      if (!transcript) cleanFile(uri ?? recorder.uri)
      await clearAudioMode()
      if (active.current === session) {
        active.current = null
        if (focused.current) setPhase('idle')
      }
    }
    if (transcript && uri) {
      try {
        if (!session.cancelled && focused.current && latest.current.enabled && latest.current.owner === session.owner) {
          const accepted = latest.current.onTranscript(transcript, { uri, durationMs })
          if (accepted) completionFeedback()
          else setError('Запись не отправилась. Попробуй ещё раз.')
        }
      } catch {
        if (focused.current) setError('Запись не отправилась. Попробуй ещё раз.')
      } finally { cleanFile(uri) }
    }
  }, [recorder])

  const cancel = useCallback(() => {
    const session = active.current
    if (!session) return
    clearTimeout(session.timer)
    session.cancelled = true
    session.request.abort()
    if (session.recording) void finish(session, false)
  }, [finish])

  useFocusEffect(useCallback(() => {
    focused.current = true
    if (!active.current) setPhase('idle')
    return () => {
      focused.current = false
      stopTimiClipPlayback()
      cancel()
      void stopSpeech()
    }
  }, [cancel, stopSpeech]))

  useEffect(() => {
    available.current = false
    cancel()
    queueMicrotask(() => { void stopSpeech() })
    const subscription = AppState.addEventListener('change', (state) => {
      if (state !== 'active') {
        stopTimiClipPlayback()
        cancel()
        void stopSpeech()
      }
    })
    return () => { subscription.remove(); clearTimiVoiceClips(owner); stopTimiClipPlayback() }
  }, [owner, localOnly, cancel, stopSpeech])

  useEffect(() => connectTimiSpeechControl({ stop: stopSpeech, canPlay: () => focused.current && !active.current }), [stopSpeech])

  // Read-only capability preflight while the authenticated compose surface is ready.
  // Never start the microphone from this effect.
  useEffect(() => {
    if (!enabled || localOnly || Platform.OS === 'web') return
    const controller = new AbortController()
    void apiRequest<{ available: boolean }>('/api/ai/voice', { signal: controller.signal }).then(result => {
      if (!controller.signal.aborted && latest.current.owner === owner) available.current = result.available
    }).catch(() => undefined)
    return () => controller.abort()
  }, [enabled, owner, localOnly])

  const begin = useCallback(async (held: boolean) => {
    if (active.current || !focused.current || AppState.currentState !== 'active') return
    setError('')
    if (Platform.OS !== 'ios' && Platform.OS !== 'android') {
      setError('Голосовой режим доступен в мобильном приложении.')
      return
    }
    if (!latest.current.enabled) { setError('Войди, чтобы поговорить с Тими.'); return }
    const session: VoiceSession = { held, owner: latest.current.owner, localOnly: latest.current.localOnly, released: false, cancelled: false, finishing: false, recording: false, request: new AbortController() }
    active.current = session
    const keep = () => active.current === session && focused.current && !session.cancelled && !session.released && latest.current.enabled && latest.current.owner === session.owner
    setPhase('preparing')
    let prepared = false
    let changedMode = false
    try {
      stopTimiClipPlayback()
      await stopSpeech()
      if (!keep()) return
      if (!session.localOnly && !available.current) {
        session.timer = setTimeout(() => session.request.abort(), 7000)
        const result = await apiRequest<{ available: boolean }>('/api/ai/voice', { signal: session.request.signal })
        clearTimeout(session.timer)
        if (!result.available) { if (keep()) setError('Голосовой режим ещё не подключён на сервере.'); return }
        available.current = true
      }
      if (!keep()) return
      const permissions = await getRecordingPermissionsAsync()
      if (!keep()) return
      if (!permissions.granted) {
        if (!permissions.canAskAgain) { setError('Разреши доступ к микрофону в настройках телефона.'); return }
        const permission = await requestRecordingPermissionsAsync()
        if (focused.current) setError(permission.granted ? 'Микрофон готов. Удерживай панель ещё раз.' : 'Без доступа к микрофону запись невозможна.')
        return
      }
      await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true, allowsBackgroundRecording: false })
      changedMode = true
      if (!keep()) return
      await recorder.prepareToRecordAsync()
      prepared = true
      if (!keep()) return
      recorder.record()
      session.recording = true
      selectionFeedback()
      setPhase('recording')
      session.timer = setTimeout(() => {
        if (focused.current) setError('Лимит записи 30 секунд. Попробуй сказать короче.')
        cancel()
      }, maxMs)
    } catch (issue) {
      if (keep()) {
        const unavailable = issue instanceof ApiError && [404, 503].includes(issue.status)
        setError(unavailable ? 'Голосовой режим ещё не подключён на сервере.' : 'Не удалось включить микрофон. Попробуй ещё раз.')
      }
    } finally {
      if (!session.recording && active.current === session) {
        clearTimeout(session.timer)
        if (prepared) {
          try { await recorder.stop() } catch {}
          cleanFile(recorder.uri)
        }
        if (changedMode) await clearAudioMode()
        active.current = null
        if (focused.current) setPhase('idle')
      }
    }
  }, [cancel, recorder, stopSpeech])

  const release = useCallback(() => {
    const session = active.current
    const decision = releaseVoiceHold(session)
    if (!session || decision === 'ignore') return
    if (decision === 'send') void finish(session, true)
    else session.request.abort()
  }, [finish])

  const toggle = useCallback(() => {
    const session = active.current
    if (session) {
      if (!session.held && session.recording) void finish(session, true)
      return
    }
    if (playback.current) { void stopSpeech(); return }
    void begin(false)
  }, [begin, finish, stopSpeech])

  return { phase, error, speaking, playing, recordingSamples, speak, stopSpeech, cancel, release, begin, toggle, clearError: () => setError('') }
}
