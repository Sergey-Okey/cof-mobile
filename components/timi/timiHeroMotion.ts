import { useEffect, useRef, type RefObject } from 'react'
import { type GestureResponderEvent } from 'react-native'
import { useIsFocused } from 'expo-router'
import { Easing, ReduceMotion, runOnJS, type SharedValue, useFrameCallback, useReducedMotion, useSharedValue, withSequence, withTiming } from 'react-native-reanimated'

import { useSettings } from '@/lib/settings'
import { orbTensionFeedback } from '@/lib/uiFeedback'
import { advanceOrbTension, ORB_TENSION_REST } from './timiOrbTension'

import { advanceOrbDrag, advanceOrbPulse, kickOrbPulse, latestOrbMeter, orbApproach, orbDragTarget, orbEdgeAttraction, orbPinchAxis, ORB_REST_FINGER, ORB_REST_STRETCH, sphereVoiceActivity, type OrbPose, type TimiVoiceOrbMode } from './timiOrbGeometry'

import type { OrbGraph } from './timiOrbGraph'
import type { OrbObstacle } from './timiOrbScatter'

export { HERO_OPACITY, HERO_POINTS, projectHeroPoint } from './timiOrbGeometry'

export type TimiHeroSphereProps = { graph?: OrbGraph; obstacles?: SharedValue<OrbObstacle[]>; size: number; stageWidth?: number; stageHeight?: number; restY?: number; interactive?: boolean; mode?: TimiVoiceOrbMode; wordPulse?: SharedValue<number>; recordingSamples?: SharedValue<number[]>; initialPose?: OrbPose; poseRef?: RefObject<(() => OrbPose) | null>; onScatterChange?: (active: boolean) => void }

export function useHeroSphereMotion(size: number, mode: TimiVoiceOrbMode = 'idle', samples?: SharedValue<number[]>, initialPose?: OrbPose, poseRef?: RefObject<(() => OrbPose) | null>, stageWidth = size, stageHeight = size, interactive = true, restY = .5) {
  const focused = useIsFocused()
  const { settings } = useSettings()
  const reduced = useReducedMotion()
  const enabled = focused && settings.animationsEnabled && !reduced
  const connecting = useSharedValue(0)
  const microphone = useSharedValue(0)
  const listening = useSharedValue(0)
  const thinking = useSharedValue(0)
  const speaking = useSharedValue(0)
  const time = useSharedValue(initialPose?.time ?? 0)
  const burst = useSharedValue(initialPose?.burst ?? 0)
  const velocity = useSharedValue(initialPose?.velocity ?? 0)
  const shake = useSharedValue(initialPose?.shake ?? 0)
  const stretch = useSharedValue(initialPose?.stretch ?? ORB_REST_STRETCH)
  const stretchTarget = useSharedValue(ORB_REST_STRETCH)
  const stretchVelocity = useSharedValue(0)
  const drag = useSharedValue(initialPose?.drag ?? { x: .5, y: restY })
  const dragTarget = useSharedValue({ x: .5, y: restY })
  const dragVelocity = useSharedValue({ x: 0, y: 0 })
  const edgeAttraction=useSharedValue({x:.5,y:.5,amount:0})
  const held = useSharedValue(0)
  const elastic = useSharedValue(ORB_TENSION_REST)
  const gestureOrigin = useRef<{ x: number; y: number } | null>(null)
  const aim = useSharedValue({ x: 0.5, y: 0.5 })
  const finger = useSharedValue(initialPose?.finger ?? ORB_REST_FINGER)
  const frame = useFrameCallback(({ timeSincePreviousFrame }) => {
    'worklet'
    const dt = Math.min(timeSincePreviousFrame ?? 0, 40) / 1000
    const next = aim.get()
    const current = finger.get()
    const pressure = orbApproach(current.pressure, held.get(), dt, held.get() ? 15 : 8)
    finger.set({ x: orbApproach(current.x, next.x, dt, 19), y: orbApproach(current.y, next.y, dt, 19), pressure })
    const previousDrag=drag.get(),desiredDrag=dragTarget.get()
    const speed=dragVelocity.get()
    const springX=advanceOrbDrag(previousDrag.x,speed.x,desiredDrag.x,dt)
    const springY=advanceOrbDrag(previousDrag.y,speed.y,desiredDrag.y,dt)
    drag.set({x:springX.value,y:springY.value})
    dragVelocity.set({x:springX.velocity,y:springY.velocity})
    const currentEdge=edgeAttraction.get(),edge=orbEdgeAttraction(stageWidth,stageHeight,desiredDrag,held.get())
    // Raw drag selects the boundary immediately, while easing amount and
    // location on the UI thread keeps fast sweeps and release continuous.
    const edgePositionRate=currentEdge.amount<.01?85:35
    edgeAttraction.set({x:orbApproach(currentEdge.x,edge.amount>0?edge.x:currentEdge.x,dt,edgePositionRate),y:orbApproach(currentEdge.y,edge.amount>0?edge.y:currentEdge.y,dt,edgePositionRate),amount:orbApproach(currentEdge.amount,edge.amount,dt,edge.amount>currentEdge.amount?26:7)})
    const recoil=advanceOrbTension(elastic.get(),{held:held.get()>0,dragX:desiredDrag.x,dragY:desiredDrag.y,width:stageWidth,height:stageHeight,size,restY,dt})
    elastic.set(recoil.state)
    if(recoil.event&&interactive&&mode==='idle')runOnJS(orbTensionFeedback)(recoil.event.kind,recoil.event.strength,Date.now())
    const previousStretch = stretch.get(), desiredStretch = stretchTarget.get()
    const springStretch=advanceOrbDrag(previousStretch.amount,stretchVelocity.get(),desiredStretch.amount,dt)
    stretchVelocity.set(springStretch.velocity)
    stretch.set({ x: orbApproach(previousStretch.x,desiredStretch.x,dt,18), y: orbApproach(previousStretch.y,desiredStretch.y,dt,18), amount: springStretch.value })
    const pulse = advanceOrbPulse(burst.get(), velocity.get(), dt)
    burst.set(pulse.value); velocity.set(pulse.velocity)
    const level = mode === 'listening' && samples ? latestOrbMeter(samples.get()) : 0
    const mic = microphone.get()
    microphone.set(orbApproach(mic, level, dt, level > mic ? 18 : 8))
    time.set(time.get() + dt * (1 + pressure * 0.65 + burst.get() * 0.6 + thinking.get() * 0.58 + connecting.get() * 0.7))
  }, false)
  useEffect(() => {
    frame.setActive(enabled)
    return () => frame.setActive(false)
  }, [enabled, frame])
  useEffect(() => {
    const next = sphereVoiceActivity(mode)
    const config = { duration: 290, easing: Easing.inOut(Easing.quad), reduceMotion: ReduceMotion.System }
    // Reduced motion still displays a stable, state-specific silhouette.
    connecting.set(enabled ? withTiming(next.connecting, config) : next.connecting)
    listening.set(enabled ? withTiming(next.listening, config) : next.listening)
    thinking.set(enabled ? withTiming(next.thinking, config) : next.thinking)
    speaking.set(enabled ? withTiming(next.speaking, config) : next.speaking)
    if (!enabled || !interactive || mode !== 'idle') {
      gestureOrigin.current = null
      elastic.set(ORB_TENSION_REST)
      held.set(0)
      aim.set({ x: .5, y: .5 })
      stretchTarget.set(ORB_REST_STRETCH)
      dragTarget.set({ x: .5, y: restY })
      // A new voice state only releases controls. The live spring and meter
      // remain continuous instead of snapping to their resting values.
      if (!enabled) { finger.set(ORB_REST_FINGER); burst.set(0); velocity.set(0); microphone.set(0); stretch.set(ORB_REST_STRETCH); stretchVelocity.set(0); shake.set(0); drag.set({ x: .5, y: restY }); dragVelocity.set({x:0,y:0}); edgeAttraction.set({x:.5,y:.5,amount:0}) }
    }
  }, [enabled, interactive, held, aim, finger, burst, velocity, shake, stretch, stretchTarget, stretchVelocity, elastic, drag, dragTarget, dragVelocity, edgeAttraction, connecting, microphone, listening, mode, speaking, thinking, restY])
  useEffect(() => {
    if (!poseRef) return
    const capture = (): OrbPose => ({time: time.get(), burst: burst.get(), velocity: velocity.get(), finger: finger.get(), stretch: stretch.get(), shake: shake.get(),drag:drag.get()})
    poseRef.current = capture
    return () => { if (poseRef.current === capture) poseRef.current = null }
  }, [poseRef,time,burst,velocity,finger,stretch,shake,drag])
  useEffect(() => {
    if (initialPose && enabled) shake.set(withTiming(0,{duration:500, reduceMotion:ReduceMotion.System}))
  },[initialPose,enabled,shake])
  const move = (locationX: number, locationY: number) => {
    if (!enabled || !interactive) return
    const bound = (x: number,extent:number) => Number.isFinite(x) ? Math.min(1, Math.max(0, x / Math.max(1, extent))) : 0.5
    dragTarget.set(orbDragTarget(gestureOrigin.current,{x:locationX,y:locationY},stageWidth,stageHeight,restY))
    aim.set({ x: bound(locationX-(stageWidth-size)/2,size), y: bound(locationY-(stageHeight*restY-size/2),size) })
  }
  const hold = (x: number, y: number) => { if (enabled && interactive) { gestureOrigin.current={x,y}; move(x, y); held.set(1) } }
  const pointAt = (event: GestureResponderEvent, down: boolean) => {
    const { locationX, locationY } = event.nativeEvent
    if (down) hold(locationX, locationY)
    else move(locationX, locationY)
  }
  const release = () => { gestureOrigin.current=null; held.set(0); dragTarget.set({x:.5,y:restY}) }
  const cancelTension = () => { elastic.set(ORB_TENSION_REST) }
  const releaseStretch = () => { const {x,y}=stretchTarget.get(); stretchTarget.set({x,y,amount:0}) }
  const pull = (dx: number, dy: number, amount: number) => {
    if (!enabled || !interactive) return
    const axis=orbPinchAxis(dx,dy,stretchTarget.get())
    stretchTarget.set({...axis,amount:Math.max(-1,Math.min(1,amount))})
  }
  const react = () => {
    if (!enabled || !interactive) return
    velocity.set(kickOrbPulse(burst.get(),velocity.get()))
  }
  const rock = () => {
    if (!enabled || !interactive) return
    const config = { reduceMotion: ReduceMotion.System }
    shake.set(withSequence(withTiming(1,{...config,duration:90,easing:Easing.out(Easing.quad)}),withTiming(0,{...config,duration:850,easing:Easing.out(Easing.cubic)})))
  }
  return { time, burst, finger, shake, stretch, drag, elastic, edgeAttraction, enabled, connecting, microphone, listening, thinking, speaking, react, rock, hold, move, release, cancelTension, pull, releaseStretch, gesture: {
    onTouchStart: (event: GestureResponderEvent) => pointAt(event, true),
    onTouchMove: (event: GestureResponderEvent) => pointAt(event, false),
    onTouchEnd: release,
    onTouchCancel: release,
  } }
}
