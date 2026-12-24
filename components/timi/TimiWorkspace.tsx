import { type ComponentRef, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { useFocusEffect } from 'expo-router'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { Dimensions, Keyboard, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View, useWindowDimensions, type KeyboardEvent } from 'react-native'
import Animated, { Easing, FadeIn, FadeOut, ReduceMotion, useAnimatedStyle, useDerivedValue, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated'
import { useHeaderObstacleRefs, useHeaderOverlayInset } from '@/components/navigation/headerMetrics'
import { useTabBarVisibility } from '@/components/navigation/TabBarVisibility'
import { Screen } from '@/components/ui/Screen'
import { useTabBarOffset } from '@/components/ui/tabInset'
import { radius, space, type } from '@/constants/theme'
import { useSettings } from '@/lib/settings'
import { useTheme } from '@/lib/theme'
import { useWorkspace } from '@/lib/workspace'
import { buildTimiOrbGraph } from './timiOrbGraph'
import type { OrbObstacle } from './timiOrbScatter'
import { canReplayTimiUserMessage, timiRegenerationTarget } from '@/lib/timiRegeneration'
import { useTimi } from '@/lib/timi'
import { TimiAvatar } from './TimiAvatar'
import { TimiMessage } from './TimiMessage'
import { TimiCopyToast } from './TimiCopyToast'
import { TimiRevealBlock } from './TimiRevealBlock'
import { TIMI_REVEAL_DURATION, timiRevealDelay } from './timiReplyPresentation'
import { TimiHeroSphere } from './TimiHeroSphere'
import { TimiPanel } from './TimiPanel'
import { TimiChoices } from './TimiChoices'
import { TimiLiveWidgets } from './TimiLiveWidgets'
import { isTimiLiveWidgetKind, matchTimiTool } from '@/lib/timiLiveWidgets'
import { TimiNamedIcon } from './timiIcons'
import { timiScreenCorner } from './timiDockGeometry'
import { TIMI_VOICE_CAPTION, orbDragLayout, ORB_REST_DRAG, type OrbPose, type TimiVoiceOrbMode } from './timiOrbGeometry'
import { timiDockBottom } from './timiDockBottom'
import { timiAnswerScrollOffset, timiFeedPadding, timiIsNearEnd } from './timiFeedGeometry'
import { TIMI_FLY_DURATION, TimiOrbFlight, type OrbFlight } from './TimiOrbFlight'

const CHAT_AVATAR_SIZE = 24
const VOICE_CAPTION_HEIGHT = 36

export function TimiWorkspace() {
  const { messages, status, pendingOptions, askOption, editUserMessage, regenerateReply, regeneratingId, regenerationError, cancelQueued, applyWidgetAction, progress: workProgress, retryLast, quotaExhausted, refreshQuota } = useTimi()
  const { settings } = useSettings()
  const { data } = useWorkspace()
  const orbGraph = useMemo(() => buildTimiOrbGraph(data), [data])
  const [editDraft, setEditDraft] = useState<{ id: string; text: string } | null>(null)
  const { palette } = useTheme()
  const headerInset = useHeaderOverlayInset()
  const headerObstacleRefs = useHeaderObstacleRefs()
  const composerObstacleRef = useRef<ComponentRef<typeof View>>(null)
  const orbObstacles = useSharedValue<OrbObstacle[]>([])
  const visibleDockOffset = useTabBarOffset(space[1])
  const { bottom: safeBottom, left: safeLeft, right: safeRight } = useSafeAreaInsets()
  const { setHidden, progress } = useTabBarVisibility()
  useFocusEffect(useCallback(() => { refreshQuota(); return () => setHidden(false) }, [setHidden, refreshQuota]))
  const inputRef = useRef<ComponentRef<typeof TextInput>>(null)
  const [inputFocused, setInputFocused] = useState(false)
  const dismissKeyboard = useCallback(() => { inputRef.current?.blur(); Keyboard.dismiss() }, [])
  const [composerHeight, setComposerHeight] = useState(121)
  const [copyToast,setCopyToast]=useState<number|null>(null)
  const [revealRun,setRevealRun]=useState<{id:string;token:string}|null>(null)
  useEffect(()=>{
    if(!revealRun)return
    const timer=setTimeout(()=>setRevealRun(current=>current?.token===revealRun.token?null:current),TIMI_REVEAL_DURATION+timiRevealDelay(6)+80)
    return ()=>clearTimeout(timer)
  },[revealRun])
  const revealSequence=useRef(0)
  const showCopyToast=useCallback(()=>setCopyToast(value=>(value??0)+1),[])
  useEffect(()=>{
    if(copyToast===null)return
    const timer=setTimeout(()=>setCopyToast(null),1700)
    return ()=>clearTimeout(timer)
  },[copyToast])
  const [replyInFeed, setReplyInFeed] = useState(false)
  const [tray, setTray] = useState(false)
  const [hiddenInlineWidget, setHiddenInlineWidget] = useState<string | null>(null)
  const [contentHeight, setContentHeight] = useState(480 + headerInset)
  const panelRoom = Math.max(0, contentHeight - headerInset)
  const [hero, setHero] = useState({ width: 0, height: 0 })
  const [voiceMode, setVoiceMode] = useState<TimiVoiceOrbMode>('idle')
  const voiceActive = voiceMode !== 'idle'
  const freeHeroHeight = Math.max(0, hero.height - headerInset - composerHeight)
  const sphereSize = Math.max(0, Math.floor(Math.min(hero.width, freeHeroHeight - VOICE_CAPTION_HEIGHT, 440)))
  const restY = hero.height > 0 ? (headerInset + freeHeroHeight / 2) / hero.height : .5
  const poseRef = useRef<(() => OrbPose) | null>(null)
  const [heroPending, setHeroPending] = useState(false)
  const heroPendingTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const content = useRef<ComponentRef<typeof View>>(null)
  const typingAvatar = useRef<ComponentRef<typeof View>>(null)
  const pendingFlight = useRef<Pick<OrbFlight, 'centerX' | 'centerY' | 'size'> | null>(null)
  const flightGeneration = useRef(0)
  const [flightRecord, setFlight] = useState<{ path: OrbFlight; width: number; height: number } | null>(null)
  const flightTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const reducedMotion = useReducedMotion()
  const wordPulse = useSharedValue(0)
  const recordingSamples = useSharedValue<number[]>([])
  const [orbScattering, setOrbScattering] = useState(false)
  const motionAllowed = settings.animationsEnabled && !reducedMotion
  const speechBeat = useCallback((strength: number) => {
    if (!motionAllowed) return
    // Voice playback emits measured PCM amplitude (or a real timestamp cue).
    // Track it continuously rather than restarting a synthetic beat every 80 ms.
    const level = Number.isFinite(strength) ? Math.min(1, Math.max(0, strength)) : 0
    wordPulse.set(withTiming(level, { duration: level > 0 ? 90 : 170, easing: Easing.out(Easing.quad), reduceMotion: ReduceMotion.System }))
  }, [motionAllowed, wordPulse])
  useEffect(() => {
    if (voiceMode !== 'speaking') wordPulse.set(motionAllowed ? withTiming(0,{duration:180,reduceMotion:ReduceMotion.System}) : 0)
  }, [voiceMode, wordPulse, motionAllowed])
  const invalidateFlight = useCallback(() => {
    pendingFlight.current = null
    if (heroPendingTimer.current) clearTimeout(heroPendingTimer.current)
    heroPendingTimer.current=null
    const generation=++flightGeneration.current
    requestAnimationFrame(()=>{if(flightGeneration.current===generation)setHeroPending(false)})
    if (flightTimer.current) clearTimeout(flightTimer.current)
    flightTimer.current = null
  }, [])
  const cancelFlight = useCallback(() => { invalidateFlight(); setFlight(null) }, [invalidateFlight])
  useFocusEffect(useCallback(() => cancelFlight, [cancelFlight]))
  const { height: windowHeight, width: windowWidth } = useWindowDimensions()
  const flight = flightRecord && !voiceActive && motionAllowed && flightRecord.width === windowWidth && flightRecord.height === windowHeight ? flightRecord.path : null
  if (flightRecord && !flight) setFlight(null)
  const screenCorner = timiScreenCorner(Platform.OS, windowWidth, windowHeight, safeBottom, Math.max(safeLeft, safeRight))
  const [keyboardTop, setKeyboardTop] = useState<number | null>(() => Platform.OS === 'web' ? null : Keyboard.metrics()?.screenY ?? null)
  const webKeyboardInset = Platform.OS === 'web' && keyboardTop !== null ? Math.max(0, windowHeight - keyboardTop) + 6 : null
  const keyboardGap = Platform.OS === 'ios' && keyboardTop !== null && keyboardTop >= windowHeight ? 6 : null
  const bottom = webKeyboardInset ?? keyboardGap ?? timiDockBottom(Platform.OS, windowHeight, keyboardTop, visibleDockOffset)
  const flushBottom = webKeyboardInset ?? keyboardGap ?? timiDockBottom(Platform.OS, windowHeight, keyboardTop, 0)
  const screenInset = space[2]
  const contentWidth = Math.max(0, windowWidth - safeLeft - safeRight)
  // The hero reaches the actual free screen edge. Only the chat and composer
  // keep their previous inset/max width so their layout does not move.
  const wideInset = Math.max(screenInset, (contentWidth-700)/2)
  const keyboardOpen = keyboardTop !== null
  const dockProgress = useDerivedValue(() => keyboardOpen ? 0 : progress.get())
  // Native measureInWindow uses the same window coordinates as the scatter
  // canvas. Sample the actual material bounds during flight, including dock motion.
  useEffect(() => {
    let cancelled=false,sequence=0
    const measure=()=>{
      const generation=++sequence
      const refs=[...headerObstacleRefs.map(ref=>({ref,corner:radius.pill,kind:'header' as const})),{ref:composerObstacleRef,kind:'composer' as const,corner:radius.dock+(screenCorner-radius.dock)*dockProgress.get()}]
      const measured:OrbObstacle[]=[]
      let pending=refs.length
      const done=()=>{
        pending--
        if(!pending&&!cancelled&&generation===sequence)orbObstacles.set(measured)
      }
      for(const {ref,corner,kind} of refs){
        if(!ref.current){done();continue}
        ref.current.measureInWindow((x,y,width,height)=>{
          if(width>0&&height>0&&[x,y,width,height].every(Number.isFinite))measured.push({x,y,width,height,kind,radius:Math.min(corner,width/2,height/2)})
          done()
        })
      }
    }
    const frame=requestAnimationFrame(measure)
    const timer=orbScattering?setInterval(measure,50):null
    return ()=>{cancelled=true;cancelAnimationFrame(frame);if(timer!==null)clearInterval(timer)}
  },[headerObstacleRefs,headerInset,composerHeight,hero.width,hero.height,windowWidth,windowHeight,screenCorner,dockProgress,orbScattering,orbObstacles])
  const contentMotion = useAnimatedStyle(() => ({ marginBottom: bottom + (flushBottom - bottom) * dockProgress.get() }))
  const dockMotion = useAnimatedStyle(() => {
    const side = wideInset -screenInset * dockProgress.get()
    return { left: side, right: side }
  })
  useEffect(() => {
    if (Platform.OS === 'web') {
      const viewport = window.visualViewport
      if (!viewport) return
      const update = () => {
        const focused = document.activeElement
        const editing = focused instanceof HTMLInputElement || focused instanceof HTMLTextAreaElement || (focused instanceof HTMLElement && focused.isContentEditable)
        const visibleBottom = viewport.offsetTop + viewport.height
        setKeyboardTop(editing && window.innerHeight - visibleBottom > 80 ? visibleBottom : null)
      }
      viewport.addEventListener('resize', update)
      viewport.addEventListener('scroll', update)
      document.addEventListener('focusin', update)
      document.addEventListener('focusout', update)
      update()
      return () => { viewport.removeEventListener('resize', update); viewport.removeEventListener('scroll', update); document.removeEventListener('focusin', update); document.removeEventListener('focusout', update) }
    }
    const update = (event: KeyboardEvent) => {
      if (Platform.OS === 'ios' && motionAllowed) Keyboard.scheduleLayoutAnimation(event)
      const frame = event.endCoordinates
      setKeyboardTop(frame.height <= 0 || frame.screenY >= Dimensions.get('screen').height - 1 ? null : frame.screenY)
    }
    const show = Keyboard.addListener(Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow', update)
    const frame = Platform.OS === 'ios' ? Keyboard.addListener('keyboardWillChangeFrame', update) : null
    const hide = Keyboard.addListener(Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide', (event) => {
      if (Platform.OS === 'ios' && motionAllowed) Keyboard.scheduleLayoutAnimation(event)
      setKeyboardTop(null)
    })
    return () => { show.remove(); hide.remove(); frame?.remove() }
  }, [motionAllowed])
  const feed = useRef<ComponentRef<typeof ScrollView>>(null)
  const typing = status === 'typing'
  const manual = useRef(false)
  const offsets = useRef(new Map<string, number>())
  const anchor = useRef<string | null>(null)
  const flightAnswer = useRef<{ previous: string | null; regenerate: string | null; text?: string } | null>(null)
  const scrollHeight = useRef(0)
  const viewportHeight = useRef(0)
  const nearEnd = useRef(true)
  const preserveBottom = useRef(false)
  const bottomFrame = useRef<number | null>(null)
  const markManualScroll = useCallback(() => { manual.current = true; anchor.current = null; preserveBottom.current = false; if (bottomFrame.current !== null) cancelAnimationFrame(bottomFrame.current); bottomFrame.current = null }, [])
  const beginFeedScroll = useCallback(() => {
    markManualScroll()
    if (inputFocused && Platform.OS !== 'ios') dismissKeyboard()
  }, [markManualScroll, inputFocused, dismissKeyboard])
  const applyAnchor = useCallback(() => {
    const id = anchor.current
    if (!id || manual.current || !offsets.current.has(id)) return
    const y = offsets.current.get(id)!
    feed.current?.scrollTo({ y: timiAnswerScrollOffset(y, headerInset + space[2], scrollHeight.current, viewportHeight.current), animated:false })
  }, [headerInset])
  const syncFeedGeometry = useCallback(() => {
    if (anchor.current && !manual.current) { preserveBottom.current = false; applyAnchor(); return }
    if (regeneratingId || !(preserveBottom.current || nearEnd.current || (typing && !manual.current))) return
    // Composer height and ScrollView padding are committed in different native
    // layout passes. Keep the end-pin until the new content geometry is visible.
    if (bottomFrame.current !== null) cancelAnimationFrame(bottomFrame.current)
    preserveBottom.current = true
    bottomFrame.current = requestAnimationFrame(() => {
      bottomFrame.current = requestAnimationFrame(() => {
        bottomFrame.current = null
        if (!preserveBottom.current || (anchor.current && !manual.current)) return
        feed.current?.scrollToEnd({ animated: false })
        preserveBottom.current = false
      })
    })
  }, [applyAnchor, regeneratingId, typing])
  useEffect(() => { syncFeedGeometry() }, [composerHeight, contentHeight, headerInset, syncFeedGeometry])
  useEffect(() => () => { if (bottomFrame.current !== null) cancelAnimationFrame(bottomFrame.current) }, [])
  useLayoutEffect(() => {
    if (typing && !flightAnswer.current) {
      setRevealRun(null)
      manual.current = false
      anchor.current = null
      const previous = [...messages].reverse().find(m => m.role==='agent')
      flightAnswer.current = {previous: previous?.id ?? null, regenerate: regeneratingId, text: regeneratingId ? messages.find(m=>m.id===regeneratingId)?.text : undefined}
      if(!regeneratingId) requestAnimationFrame(()=>feed.current?.scrollToEnd({animated:motionAllowed}))
    }
    if (!typing && flightAnswer.current) {
      if (pendingFlight.current) invalidateFlight()
      const turn = flightAnswer.current
      flightAnswer.current = null
      const answer = turn.regenerate
        ? messages.find(m=>m.id===turn.regenerate && (m.text!==turn.text || !!regenerationError))
        : [...messages].reverse().find(m=>m.role==='agent' && m.id!==turn.previous)
      if(answer&&!answer.failed&&!regenerationError) setRevealRun({id:answer.id,token:String(++revealSequence.current)})
      if(answer && !manual.current) {
        anchor.current = answer.id
        requestAnimationFrame(applyAnchor)
      }
    }
  }, [messages, typing, regeneratingId, regenerationError, applyAnchor, motionAllowed, invalidateFlight])
  useEffect(() => { if(anchor.current) requestAnimationFrame(applyAnchor) }, [composerHeight, panelRoom, applyAnchor])
  useEffect(() => { invalidateFlight() }, [windowWidth, windowHeight, voiceActive, motionAllowed, invalidateFlight])
  const beginFlight = () => {
    if (!motionAllowed || sphereSize < 44 || orbScattering || flightTimer.current) return
    pendingFlight.current = { centerX: hero.width / 2, centerY: hero.height * restY, size: sphereSize }
    setHeroPending(true)
    if(heroPendingTimer.current)clearTimeout(heroPendingTimer.current)
    heroPendingTimer.current=setTimeout(()=>{flightGeneration.current+=1;pendingFlight.current=null;heroPendingTimer.current=null;setHeroPending(false)},420)
  }
  const launchToReply = () => {
    if (!pendingFlight.current || !typingAvatar.current || !content.current) return
    const start = pendingFlight.current
    pendingFlight.current = null
    const generation = ++flightGeneration.current
    const avatar = typingAvatar.current
    avatar.measureLayout(content.current, (x, y, width, height) => {
      if (flightGeneration.current !== generation || typingAvatar.current !== avatar || !width || !height) return
      if(heroPendingTimer.current)clearTimeout(heroPendingTimer.current)
      heroPendingTimer.current=null
      setHeroPending(false)
      if (y < headerInset || y + height > headerInset + panelRoom - composerHeight) return
      const pose=poseRef.current?.(), layout=orbDragLayout(sphereSize,hero.width,hero.height,pose?.drag??ORB_REST_DRAG,pose?.finger.pressure??0,0,restY)
      const source=pose?{centerX:layout.cx,centerY:layout.cy,size:layout.size,pose:{...pose,drag:ORB_REST_DRAG}}:start
      setFlight({ path: { ...source, targetX: x + width / 2, targetY: y + height / 2, targetSize: CHAT_AVATAR_SIZE }, width: windowWidth, height: windowHeight })
      flightTimer.current = setTimeout(() => { flightTimer.current = null; setFlight(null) }, TIMI_FLY_DURATION)
    }, () => {})
  }
  const panelShowsWidget = !typing && messages.at(-1)?.role === 'agent' && !replyInFeed

  return (
    <Screen safeTop={false} horizontalInset={0} transparent>
      <View testID="board-timi-workspace" style={styles.workspace}>
        <Animated.View ref={content} collapsable={false} style={[styles.content, contentMotion]}
          onLayout={({ nativeEvent: { layout } }) => setContentHeight(Math.floor(layout.height))}>
          {messages.length > 0 && (
          <View testID="timi-feed-safe" accessibilityElementsHidden={voiceActive} importantForAccessibility={voiceActive ? 'no-hide-descendants' : 'auto'}
            pointerEvents={voiceActive ? 'none' : 'auto'} style={[styles.feedViewport, { left:wideInset,right:wideInset, opacity: voiceActive ? 0 : 1 }]}>
          <ScrollView
            ref={feed} style={styles.feed} contentContainerStyle={[styles.messages, timiFeedPadding(headerInset, composerHeight, space[2], space[3])]}
            contentInsetAdjustmentBehavior="never" automaticallyAdjustContentInsets={false}
            keyboardShouldPersistTaps="handled" keyboardDismissMode={Platform.OS === 'ios' ? 'interactive' : 'on-drag'} showsVerticalScrollIndicator={false}
            onScrollBeginDrag={beginFeedScroll}
            {...(Platform.OS === 'web' ? { onWheel: markManualScroll } : {})}
            onScroll={({ nativeEvent: { contentOffset, contentSize, layoutMeasurement } }) => {
              nearEnd.current = timiIsNearEnd(contentSize.height, layoutMeasurement.height, contentOffset.y)
            }} scrollEventThrottle={16}
            onLayout={event=>{const h=event.nativeEvent.layout.height;if(nearEnd.current && viewportHeight.current!==h) preserveBottom.current=true;viewportHeight.current=h;syncFeedGeometry()}}
            onContentSizeChange={(_,height)=>{scrollHeight.current=height;syncFeedGeometry()}} showsHorizontalScrollIndicator={false}
          >
            {messages.map((message, index) => (
              <View key={message.id} onLayout={event=>{offsets.current.set(message.id,event.nativeEvent.layout.y);if(anchor.current===message.id)applyAnchor()}}>
              <TimiMessage message={message} latest={index === messages.length - 1} revealToken={motionAllowed&&revealRun?.id===message.id?revealRun.token:undefined} onCopyFeedback={showCopyToast}
                progress={workProgress} onRetry={message.failed && index===messages.length-1 && !quotaExhausted ? () => retryLast() : undefined}
                hideWidget={panelShowsWidget && index === messages.length - 1 && message.widget?.presentation!=='sequence'}
                onRegenerate={message.role === 'agent' && !message.failed && !quotaExhausted && timiRegenerationTarget(messages, message.id) ? regenerateReply : undefined}
                regenerating={regeneratingId === message.id}
                regenerationError={regenerationError?.id === message.id ? regenerationError.text : undefined}
                disabled={typing} onEdit={canReplayTimiUserMessage(message) ? (id, text) => setEditDraft({ id, text }) : undefined} onCancelQueued={cancelQueued}
                onWidgetAction={(row, action) => applyWidgetAction(message.id, row, action)} />
              {replyInFeed && index === messages.length - 1 && message.role === 'agent' && !typing && (
                <View style={styles.inlineDetails}>
                  {isTimiLiveWidgetKind(message.liveWidget) && hiddenInlineWidget !== message.id &&
                    <TimiRevealBlock token={motionAllowed&&revealRun?.id===message.id?revealRun.token:undefined} order={5} material><TimiLiveWidgets kind={message.liveWidget} onClose={() => setHiddenInlineWidget(message.id)} /></TimiRevealBlock>}
                  {pendingOptions.length > 0 && <TimiRevealBlock token={motionAllowed&&revealRun?.id===message.id?revealRun.token:undefined} order={6} material><TimiChoices question={message.question ?? ''} options={pendingOptions}
                    disabled={quotaExhausted || !!editDraft} onChoose={label => {
                      if (matchTimiTool(label) === 'files') { Keyboard.dismiss(); setTray(true) }
                      else askOption(label)
                    }} /></TimiRevealBlock>}
                </View>
              )}
              </View>
            ))}
            {typing && !voiceActive && !regeneratingId && <View testID="timi-typing-in-chat" accessibilityLiveRegion="polite" style={styles.typing}>
              <View ref={typingAvatar} collapsable={false} onLayout={launchToReply} testID="timi-typing-avatar" style={styles.typingAvatar}>
                <TimiAvatar size={CHAT_AVATAR_SIZE} spin thinking />
              </View>
              <View style={styles.typingChip}>
                <TimiNamedIcon name={workProgress.icon} size={16} color={palette.textSecondary}/>
                <Text style={{ color: palette.textSecondary, fontSize: type.md, lineHeight:24, flex: 1, minWidth: 0 }}>{workProgress.label}</Text>
              </View>
            </View>}
          </ScrollView>
          </View>
          )}
          {(!messages.length || voiceActive || heroPending || orbScattering) && (
            <Animated.View testID={voiceActive ? 'timi-voice-stage' : 'timi-hero-area'}
              pointerEvents="box-none" style={[styles.hero, { top: 0, bottom: 0, zIndex: orbScattering ? 6 : 1 }]}
              entering={voiceActive && motionAllowed ? FadeIn.duration(240) : undefined}
              exiting={motionAllowed && !heroPending && !flight ? FadeOut.duration(220) : undefined}
              onLayout={({ nativeEvent: { layout } }) => {
                setHero((previous) => previous.width === layout.width && previous.height === layout.height ? previous : { width: layout.width, height: layout.height })
              }}>
              {inputFocused && !voiceActive && <Pressable testID="timi-dismiss-keyboard-background" style={StyleSheet.absoluteFill}
                accessibilityRole="button" accessibilityLabel="Скрыть клавиатуру" onPress={dismissKeyboard} onTouchEnd={dismissKeyboard} />}
              {sphereSize >= 44 && <View pointerEvents={inputFocused && !voiceActive ? 'none' : 'box-none'} style={StyleSheet.absoluteFill}>
                <TimiHeroSphere obstacles={orbObstacles} graph={orbGraph} size={sphereSize} stageWidth={hero.width} stageHeight={hero.height} restY={restY}
                  interactive={!inputFocused&&!voiceActive&&!heroPending&&!messages.length} mode={voiceMode} wordPulse={wordPulse} recordingSamples={recordingSamples} poseRef={poseRef} onScatterChange={setOrbScattering} />
              </View>}
              {voiceActive && <Text testID="timi-voice-stage-label" accessibilityLiveRegion="polite"
                style={[styles.voiceLabel, { color: palette.textSecondary, bottom: composerHeight + space[2] }]}>
                {TIMI_VOICE_CAPTION[voiceMode]}
              </Text>}
            </Animated.View>
          )}
          {flight && !voiceActive && <TimiOrbFlight path={flight} graph={orbGraph} />}
          {copyToast!==null&&!voiceActive&&<TimiCopyToast key={copyToast} bottom={composerHeight+space[2]} motion={motionAllowed}/>}
          <Animated.View testID="timi-composer-dock" style={[styles.composerDock, dockMotion]} pointerEvents="box-none"
            onLayout={({ nativeEvent: { layout } }) => { const next = Math.ceil(layout.height); if (next !== composerHeight && nearEnd.current) preserveBottom.current = true; setComposerHeight(next) }}>
            <TimiPanel replyRevealToken={motionAllowed&&revealRun?.id===messages.at(-1)?.id?revealRun?.token:undefined} composerObstacleRef={composerObstacleRef} panelRoom={panelRoom} onFirstSend={beginFlight} dockProgress={dockProgress} safeBottom={safeBottom} screenCorner={screenCorner}
              field={inputRef} focused={inputFocused} onFocusChange={setInputFocused} dismissKeyboard={dismissKeyboard}
              editing={editDraft} onReplyInFeedChange={setReplyInFeed} tray={tray} setTray={setTray} onVoiceModeChange={setVoiceMode} recordingSamples={recordingSamples} onSpeechBeat={speechBeat}
              onEditChange={(text) => setEditDraft((current) => current && { ...current, text })}
              onCancelEdit={() => setEditDraft(null)}
              onSaveEdit={(id, text) => { setEditDraft(null); editUserMessage(id, text) }} />
          </Animated.View>
        </Animated.View>
      </View>
    </Screen>
  )
}

const styles = StyleSheet.create({
  workspace: { flex: 1 },
  content: { flex: 1, width: '100%', alignSelf: 'center' },
  hero: { position: 'absolute', left: 0, right: 0, alignItems: 'center', justifyContent: 'center', zIndex: 1 },
  voiceLabel: { position: 'absolute', fontSize: type.sm, lineHeight: 20, textAlign: 'center', left: space[2], right: space[2] },
  typing: {flexDirection:'row', alignItems:'flex-start', gap:space[2] },
  typingAvatar: { width: 24, height: 24, alignItems: 'center', justifyContent: 'center' },
  typingChip: { flex:1,minWidth:0,flexDirection:'row',alignItems:'center',gap:space[2],minHeight:24 },
  feedViewport: { position: 'absolute', top: 0, bottom: 0, left: 0, right: 0 },
  inlineDetails: { marginLeft: 32, marginTop: space[2], gap: space[2] },
  feed: { flex: 1, minHeight: 0 },
  composerDock: { position: 'absolute', left: 0, right: 0, bottom: 0, zIndex: 2 },
  messages: { flexGrow: 1, gap: space[3], paddingHorizontal: space[1] },
})
