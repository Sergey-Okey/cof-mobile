import { type ComponentRef, type RefObject, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { ActivityIndicator, type GestureResponderEvent, type PointerEvent, type ViewStyle, Keyboard, PanResponder, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native'
import Animated, { Easing, LinearTransition, ReduceMotion, type SharedValue, useAnimatedStyle, useDerivedValue, useReducedMotion, cancelAnimation, withSpring } from 'react-native-reanimated'
import AsyncStorage from '@react-native-async-storage/async-storage'
import * as DocumentPicker from 'expo-document-picker'
import * as ImagePicker from 'expo-image-picker'
import * as Clipboard from 'expo-clipboard'
import { File } from 'expo-file-system'
import { router } from 'expo-router'
import { Alert } from '@/lib/alert'
import { colorMix } from './timiTheme'
import Lock from 'lucide-react-native/icons/lock'
import CircleAlert from 'lucide-react-native/icons/circle-alert'
import Check from 'lucide-react-native/icons/check'
import Eraser from 'lucide-react-native/icons/eraser'
import Plus from 'lucide-react-native/icons/plus'
import X from 'lucide-react-native/icons/x'
import ArrowUp from 'lucide-react-native/icons/arrow-up'
import RotateCcw from 'lucide-react-native/icons/rotate-ccw'
import Mic from 'lucide-react-native/icons/mic'
import Volume2 from 'lucide-react-native/icons/volume-2'

import { LiquidButton } from '@/components/ui/LiquidButton'
import { useTransition } from '@/components/ui/WorkspaceMotion'
import { useTabBarVisibility } from '@/components/navigation/TabBarVisibility'
import { GlassSurface, OpticalSurfaceBoundary } from '@/components/ui/GlassSurface'
import { InsetAccentGlow } from '@/components/ui/InsetAccentGlow'
import { radius, space, type } from '@/constants/theme'
import { matchTimiTool, isTimiLiveWidgetKind } from '@/lib/timiLiveWidgets'
import { timiPanelWidgetTitle } from '@/lib/timiPanelWidgetTitle'
import { selectionFeedback } from '@/lib/uiFeedback'
import { useSettings } from '@/lib/settings'
import { NATIVE_SUBSCRIPTIONS_VISIBLE } from '@/lib/subscription'
import { useTheme } from '@/lib/theme'
import { useTimi } from '@/lib/timi'
import { MAX_TIMI_TEXT_FILE_BYTES, MAX_TIMI_TEXT_FILE_CHARS, requireTimiTextFileSize } from '@/lib/timiAttachmentLimits'
import { prepareTimiPhoto } from '@/lib/timiPhoto'
import { getTimiMediaCapability, releaseTimiPickedMedia, releaseTimiPickedUri, timiRemoteAttachment, TIMI_LEGACY_TEXT_TYPES, type TimiAttachment, type TimiMediaCapability } from '@/lib/timiMediaUpload'
import { useSession } from '@/lib/session'
import type { TimiVoiceGrant } from '@/lib/timiSpeechTimeline'
import { useTimiVoice } from '@/lib/useTimiVoice'
import { heldVoiceTouchEnded } from '@/lib/timiVoiceHold'
import { TimiChoices } from './TimiChoices'
import { TimiLiveWidgets } from './TimiLiveWidgets'
import { TimiWidget } from './TimiWidget'
import { TimiRevealBlock } from './TimiRevealBlock'
import { timiCornerClearance } from './timiDockGeometry'
import { timiNavigationSwipe, timiNavigationSwipeProgress } from './timiNavigationSwipe'
import { TimiAttachmentStrip } from './TimiAttachmentStrip'
import { TimiTaskPicker } from './TimiTaskPicker'
import { timiAttachmentTileSize } from '@/lib/timiWidgetLayout'
import { TimiQuotaFog } from './TimiQuotaFog'
import { TimiRecordingWave } from './TimiRecordingWave'
import { timiVoiceOrbMode, type TimiVoiceOrbMode } from './timiOrbGeometry'
import { mergeTimiClipboard, voiceStageCopy, type VoicePhasePresentation } from './timiComposerInteraction'

const INPUT_HEIGHT = 76
const COMPACT_INPUT_HEIGHT = 56
const COMPOSER_INSET = space[3]
const INPUT_VERTICAL_PADDING = space[4]
const MAX_INPUT_HEIGHT = 164
const COMPOSER_RADIUS = radius.dock
const HIDDEN_DOCK_BODY_SHIFT = 12
const SEND_SIZE = 48
const INPUT_LINE_HEIGHT = 22
const CORNER_BUTTON_SIZE = 44
const MAX_CORNER_SHIFT = 4
const COMPOSER_TOP_PADDING = 16
const NAV_HANDLE_WIDTH = 92
const MESSAGE_LIMIT = 2000

type TimiPanelProps = {
  replyRevealToken?:string
  composerObstacleRef?: RefObject<ComponentRef<typeof View> | null>
  panelRoom: number; onFirstSend?: () => void; dockProgress: SharedValue<number>; safeBottom: number; screenCorner: number
  field: RefObject<ComponentRef<typeof TextInput> | null>; focused: boolean; onFocusChange: (value: boolean) => void; dismissKeyboard: () => void
  editing: { id: string; text: string } | null
  onReplyInFeedChange: (value: boolean) => void; tray: boolean; setTray: (value: boolean) => void
  onVoiceModeChange: (mode: TimiVoiceOrbMode) => void
  recordingSamples: SharedValue<number[]>
  onSpeechBeat: (strength: number) => void
  onEditChange: (text: string) => void
  onCancelEdit: () => void
  onSaveEdit: (id: string, text: string) => void
}

export function TimiPanel({ replyRevealToken, composerObstacleRef, panelRoom, onFirstSend, dockProgress, safeBottom, screenCorner, field, focused, onFocusChange, dismissKeyboard, editing, onReplyInFeedChange, tray, setTray, onVoiceModeChange, recordingSamples, onSpeechBeat, onEditChange, onCancelEdit, onSaveEdit }: TimiPanelProps) {
  const { messages, status, pendingOptions, send, askOption, cancel, retryLast, applyWidgetAction, clear, analyzePhoto, analyzeAttachment, progress: transferProgress, quota, quotaExhausted, selectedCard, clearSelectedCard, askAboutTask } = useTimi()
  const { palette, accent, resolved } = useTheme()
  const { user, devMode } = useSession()
  const { settings } = useSettings()
  const reducedMotion = useReducedMotion()
  const { hidden, setHidden, progress: visibilityProgress } = useTabBarVisibility()
  const swipeStartProgress = useRef<number | null>(null)
  const swipeMotion = settings.animationsEnabled && !reducedMotion
  const swipeBlocked = useRef(false)
  const voiceHoldTriggered = useRef(false)
  const voiceTouchId = useRef<number | null>(null)
  const keyboardWasFocused = useRef(false)
  const beginPanelTouch = useCallback(() => {
    // Another finger arriving during recording must not reset its owner or unlock navigation.
    if (voiceHoldTriggered.current && voiceTouchId.current !== null) return false
    voiceTouchId.current = null
    keyboardWasFocused.current = focused || field.current?.isFocused() === true
    swipeBlocked.current = false
    voiceHoldTriggered.current = false
    return false
  }, [focused, field])
  const canSwipePanel = useCallback((_: GestureResponderEvent, gesture: import('react-native').PanResponderGestureState) =>
    !swipeBlocked.current && !voiceHoldTriggered.current && gesture.numberActiveTouches === 1 &&
    timiNavigationSwipe(gesture.dx, gesture.dy, 14) !== null, [])
  const settlePanelSwipe = useCallback(() => {
    if (swipeStartProgress.current === null) return
    swipeStartProgress.current = null
    visibilityProgress.set(swipeMotion ? withSpring(hidden ? 1 : 0, { damping: 24, stiffness: 340, overshootClamping: true, reduceMotion: ReduceMotion.System }) : hidden ? 1 : 0)
  }, [visibilityProgress, swipeMotion, hidden])
  const startPanelSwipe = useCallback(() => {
    if (!swipeMotion || focused || keyboardWasFocused.current) return
    cancelAnimation(visibilityProgress)
    swipeStartProgress.current = visibilityProgress.get()
  }, [swipeMotion, focused, visibilityProgress])
  const trackPanelSwipe = useCallback((_: GestureResponderEvent, { dy }: import('react-native').PanResponderGestureState) => {
    if (swipeStartProgress.current !== null) visibilityProgress.set(timiNavigationSwipeProgress(swipeStartProgress.current, dy))
  }, [visibilityProgress])
  const finishPanelSwipe = useCallback((_: GestureResponderEvent, { dx, dy }: import('react-native').PanResponderGestureState) => {
    const next = timiNavigationSwipe(dx, dy)
    if (focused || keyboardWasFocused.current) { if (next === true) dismissKeyboard(); settlePanelSwipe(); swipeBlocked.current = false; keyboardWasFocused.current = false; return }
    if (next !== null && next !== hidden) { swipeStartProgress.current = null; selectionFeedback(); setHidden(next) }
    else settlePanelSwipe()
    swipeBlocked.current = false
  }, [focused, dismissKeyboard, hidden, setHidden, settlePanelSwipe])
  // Preview follows the finger without committing the tab visibility until release.
  // eslint-disable-next-line react-hooks/refs
  const navigationSwipe = useMemo(() => PanResponder.create({
    onStartShouldSetPanResponderCapture: beginPanelTouch,
    onMoveShouldSetPanResponderCapture: canSwipePanel,
    onPanResponderGrant: startPanelSwipe,
    onPanResponderMove: trackPanelSwipe,
    onPanResponderRelease: finishPanelSwipe,
    onPanResponderTerminate: settlePanelSwipe,
    onPanResponderTerminationRequest: () => true,
  }), [beginPanelTouch, canSwipePanel, startPanelSwipe, trackPanelSwipe, finishPanelSwipe, settlePanelSwipe])
  // React Native Web doesn't consistently route mouse/pointer drags through
  // PanResponder. The same grip therefore tracks a captured web pointer;
  // native keeps the full-panel gesture and nested content stays scrollable.
  const webGrip = useRef<{ id: number; x: number; y: number; from: number; keyboard: boolean; dragged: boolean } | null>(null)
  const lastWebGripDrag = useRef(0)
  const webGripDown = ({ currentTarget, nativeEvent }: PointerEvent) => {
    if (Platform.OS !== 'web' || nativeEvent.button > 0) return
    const keyboard = focused || field.current?.isFocused() === true
    const node = currentTarget as unknown as HTMLElement
    node.setPointerCapture?.(nativeEvent.pointerId)
    webGrip.current = { id: nativeEvent.pointerId, x: nativeEvent.clientX, y: nativeEvent.clientY, from: visibilityProgress.get(), keyboard, dragged: false }
  }
  const webGripMove = ({ nativeEvent }: PointerEvent) => {
    const grip = webGrip.current
    if (!grip || grip.id !== nativeEvent.pointerId) return
    const dx = nativeEvent.clientX - grip.x, dy = nativeEvent.clientY - grip.y
    if (!grip.dragged && timiNavigationSwipe(dx, dy, 14) === null) return
    if (!grip.dragged) { grip.dragged = true; if (!grip.keyboard && swipeMotion) cancelAnimation(visibilityProgress) }
    if (!grip.keyboard && swipeMotion) visibilityProgress.set(timiNavigationSwipeProgress(grip.from, dy))
  }
  const webGripEnd = ({ nativeEvent }: PointerEvent, cancelled = false) => {
    const grip = webGrip.current
    if (!grip || grip.id !== nativeEvent.pointerId) return
    webGrip.current = null
    if (!grip.dragged) return
    lastWebGripDrag.current = Date.now()
    const next = cancelled ? null : timiNavigationSwipe(nativeEvent.clientX - grip.x, nativeEvent.clientY - grip.y)
    if (grip.keyboard) { if (next === true) dismissKeyboard(); keyboardWasFocused.current = false; return }
    if (next !== null && next !== hidden) { selectionFeedback(); setHidden(next) }
    else visibilityProgress.set(swipeMotion ? withSpring(hidden ? 1 : 0, { damping: 24, stiffness: 340, overshootClamping: true, reduceMotion: ReduceMotion.System }) : hidden ? 1 : 0)
  }
  const [newDraft, setDraft] = useState('')
  const draftRef=useRef(newDraft)
  useLayoutEffect(()=>{draftRef.current=newDraft},[newDraft])
  const [taskPickerOpen,setTaskPickerOpen]=useState(false)
  const draft = editing?.text ?? newDraft
  const editId = editing?.id
  useEffect(() => {
    if (editId || selectedCard) field.current?.focus()
  }, [editId,selectedCard,field])
  const [loadingKind, setLoadingKind] = useState<'file' | 'photo' | 'camera' | 'clipboard' | null>(null)
  const loadingFile = loadingKind !== null
  const pickerGeneration = useRef(0)
  useEffect(() => () => { pickerGeneration.current += 1 }, [])
  const [attachment, setAttachment] = useState<TimiAttachment | null>(null)
  const attachmentRef = useRef<TimiAttachment | null>(null)
  const [mediaCapability, setMediaCapability] = useState<TimiMediaCapability | null>(null)
  const replaceAttachment = (next: TimiAttachment | null) => {
    const previous = attachmentRef.current
    if (previous?.kind === 'remote' && previous !== next) releaseTimiPickedMedia(previous)
    attachmentRef.current = next
    setAttachment(next)
  }
  const [fileError, setFileError] = useState('')
  const [closedWidget, setClosedWidget] = useState<string | null>(null)
  const [replyContentHeight, setReplyContentHeight] = useState(112)
  const [topChromeHeight, setTopChromeHeight] = useState(60)
  const [bottomChromeHeight, setBottomChromeHeight] = useState(76)
  const [bottomInsetHeight, setBottomInsetHeight] = useState(8)
  const [photo, setPhoto] = useState<{ uri: string; base64: string; source:'photo'|'camera' } | null>(null)
  const typing = status === 'typing'
  const retry = !editing && status === 'error' && !draft.trim() && !attachment && !photo
  const speakVoice = useRef<(reply: TimiVoiceGrant | null) => void>(() => {})
  const voice = useTimiVoice({ enabled: devMode || (!!user && !!quota && quota.remaining === null), owner: user?.id, localOnly: devMode, recordingSamples, onSpeechBeat, onTranscript: (text, clip) => {
    if (typing || editing || !!draft.trim()) return false
    setTray(false)

    setFileError('')
    return send(text, { voice: true, voiceClip: clip, onVoiceReply: (reply) => speakVoice.current(reply) })
  } })
  useEffect(() => { speakVoice.current = voice.speak }, [voice.speak])
  const voicePending = voice.phase !== 'idle'
  const voiceMode = timiVoiceOrbMode({ phase: voice.phase, speaking: voice.speaking, playing: voice.playing,
    waiting: typing && messages.at(-1)?.voice === true })
  useEffect(() => { onVoiceModeChange(voiceMode) }, [onVoiceModeChange, voiceMode])
  const nativeVoiceSurface = (Platform.OS === 'ios' || Platform.OS === 'android') && !typing && !editing && !retry && !draft && !loadingFile && !photo && !attachment
  const voiceButton = nativeVoiceSurface && (devMode || (!!quota && quota.remaining === null))
  const [voiceGesture, setVoiceGesture] = useState<'hold' | 'tap'>('tap')
  const fullVoiceStage = voicePending && voiceGesture === 'hold'
  const voiceHoldHint = useVoiceHoldHint(voiceButton && !focused && !tray && !voicePending && !voice.speaking && !quotaExhausted, devMode)
  const plusRotation = useTransition(tray ? 45 : 0, tray ? 45 : 0, 170)
  const plusMotion = useAnimatedStyle(() => ({ transform: [{ rotate: plusRotation.get() + 'deg' }] }))
  const captureVoiceStart = ({ nativeEvent }: GestureResponderEvent) => {
    // Pressability can re-activate a small target after the finger moves back inside.
    // Once held, never replace the recording's touch identifier.
    if (voiceHoldTriggered.current && voiceTouchId.current !== null) return
    voiceHoldTriggered.current = false
    voiceTouchId.current = nativeEvent.identifier
  }
  const endVoiceTouch = ({ nativeEvent }: GestureResponderEvent) => {
    if (!heldVoiceTouchEnded(voiceTouchId.current, nativeEvent)) return
    voiceTouchId.current = null
    if (voiceHoldTriggered.current) voice.release()
  }
  const cancelVoiceTouch = ({ nativeEvent }: GestureResponderEvent) => {
    if (!heldVoiceTouchEnded(voiceTouchId.current, nativeEvent)) return
    voiceTouchId.current = null
    if (voiceHoldTriggered.current) voice.cancel()
  }
  // The initiating finger belongs to the entire composer until its real end/cancel.
  // onPressOut is visual feedback: leaving a button must never send or cancel audio.
  const voiceTouchEndHandlers = { onTouchEnd: endVoiceTouch, onTouchCancel: cancelVoiceTouch }
  const beginVoice = () => {
    if (voiceTouchId.current === null || voicePending || voiceHoldTriggered.current) return
    voiceHoldTriggered.current = true
    swipeBlocked.current = true
    if (!voiceButton) {
      field.current?.blur(); Keyboard.dismiss()
      Alert.alert('Голосовой режим недоступен', quota ? 'У этого аккаунта сейчас нет доступа к голосу.' : 'Проверяем доступ. Повторите попытку чуть позже.')
      return
    }
    setVoiceGesture('hold'); voiceHoldHint.consume()
    field.current?.blur(); Keyboard.dismiss(); void voice.begin(true)
  }
  const holdHandlers = { delayLongPress: 320, onLongPress: beginVoice, onPressIn: captureVoiceStart }
  const locked = quotaExhausted && !typing
  const disabled = !typing && (locked || voicePending || (editing ? !draft.trim() : loadingFile || (!retry && !draft.trim() && !attachment && !photo)))
  const latest = messages.at(-1)
  const response = latest?.role === 'agent' && !typing ? latest : null
  const liveWidget = response?.id !== closedWidget && isTimiLiveWidgetKind(response?.liveWidget) ? response.liveWidget : null
  const panelWidget=response?.widget?.presentation==='sequence'?null:response?.widget
  const hasReplyDetails = !!(liveWidget || panelWidget || pendingOptions.length) && !typing
  const showGenerated = !tray
  const showAttachmentStrip = !editing && !!((tray && !locked) || selectedCard || photo || attachment)
  const compactPanel = panelRoom < 300
  const inputPadding = compactPanel ? 8 : INPUT_VERTICAL_PADDING
  const floatingPadding = compactPanel ? 6 : COMPOSER_TOP_PADDING
  const composerGap = compactPanel ? space[1] : space[2]
  const [textHeight, setTextHeight] = useState(22)
  const restingInputHeight = compactPanel ? 48 : Math.max(COMPACT_INPUT_HEIGHT, Math.min(INPUT_HEIGHT, panelRoom - 138))
  const maximumInputHeight = Math.max(restingInputHeight, Math.min(compactPanel ? 76 : MAX_INPUT_HEIGHT, panelRoom - (compactPanel ? 104 : 148)))
  const inputHeight = draft ? Math.min(maximumInputHeight, Math.max(restingInputHeight, textHeight + inputPadding * 2)) : restingInputHeight
  const multilineDraft = !!draft && textHeight > 27
  const fieldPaddingBottom = multilineDraft ? inputPadding : (SEND_SIZE - INPUT_LINE_HEIGHT) / 2
  const fieldPaddingTop = multilineDraft ? inputPadding : Math.max(0, inputHeight - INPUT_LINE_HEIGHT - fieldPaddingBottom)
  const attachmentSize = timiAttachmentTileSize(panelRoom, inputHeight)
  // Natural layout owns the height. Do not mask an absolute content view with a stale measured height.
  const composerTransition = settings.animationsEnabled && !reducedMotion && Platform.OS !== 'web'
    ? LinearTransition.duration(180).easing(Easing.out(Easing.cubic)).reduceMotion(ReduceMotion.System) : undefined
  const panelPaddingTop = compactPanel ? 6 : COMPOSER_TOP_PADDING
  const innerSide = COMPOSER_INSET
  const cornerInsetDelta = Math.max(0, Math.min(MAX_CORNER_SHIFT, screenCorner - CORNER_BUTTON_SIZE / 2 - innerSide))
  const cornerDrop = Math.max(0, Math.min(MAX_CORNER_SHIFT, screenCorner - CORNER_BUTTON_SIZE / 2 - panelPaddingTop))
  // Match the physical top inset. The button centre must clear the bottom
  // system gesture region; the side-aligned controls may use its upper edge.
  const dockedPadding = Math.max(panelPaddingTop + cornerDrop, safeBottom - SEND_SIZE / 2)
  const inputRowExtra = Math.max(0, timiCornerClearance(screenCorner, dockedPadding + 24, 48, innerSide))
  const lensRadius = useDerivedValue(() => COMPOSER_RADIUS + (screenCorner - COMPOSER_RADIUS) * dockProgress.get())
  const cornerMotion = useAnimatedStyle(() => ({ borderRadius: lensRadius.get() }))
  const cornerRowMotion = useAnimatedStyle(() => ({ height: CORNER_BUTTON_SIZE + cornerDrop * dockProgress.get() }))
  const addCornerMotion = useAnimatedStyle(() => ({
    left: cornerInsetDelta * dockProgress.get(), top: cornerDrop * dockProgress.get(),
  }))
  const clearCornerMotion = useAnimatedStyle(() => ({
    right: cornerInsetDelta * dockProgress.get(), top: cornerDrop * dockProgress.get(),
  }))
  const widgetTitleMotion = useAnimatedStyle(() => ({
    left: CORNER_BUTTON_SIZE + space[2] + cornerInsetDelta * dockProgress.get(),
    right: CORNER_BUTTON_SIZE + space[2] + cornerInsetDelta * dockProgress.get(),
    top: cornerDrop * dockProgress.get(), height: CORNER_BUTTON_SIZE,
  }))
  const inputRowMotion = useAnimatedStyle(() => {
    const inset = inputRowExtra * dockProgress.get()
    return { paddingLeft: inset, paddingRight: inset, marginTop: HIDDEN_DOCK_BODY_SHIFT * dockProgress.get() }
  })
  const insetMotion = useAnimatedStyle(() => ({
    height: Math.max(0, floatingPadding - composerGap + (dockedPadding - floatingPadding) * dockProgress.get()),
  }))
  // The actual rounded composer is the scroll viewport; measured controls
  // reserve the initial/final scroll positions, not a second clipping boundary.
  const replyTopInset = topChromeHeight + composerGap
  const replyBottomInset = bottomChromeHeight + bottomInsetHeight + space[1]
  const availableReplyHeight = Math.max(0, panelRoom - replyTopInset - replyBottomInset - 8)
  // Only genuinely cramped keyboard/rotation layouts move details to the feed.
  const replyInFeed = hasReplyDetails && (availableReplyHeight < 68 || !!editing || tray)
  const showContent = hasReplyDetails && !replyInFeed && showGenerated && !editing
  const replyHeight = showContent ? Math.min(replyContentHeight, availableReplyHeight) : 0
  const widgetTitle = timiPanelWidgetTitle(showContent, liveWidget, panelWidget)
  const quotaCaption = !devMode && quota?.remaining !== null && quota?.remaining !== undefined && !typing && (!locked || NATIVE_SUBSCRIPTIONS_VISIBLE)
    ? locked ? 'Лимит исчерпан' : 'Осталось ' + quota.remaining + ' из ' + quota.limit : null
  useEffect(() => { onReplyInFeedChange(replyInFeed) }, [onReplyInFeedChange, replyInFeed])
  // Independent, neutral-tinted lenses keep the gradient behind their material.
  const primaryTint = colorMix(accent, colorMix(palette.text, palette.surface3, resolved === 'dark' ? 58 : 2), 8)
  const ink = palette.text
  const actionInk = disabled ? palette.textMuted : ink
  const voiceRowAnchor = useAnimatedStyle(() => {
    const inset = inputRowExtra * dockProgress.get()
    return { left: COMPOSER_INSET + inset, right: COMPOSER_INSET + inset + SEND_SIZE + space[2], bottom: bottomInsetHeight + composerGap, height: SEND_SIZE }
  })

  const pickFile = async () => {
    if (loadingFile || (typing && attachment?.kind === 'remote')) return
    const sequence = ++pickerGeneration.current
    setLoadingKind('file')
    setFileError('')
    let pickedUri: string | undefined
    let retained = false
    try {
      const capability = !devMode && !!user && quota?.remaining === null ? await getTimiMediaCapability() : null
      if (sequence !== pickerGeneration.current) return
      setMediaCapability(capability)
      const types = capability ? [...new Set([...TIMI_LEGACY_TEXT_TYPES, ...capability.supportedMimeTypes])] : [...TIMI_LEGACY_TEXT_TYPES]
      const result = await DocumentPicker.getDocumentAsync({ type: types, copyToCacheDirectory: true, base64: false })
      if (result.canceled) return
      const asset = result.assets[0]
      pickedUri = asset?.uri
      if (!asset || sequence !== pickerGeneration.current) return
      const file = asset.file ?? new File(asset.uri)
      const size = file.size
      // Keep short local text context working with an attached task. A large
      // file/video is a server attachment, never loaded as JS text or base64.
      const legacy = /\.(?:txt|md|csv|json)$/i.test(asset.name)
      if (legacy && size > 0 && size <= MAX_TIMI_TEXT_FILE_BYTES) {
        requireTimiTextFileSize(size)
        const text = (await file.text()).trim()
        if (!text || text.includes('\u0000')) throw new Error('В файле нет читаемого текста.')
        if (sequence !== pickerGeneration.current) return
        if (text.length <= MAX_TIMI_TEXT_FILE_CHARS) {
          replaceAttachment({ kind: 'local-text', name: asset.name.slice(0, 100), text })
          setPhoto(null); setTray(false); return
        }
      }
      if (!capability) {
        requireTimiTextFileSize(size)
        throw new Error('Большие файлы и видео пока недоступны на текущем сервере.')
      }
      if (selectedCard) throw new Error('Большое вложение и карточку задачи отправьте отдельными сообщениями.')
      if (sequence !== pickerGeneration.current) return
      const remote = timiRemoteAttachment(asset, size, capability, user?.id ?? '')
      replaceAttachment(remote)
      retained = true
      setPhoto(null); setTray(false)
    } catch (cause) {
      if (sequence === pickerGeneration.current) setFileError(cause instanceof Error && cause.message ? cause.message : 'Не удалось прочитать файл.')
    } finally {
      if (!retained) releaseTimiPickedUri(pickedUri)
      if (sequence === pickerGeneration.current) setLoadingKind(null)
    }
  }
  const canPickPhoto=devMode || (!!quota && quota.remaining === null)
  const pickPhoto = async (source:'photo'|'camera'='photo') => {
    if (loadingFile || !canPickPhoto) return
    if (typing && attachment?.kind === 'remote') return
    if(selectedCard){setFileError('Для фото сначала убери карточку задачи. Их можно отправить отдельно.');return}
    const sequence = ++pickerGeneration.current
    setLoadingKind(source)
    setFileError('')
    try {
      if(source==='camera'&&Platform.OS!=='web'){
        const permission=await ImagePicker.requestCameraPermissionsAsync()
        if(sequence!==pickerGeneration.current)return
        if(!permission.granted){setFileError('Разреши доступ к камере в настройках телефона.');return}
      }
      const options:ImagePicker.ImagePickerOptions={ mediaTypes:['images'],allowsMultipleSelection:false,quality:1,base64:false }
      const result=source==='camera'?await ImagePicker.launchCameraAsync(options):await ImagePicker.launchImageLibraryAsync(options)
      if (result.canceled || sequence !== pickerGeneration.current) return
      const asset = result.assets[0]
      if (!asset?.uri) throw new Error('Не удалось открыть фото.')
      const prepared = await prepareTimiPhoto(asset, () => sequence === pickerGeneration.current)
      if (!prepared || sequence !== pickerGeneration.current) return
      replaceAttachment(null)
      setPhoto({ ...prepared, source })
      setTray(false)
    } catch (cause) {
      if (sequence === pickerGeneration.current) setFileError(cause instanceof Error && cause.message ? cause.message : 'Не удалось выбрать фото.')
    } finally { if (sequence === pickerGeneration.current) setLoadingKind(null) }
  }
  const pasteClipboard=async()=>{
    if(loadingFile||editing)return
    const sequence=++pickerGeneration.current
    setLoadingKind('clipboard');setFileError('')
    try{
      const text=await Clipboard.getStringAsync()
      if(sequence!==pickerGeneration.current)return
      const merged=mergeTimiClipboard(draftRef.current,text,MESSAGE_LIMIT)
      if(!merged.ok){setFileError(merged.reason==='empty'?'Нет текста в буфере или доступ не разрешён.':'Текст из буфера не помещается в черновик.');return}
      setDraft(merged.text);setTray(false)
    }catch{if(sequence===pickerGeneration.current)setFileError('Не удалось прочитать буфер обмена.')}
    finally{if(sequence===pickerGeneration.current)setLoadingKind(null)}
  }
  const openTaskPicker=()=>{
    if(loadingFile||editing)return
    if(photo || attachment?.kind === 'remote'){setFileError('Для задачи сначала убери фото или большое вложение. Их можно отправить отдельно.');return}
    Keyboard.dismiss();setFileError('');setTaskPickerOpen(true)
  }
  const openAttachments = () => { Keyboard.dismiss(); setFileError(''); setTray(true) }
  const chooseReply = (label: string) => {
    if (matchTimiTool(label) === 'files') openAttachments()
    else askOption(label)
  }
  const clearDraft = () => { setDraft('') }
  const clearChat = () => {
    Alert.alert('Очистить чат?', 'История текущего чата будет удалена.', [
      { text: 'Отмена', style: 'cancel' },
      { text: 'Очистить', style: 'destructive', onPress: () => {
        pickerGeneration.current += 1
        setLoadingKind(null); setTaskPickerOpen(false); onCancelEdit(); clear(); clearDraft(); clearSelectedCard();
        replaceAttachment(null); setPhoto(null); setTray(false); setFileError(''); voice.clearError(); void voice.stopSpeech()
      } },
    ])
  }
  const submit = () => {
    if (typing || voicePending || locked) return
    if (voice.speaking) void voice.stopSpeech()
    if (editing) {
      const text = editing.text.trim()
      if (text) onSaveEdit(editing.id, text)
      return
    }
    if (loadingFile) return
    if (!attachment && !photo && matchTimiTool(draft) === 'files') {
      openAttachments()
      clearDraft()
      return
    }
    if (photo) {
      if(selectedCard){setFileError('Фото и карточку задачи отправь отдельными сообщениями.');return}
      setFileError('')
      void analyzePhoto(photo.base64, draft).then((error) => {
        if (error) { setFileError(error); return }
        setPhoto(null)
        clearDraft()
      })
      return
    }
    if (attachment?.kind === 'remote') {
      if (selectedCard) { setFileError('Большое вложение и карточку задачи отправьте отдельными сообщениями.'); return }
      if (attachment.ownerId !== user?.id) { replaceAttachment(null); setFileError('Аккаунт изменился. Выберите вложение заново.'); return }
      const selected = attachment
      const submitted = draft
      setFileError('')
      void analyzeAttachment(selected, submitted).then(error => {
        if (attachmentRef.current !== selected) return
        if (error) { setFileError(error); return }
        replaceAttachment(null)
        setDraft(current => current === submitted ? '' : current)
      })
      return
    }
    const parts = [draft.trim(), attachment ? '\nФайл «' + attachment.name + '»:\n' + attachment.text : ''].filter(Boolean)
    const text = parts.join('\n').trim()
    if (text.length > MESSAGE_LIMIT) { setFileError('Сообщение с файлом должно быть не длиннее 2000 символов.'); return }
    if (!text) {
      if (retry) retryLast(voice.speak)
      return
    }
    clearDraft()

    replaceAttachment(null)
    setPhoto(null)
    setFileError('')
    setTray(false)
    if (!messages.length) onFirstSend?.()
    send(text)
  }

  return (
    <Animated.View testID="timi-composer-clip" style={[styles.composerClip, cornerMotion]}>
      <View ref={composerObstacleRef} collapsable={false} testID="timi-composer" {...(Platform.OS === 'web' ? {} : navigationSwipe.panHandlers)} {...voiceTouchEndHandlers}>
        {/* Telegram-style clear material is confined to the actual rounded input.
            No opaque fill, full-width backing, or duplicate tinted blur behind it. */}
        <GlassSurface variant="chrome" clearMaterial nativeLiquid pointerEvents="none" recordingFocus={voicePending} animatedRadius={lensRadius}
          testID="timi-composer-clear-glass" style={[StyleSheet.absoluteFill, { borderRadius: COMPOSER_RADIUS }]}>{null}</GlassSurface>
        <InsetAccentGlow testID="timi-composer-gradient" color={accent} radius={COMPOSER_RADIUS} dockRadius={screenCorner} dockProgress={dockProgress}
          opacity={typing || voicePending ? 1 : focused ? 0.8 : 0.58} pulse={settings.animationsEnabled && (typing || voice.phase === 'recording')} />
        {nativeVoiceSurface && !focused && <Pressable testID="timi-panel-hold-area" accessible={false} style={StyleSheet.absoluteFill}
          {...holdHandlers} onPress={() => { if (!voiceHoldTriggered.current && !voicePending) field.current?.focus() }} />}
        {focused && <Pressable testID="timi-dismiss-keyboard-panel" style={StyleSheet.absoluteFill} accessibilityRole="button" accessibilityLabel="Скрыть клавиатуру" onPress={dismissKeyboard} />}
        <OpticalSurfaceBoundary sharedMaterial>
          {showContent && response && (
            <Animated.View pointerEvents={voicePending ? "none" : "box-none"} style={[StyleSheet.absoluteFill, styles.replyViewport, cornerMotion, voicePending && styles.recordingHidden]}>
              <ScrollView key={response.id} testID="timi-panel-content" style={styles.replyScroll}
                contentContainerStyle={{ paddingTop: replyTopInset, paddingBottom: replyBottomInset, paddingHorizontal: COMPOSER_INSET }}
                onTouchStart={() => { swipeBlocked.current = true }} showsVerticalScrollIndicator={false}
                keyboardShouldPersistTaps="handled" nestedScrollEnabled contentInsetAdjustmentBehavior="never" showsHorizontalScrollIndicator={false}>
                <View style={styles.context} onLayout={({ nativeEvent: { layout } }) => setReplyContentHeight(Math.ceil(layout.height))}>
                  {liveWidget && <TimiRevealBlock token={replyRevealToken} order={5} material><TimiLiveWidgets key={response.id} kind={liveWidget} externalTitle={!!widgetTitle} onClose={() => setClosedWidget(response.id)} /></TimiRevealBlock>}
                  {!liveWidget && panelWidget && <TimiRevealBlock token={replyRevealToken} order={5} material testID="timi-panel-widget">
                    <TimiWidget embedded externalTitle={!!widgetTitle} widget={panelWidget} onAction={(index, action) => applyWidgetAction(response.id, index, action)} />
                  </TimiRevealBlock>}
                  {pendingOptions.length > 0 && <TimiRevealBlock token={replyRevealToken} order={6} material testID="timi-panel-options">
                    <TimiChoices disabled={locked} question={response.question ?? ''} options={pendingOptions} onChoose={chooseReply} />
                  </TimiRevealBlock>}
                </View>
              </ScrollView>
            </Animated.View>
          )}
          <View pointerEvents="box-none" style={[styles.composer, { paddingTop: panelPaddingTop }, compactPanel && { minHeight: 108, gap: space[1] }, fullVoiceStage && styles.recordingHidden]}>

          <View pointerEvents="box-none" onLayout={({ nativeEvent: { layout } }) => setTopChromeHeight(Math.ceil(layout.y + layout.height))}>
          <Animated.View pointerEvents="box-none" testID="timi-composer-top-row" style={[styles.corners, cornerRowMotion]}>
            <Animated.View style={[styles.cornerAnchor, addCornerMotion]}>
              <LiquidButton accessibilityRole="button" surface="lens" independentMaterial accessibilityLabel={tray ? 'Закрыть меню' : 'Добавить вложение'}
                disabled={!!editing || locked || loadingFile || voicePending || (typing && attachment?.kind === 'remote')} accessibilityState={{ expanded: !editing && tray, disabled: !!editing || locked || loadingFile || voicePending || (typing && attachment?.kind === 'remote') }} onPress={() => tray ? setTray(false) : openAttachments()} testID="timi-add-attachment" style={styles.corner}>
                <Animated.View pointerEvents="none" style={plusMotion}>
                  <Plus size={23} color={tray ? palette.textSecondary : editing || locked || loadingFile || voicePending ? palette.textMuted : palette.text} />
                </Animated.View>
              </LiquidButton>
            </Animated.View>
            {widgetTitle ? <Animated.View pointerEvents="none" style={[styles.widgetTitleSlot, widgetTitleMotion]}><Text testID="timi-composer-widget-title" accessibilityRole="header" numberOfLines={1} ellipsizeMode="tail" adjustsFontSizeToFit minimumFontScale={0.85} style={[styles.widgetTitle, { color: palette.text }]}>{widgetTitle}</Text></Animated.View>
              : quotaCaption && <Animated.View pointerEvents="none" style={[styles.widgetTitleSlot, widgetTitleMotion]}><Text numberOfLines={1} style={[styles.quotaStatus, { color: palette.textSecondary }]}>{quotaCaption}</Text></Animated.View>}
            <Animated.View style={[styles.cornerAnchor, clearCornerMotion]}>
              <LiquidButton accessibilityRole="button" surface="lens" independentMaterial accessibilityLabel="Очистить чат" testID="timi-clear-chat" disabled={!messages.length || typing || voicePending}
                onPress={clearChat} style={styles.corner}>
                <Eraser size={20} color={!messages.length || typing || voicePending ? palette.textMuted : palette.text} />
              </LiquidButton>
            </Animated.View>
          </Animated.View>
          {!!widgetTitle && !!quotaCaption && <Text pointerEvents="none" style={[styles.quotaStatus, { color: palette.textSecondary }]}>{quotaCaption}</Text>}
          </View>
          <View style={[styles.navigationHandleArea, { top: panelPaddingTop }]}>
            <Pressable testID="timi-navigation-handle" accessibilityRole="button"
              accessibilityLabel={focused ? 'Скрыть клавиатуру' : hidden ? 'Показать нижнюю навигацию' : 'Скрыть нижнюю навигацию'}
              disabled={voicePending} onPressIn={() => { if (focused || field.current?.isFocused()) keyboardWasFocused.current = true }}
              {...(Platform.OS === 'web' ? { onPointerDown: webGripDown, onPointerMove: webGripMove, onPointerUp: webGripEnd, onPointerCancel: (event: PointerEvent) => webGripEnd(event, true) } : {})}
              onPress={() => { if (Platform.OS === 'web' && Date.now() - lastWebGripDrag.current < 400) return; if (focused || keyboardWasFocused.current) { keyboardWasFocused.current = false; dismissKeyboard() } else { selectionFeedback(); setHidden(!hidden) } }} style={[styles.navigationHandle, Platform.OS === 'web' && { touchAction: 'none' } as ViewStyle]}>
              <View pointerEvents="none" style={[styles.navigationGrip, { backgroundColor: palette.textSecondary }]} />
            </Pressable>
          </View>

          <Animated.View pointerEvents="box-none" testID="timi-composer-height" layout={composerTransition} style={[styles.measuredContent, compactPanel && { minHeight: 48 }]}>
            <View pointerEvents="box-none" style={styles.intrinsicContent}>
              {showContent && <View pointerEvents="none" style={{ height: replyHeight }} />}
              <View pointerEvents="box-none" style={styles.intrinsicContent}
                onLayout={({ nativeEvent: { layout } }) => setBottomChromeHeight(Math.ceil(layout.height))}>
              {showAttachmentStrip && <View onTouchStart={() => { swipeBlocked.current = true }}><TimiAttachmentStrip
                size={attachmentSize} picker={tray && !locked} loading={loadingKind} canPickPhoto={canPickPhoto}
                sending={voicePending || (typing && attachment?.kind === 'remote')} mediaCapability={mediaCapability}
                cardTitle={selectedCard?.title} fileName={attachment?.name} photoUri={photo?.uri} photoSource={photo?.source}
                onPickFile={() => void pickFile()} onPickPhoto={() => void pickPhoto()} onPickCamera={()=>void pickPhoto('camera')} onPaste={()=>void pasteClipboard()} onPickTask={openTaskPicker}
                onRemoveCard={clearSelectedCard} onRemovePhoto={() => setPhoto(null)}
                onRemoveFile={() => { replaceAttachment(null); setFileError('') }}
              /></View>}

              {typing && attachment?.kind === 'remote' && <View testID="timi-attachment-transfer" style={styles.transferRow} accessibilityLiveRegion="polite">
                <ActivityIndicator size="small" color={palette.textSecondary}/><Text style={{ color: palette.text, fontSize: type.xs, flex: 1 }}>{transferProgress.label}</Text>
              </View>}
              {!!fileError && !editing && (
                <View style={[styles.feedbackRow, { backgroundColor: colorMix(palette.danger, palette.surface2, 9) }]}>
                  <CircleAlert size={18} color={palette.danger} /><Text accessibilityRole="alert" style={[styles.feedbackText, { color: palette.text }]}>{fileError}</Text>
                  <Pressable accessibilityRole="button" accessibilityLabel="Скрыть ошибку вложения" onPress={() => setFileError('')} style={styles.feedbackClose}><X size={18} color={palette.textSecondary} /></Pressable>
                </View>
              )}
              {!!voice.error && !editing && (
                <View style={[styles.feedbackRow, { backgroundColor: palette.surface2 }]}><Text accessibilityLiveRegion="polite" testID="timi-voice-error" style={[styles.feedbackText, { color: palette.text }]}>{voice.error}</Text><Pressable accessibilityRole="button" accessibilityLabel="Скрыть сообщение микрофона" onPress={voice.clearError} style={styles.feedbackClose}><X size={18} color={palette.textSecondary} /></Pressable></View>
              )}
              {editing && (
                <View testID="timi-editing-in-composer" style={styles.editNotice}>
                  <Text style={{ color: palette.textSecondary, fontSize: type.xs }}>Редактирование сообщения</Text>
                  <LiquidButton surface="plain" accessibilityRole="button" accessibilityLabel="Отменить редактирование"
                    onPress={onCancelEdit} style={styles.cancelEdit}>
                    <X size={17} color={palette.textSecondary} />
                  </LiquidButton>
                </View>
              )}
              {locked ? <View style={styles.limitBox} testID="timi-locked-input">
                {NATIVE_SUBSCRIPTIONS_VISIBLE && <TimiQuotaFog/>}
                <View style={styles.limitContent}>
                  {NATIVE_SUBSCRIPTIONS_VISIBLE && <Lock size={19} color={palette.textSecondary}/>}
                  <Text style={[styles.limitTitle,{color:palette.text}]}>{NATIVE_SUBSCRIPTIONS_VISIBLE ? 'Продолжить с Тими' : 'Лимит запросов исчерпан'}</Text>
                  {NATIVE_SUBSCRIPTIONS_VISIBLE ? <LiquidButton surface="glass" accessibilityRole="button" onPress={()=>router.push('/subscription')} style={styles.limitButton}>
                    <Text style={{color:palette.text,fontSize:type.md,fontWeight:'600'}}>Оплатить подписку</Text>
                  </LiquidButton> : <Text style={{color:palette.textSecondary,fontSize:type.sm}}>Попробуйте позже</Text>}
                </View>
              </View> : <Animated.View testID="timi-composer-row" pointerEvents="box-none" style={[styles.body, inputRowMotion]}>
                <View onTouchStart={() => { swipeBlocked.current = (!!draft && multilineDraft) || voicePending }} style={styles.inputColumn}>
                  <View style={styles.measureText} pointerEvents="none" accessible={false}
                    accessibilityElementsHidden importantForAccessibility="no-hide-descendants" aria-hidden>
                    <Text style={styles.inputType} onLayout={({ nativeEvent: { layout } }) => {
                      const next = Math.min(MAX_INPUT_HEIGHT, Math.ceil(layout.height))
                      setTextHeight(current => current === next ? current : next)
                    }}>{draft ? draft + '\u200b' : ' '}</Text>
                  </View>
                  <TextInput testID="timi-draft" ref={field}
                    accessibilityLabel={editing ? 'Редактировать сообщение' : 'Сообщение Тими'}
                    value={draft}
                    onFocus={() => onFocusChange(true)}
                    onBlur={() => onFocusChange(false)}
                    onChangeText={editing ? onEditChange : setDraft}
                    editable={!voicePending}
                    placeholder={voiceHoldHint.visible ? 'Удерживай, чтобы говорить' : typing ? 'Следующий вопрос…' : 'Спросите Тими…'}
                    accessibilityElementsHidden={voicePending} importantForAccessibility={voicePending ? 'no-hide-descendants' : 'auto'}
                    placeholderTextColor={palette.textSecondary}
                    style={[styles.inputType, styles.input, { height: inputHeight, paddingTop: fieldPaddingTop, paddingBottom: fieldPaddingBottom, color: palette.text, opacity: voicePending ? 0 : 1 }, Platform.OS === 'web' && { outlineStyle: 'solid', outlineWidth: 0, outlineColor: 'transparent' }]}
                    multiline maxLength={MESSAGE_LIMIT}
                    scrollEnabled
                    submitBehavior="submit"
                    returnKeyType={editing ? 'done' : 'send'}
                    onSubmitEditing={submit}
                  />
                  {nativeVoiceSurface && <Pressable testID="timi-voice-hold-area" accessible={false}
                    style={StyleSheet.absoluteFill} {...holdHandlers}
                    onPress={() => { if (!voiceHoldTriggered.current && !voicePending) { voice.clearError(); field.current?.focus() } }} />}
                </View>
                {voiceButton ? (
                  <LiquidButton testID="timi-microphone" accessibilityRole="button"
                    accessibilityLabel={voice.speaking ? 'Остановить озвучивание' : voice.phase === 'recording' ? 'Закончить запись'
                      : voice.phase === 'preparing' ? 'Подготовка микрофона' : voice.phase === 'transcribing' ? 'Обработка записи' : 'Сказать Тими'}
                    accessibilityHint="Удерживай, чтобы говорить, и отпусти, чтобы отправить. Сдвинь палец в сторону, чтобы отменить. Можно нажать для начала и нажать снова для окончания."
                    accessibilityState={{ busy: voice.phase === 'preparing' || voice.phase === 'transcribing' }}
                    surface="lens" independentMaterial feedback={false} tint={primaryTint} style={styles.send}
                    {...holdHandlers}
                    onPress={() => {
                      if (voiceHoldTriggered.current) return
                      if (voice.phase === 'idle' && !voice.speaking) { setVoiceGesture('tap'); voiceHoldHint.consume() }
                      Keyboard.dismiss(); voice.toggle()
                    }}>
                    {voice.phase === 'preparing' || voice.phase === 'transcribing' ? <ActivityIndicator size="small" color={ink} />
                      : voice.phase === 'recording' ? <View style={[styles.stop, { backgroundColor: ink }]} />
                      : voice.speaking ? <Volume2 size={19} color={ink} /> : <Mic size={19} color={ink} />}
                  </LiquidButton>
                ) : <LiquidButton
                  accessibilityRole="button"
                  accessibilityLabel={typing ? 'Остановить ответ' : editing ? 'Сохранить изменения' : retry ? 'Повторить запрос' : 'Отправить Тими'}
                  accessibilityState={{ disabled }}
                  onPress={typing ? cancel : submit}
                  disabled={disabled} testID="timi-primary-action" surface="lens" independentMaterial tint={disabled ? undefined : primaryTint} style={styles.send}
                >
                  {({ pressed }) => <View pointerEvents="none" style={{ opacity: pressed ? 0.85 : 1 }}>
                    {typing ? <View testID="timi-stop-indicator" style={[styles.stop, { backgroundColor: ink }]} />
                      : editing ? <Check size={22} color={actionInk} />
                      : retry ? <RotateCcw size={21} color={actionInk} />
                      : <ArrowUp testID="timi-send-arrow" size={23} color={actionInk} />}
                  </View>}
                </LiquidButton>}
              </Animated.View>}
              </View>
            </View>
          </Animated.View>
          <Animated.View pointerEvents="none" style={insetMotion} onLayout={({ nativeEvent: { layout } }) => setBottomInsetHeight(Math.ceil(layout.height))} />
        </View></OpticalSurfaceBoundary>
        {voicePending && <Animated.View pointerEvents="none" style={fullVoiceStage ? styles.fullVoiceStage : [styles.alignedVoiceStage, voiceRowAnchor]}>
          <VoiceComposerStage phase={voice.phase} held={voiceGesture === 'hold'} samples={voice.recordingSamples} />
        </Animated.View>}
      </View>
      {taskPickerOpen&&<TimiTaskPicker onClose={()=>setTaskPickerOpen(false)} onSelect={task=>{setTaskPickerOpen(false);setTray(false);askAboutTask(task)}}/>}
    </Animated.View>
  )
}

// Perplexity 1877890708: teach the hold affordance once, inline in the
// existing field. Keep Dev's local learning state separate from regular use.
function useVoiceHoldHint(eligible: boolean, devMode: boolean) {
  const key = devMode ? 'cof-timi-hold-hint-dev-v1' : 'cof-timi-hold-hint-v1'
  const [visibleKey, setVisibleKey] = useState('')
  const consumed = useRef(new Set<string>())
  const hideTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  useEffect(() => () => { if (hideTimer.current) clearTimeout(hideTimer.current) }, [])
  const consume = useCallback(() => {
    consumed.current.add(key)
    setVisibleKey('')
    if (hideTimer.current) clearTimeout(hideTimer.current)
    void AsyncStorage.setItem(key, '1').catch(() => undefined)
  }, [key])
  useEffect(() => {
    if (!eligible) {
      const hide = setTimeout(() => setVisibleKey(''), 0)
      return () => clearTimeout(hide)
    }
    if (consumed.current.has(key)) return
    let alive = true
    const reveal = setTimeout(() => {
      void AsyncStorage.getItem(key).catch(() => null).then(seen => {
        if (!alive || consumed.current.has(key)) return
        consumed.current.add(key)
        if (seen) return
        setVisibleKey(key)
        void AsyncStorage.setItem(key, '1').catch(() => undefined)
        if (hideTimer.current) clearTimeout(hideTimer.current)
        hideTimer.current = setTimeout(() => setVisibleKey(current => current === key ? '' : current), 3400)
      })
    }, 500)
    return () => { alive = false; clearTimeout(reveal) }
  }, [eligible, key])
  return { visible: eligible && visibleKey === key, consume }
}

// Monogram 1272804426: a single, stable input anchor transitions between
// the recorder's true phases. No fake transcription or percentage indicator.
function VoiceComposerStage({ phase, held, samples }: { phase: VoicePhasePresentation; held: boolean; samples: SharedValue<number[]> }) {
  const { palette } = useTheme()
  const copy = voiceStageCopy(phase, held)
  const recording = copy?.recording === true
  const meterProgress = useTransition(recording ? 1 : 0, recording ? 1 : 0, 150)
  const meterMotion = useAnimatedStyle(() => ({ opacity: meterProgress.get() }))
  const captionMotion = useAnimatedStyle(() => ({ opacity: 1 - meterProgress.get() }))
  if (!copy) return null
  return <View pointerEvents="none" testID={recording ? 'timi-recording-stage' : 'timi-voice-processing-stage'} style={[styles.recordingStage, held && styles.recordingStageHeld]}>
    <View style={[styles.recordingLabel, held && styles.recordingLabelHeld]}>
      <View style={[styles.recordingDot, { backgroundColor: recording ? palette.danger : palette.textSecondary }]} />
      <Text accessibilityLiveRegion="polite" style={[styles.recordingText, { color: palette.text }]}>{copy.title}</Text>
      {recording && !held && <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.85}
        style={[styles.recordingDetail, { color: palette.textSecondary }]}>{copy.detail}</Text>}
    </View>
    <View style={[styles.voiceStatusSlot, held && styles.voiceStatusSlotHeld]}>
      <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, meterMotion]}>
        <TimiRecordingWave samples={samples} active={recording} />
      </Animated.View>
      <Animated.View pointerEvents="none" style={[styles.voiceStatusText, captionMotion]} accessibilityElementsHidden={recording}
        importantForAccessibility={recording ? 'no-hide-descendants' : 'auto'}>
        {!recording && <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.85} accessibilityLiveRegion="polite"
          style={{ fontSize: type.sm, color: palette.textSecondary }}>{copy.detail}</Text>}
      </Animated.View>
    </View>
    {recording && held && <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.85} style={[styles.heldDetail, { color: palette.textSecondary }]}>{copy.detail}</Text>}
  </View>
}

const styles = StyleSheet.create({
  quotaStatus: { textAlign: 'center', fontSize: type.xs },
  widgetTitleSlot: { position: 'absolute', justifyContent: 'center', alignItems: 'center' },
  widgetTitle: { fontSize: type.md, fontWeight: '600', textAlign: 'center', alignSelf: 'stretch' },
  limitBox:{minHeight:100,borderRadius:COMPOSER_RADIUS-COMPOSER_INSET,overflow:'hidden'},
  limitContent:{flex:1,minHeight:100,alignItems:'center',justifyContent:'center',gap:space[1],padding:space[3]},
  limitTitle:{fontSize:type.sm,fontWeight:'500'},
  limitButton:{minHeight:44,borderRadius:radius.pill,alignItems:'center',justifyContent:'center',paddingHorizontal:space[4]},
  composerClip: { borderRadius: COMPOSER_RADIUS, backgroundColor: 'transparent' },
  composer: {
    minHeight: 132,
    paddingHorizontal: COMPOSER_INSET,
    gap: space[2],
  },
  measuredContent: { minHeight: COMPACT_INPUT_HEIGHT },
  intrinsicContent: { gap: space[1] },
  inputColumn: { flex: 1, minWidth: 0 },
  transferRow: { flexDirection: 'row', alignItems: 'center', gap: space[2], paddingHorizontal: space[2], minHeight: 34 },
  feedbackRow: { flexDirection: 'row', alignItems: 'center', borderRadius: radius.md, paddingLeft: space[3], gap: space[1] },
  feedbackText: { flex: 1, minWidth: 0, fontSize: type.sm, lineHeight: 19, paddingVertical: space[2] },
  feedbackClose: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  // Keep the initiating Pressable hit-testable until actual touch release; UIKit ignores alpha <= 0.01.
  recordingHidden: { opacity: 0.02 },
  fullVoiceStage: { ...StyleSheet.absoluteFill, justifyContent: 'center', alignItems: 'center' },
  alignedVoiceStage: { position: 'absolute', justifyContent: 'center' },
  recordingStage: { width: '100%', height: SEND_SIZE, paddingHorizontal: space[2], justifyContent: 'center', gap: 2 },
  recordingStageHeld: { width: '82%', maxWidth: 340, height: 'auto', alignItems: 'center', gap: space[2] },
  recordingLabelHeld: { justifyContent: 'center' },
  voiceStatusSlotHeld: { width: '100%', flex: 0, height: 36 },
  heldDetail: { textAlign: 'center', fontSize: type.xs },
  recordingLabel: { flexDirection: 'row', alignItems: 'center', gap: space[1] },
  recordingDot: { width: 7, height: 7, borderRadius: radius.pill },
  recordingText: { fontSize: type.xs, fontWeight: '600' },
  recordingDetail: { fontSize: type.xs, flex: 1, textAlign: 'right' },
  voiceStatusSlot: { flex: 1, minHeight: 28, maxHeight: 36, justifyContent: 'center' },
  voiceStatusText: { ...StyleSheet.absoluteFill, justifyContent: 'center' },
  measureText: { position: 'absolute', left: space[2], right: space[2], top: 0, opacity: 0 },
  inputType: { fontSize: type.md, lineHeight: INPUT_LINE_HEIGHT },
  body: { flexDirection: 'row', alignItems: 'flex-end', gap: space[2] },
  input: {
    paddingVertical: INPUT_VERTICAL_PADDING,
    paddingHorizontal: space[2], textAlignVertical: 'top', borderWidth: 0,
  },
  send: {
    width: SEND_SIZE, height: SEND_SIZE, marginBottom: 0, borderRadius: radius.pill,
    flexShrink: 0, alignItems: 'center', justifyContent: 'center', borderWidth: StyleSheet.hairlineWidth,
  },
  stop: { width: 13, height: 11, borderRadius: 3 },
  corners: { position: 'relative', height: CORNER_BUTTON_SIZE },
  cornerAnchor: { position: 'absolute', width: CORNER_BUTTON_SIZE, height: CORNER_BUTTON_SIZE },
  navigationHandleArea: { position: 'absolute', top: COMPOSER_TOP_PADDING, left: '50%', marginLeft: -NAV_HANDLE_WIDTH / 2, width: NAV_HANDLE_WIDTH, height: CORNER_BUTTON_SIZE, zIndex: 2 },
  navigationHandle: { flex: 1, alignItems: 'center', justifyContent: 'flex-start', paddingTop: 1 },
  navigationGrip: { width: 27, height: 3, borderRadius: radius.pill, opacity: 0.5 },
  replyViewport: { overflow: 'hidden' },
  replyScroll: { flex: 1 },
  corner: { width: CORNER_BUTTON_SIZE, height: CORNER_BUTTON_SIZE, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center' },
  context: { gap: space[2], paddingTop: space[1], paddingBottom: space[2] },
  editNotice: { paddingLeft: space[2], alignItems: 'center', justifyContent: 'space-between', flexDirection: 'row', minHeight: 34 },
  cancelEdit: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
})
