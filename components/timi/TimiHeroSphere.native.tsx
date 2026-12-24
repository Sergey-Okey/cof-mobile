import { useCallback, useEffect, useRef, useState, type ComponentRef } from 'react'
import { StyleSheet, View, useWindowDimensions, type GestureResponderEvent } from 'react-native'
import { Blur, Canvas, Group, Path, Picture, Skia, PaintStyle, StrokeCap, type SkPath } from '@shopify/react-native-skia'
import Animated, { interpolateColor, useAnimatedStyle, runOnJS, useDerivedValue, useFrameCallback, useSharedValue, type SharedValue } from 'react-native-reanimated'

import { useTheme } from '@/lib/theme'
import { orbImpactFeedback, selectionFeedback } from '@/lib/uiFeedback'
import { HERO_LAYER_COUNT, HERO_LAYER_IDS, HERO_POINTS, orbDepthLayer, orbLayerOpacity, orbLayerMix, orbDragLayout, orbContactColorBucket, orbPinchProgress } from './timiOrbGeometry'
import { useHeroSphereMotion, type TimiHeroSphereProps } from './timiHeroMotion'
import { colorMix } from './timiTheme'
import { EMPTY_ORB_GRAPH, orbGraphIntensity, orbGraphLinkAlpha, advanceOrbThreadVisibility, orbPersistentThreadOpacity, type OrbThreadVisibility, visibleOrbGraphThreads } from './timiOrbGraph'
import { launchOrbParticles, makeOrbScatterSeeds, orbTargetBounds, orbTargets, stepOrbParticles, resizeOrbParticles, shouldPulseOrbImpact, orbComposerObstacle, orbMeshContacts, recentOrbContacts, contactGlowStrength, type OrbContact, ORB_SCATTER_SECONDS, ORB_INTERRUPTED_RETURN_SECONDS, ORB_TOTAL_SECONDS, PARTICLE_STRIDE, TARGET_STRIDE, type OrbScatterSeed } from './timiOrbScatter'

type ScatterFrame = { id: number; x: number; y: number; width: number; height: number; size: number; stageWidth:number; stageHeight:number; seeds: OrbScatterSeed[]; interrupted?: boolean }


function OrbLayer({index, rings, colors}: {index:number; rings:SharedValue<SkPath[]>; colors:SharedValue<string[]>}) {
  const path = useDerivedValue(() => rings.get()[index])
  const color = useDerivedValue(() => colors.get()[index])
  return <Path path={path} color={color} opacity={orbLayerOpacity(index)} />
}

/** Bounded contact lights use the same actual point ink. Both layers share
 * the reported contact coordinate; neither adds a panel/viewport backdrop. */
function OrbContactLayer({index,paths,pointColors,tagInk}: {index:number;paths:SharedValue<SkPath[][]>;pointColors:SharedValue<string[]>;tagInk?:string}) {
  const halo=useDerivedValue(()=>paths.get()[index]?.[0]??Skia.PathBuilder.Make().detach())
  const core=useDerivedValue(()=>paths.get()[index]?.[1]??Skia.PathBuilder.Make().detach())
  const color=useDerivedValue(()=>tagInk??pointColors.get()[index]??pointColors.get()[0])
  return <Group>
    <Path path={halo} color={color} opacity={.52}><Blur blur={5}/></Path>
    <Path path={core} color={color} opacity={.78}><Blur blur={1.6}/></Path>
  </Group>
}

export function TimiHeroSphere({ graph=EMPTY_ORB_GRAPH,obstacles,size, stageWidth=size, stageHeight=size, restY=.5, interactive=true, mode = 'idle', wordPulse, recordingSamples, initialPose, poseRef, onScatterChange }: TimiHeroSphereProps) {
  const { palette, accent } = useTheme()
  const { time, burst, finger, shake, stretch, drag, elastic, edgeAttraction, enabled, connecting, microphone, listening, thinking, speaking, react, rock, hold, move, release, cancelTension, pull, releaseStretch } = useHeroSphereMotion(size, mode, recordingSamples, initialPose, poseRef, stageWidth,stageHeight,interactive,restY)
  const host = useRef<ComponentRef<typeof View>>(null)
  const { width, height } = useWindowDimensions()
  const [scatterFrame, setScatter] = useState<ScatterFrame | null>(null)
  const scattering = useRef(false)
  const generation = useRef(0)
  const pinch = useRef<number | null>(null)
  const touchBasis = useRef<{pageX:number;pageY:number;x:number;y:number}|null>(null)
  const lastGesture = useRef(0)
  const tap = useRef<{ x: number; y: number; at: number; moved: boolean } | null>(null)
  const rocking = useRef<{ x: number; y: number; dx: number; dy: number; reversals: number; at: number } | null>(null)
  const lastRock = useRef(0)
  const elapsed = useSharedValue(0)
  const lastImpact = useSharedValue(-1)
  const contacts = useSharedValue<OrbContact[]>([])
  const stageOrigin = useSharedValue({x:0,y:0})
  const worldCanvas=Boolean(obstacles)
  const canvasOffset=useAnimatedStyle(()=>({left:worldCanvas?-stageOrigin.get().x:0,top:worldCanvas?-stageOrigin.get().y:0}))
  const particles = useSharedValue<number[]>([])
  const activeGeneration = useSharedValue(0)
  const finished = useSharedValue(false)
  const returnAt = useSharedValue(ORB_SCATTER_SECONDS)
  const endAt = useSharedValue(ORB_TOTAL_SECONDS)
  const viewport = useSharedValue({width,height})
  const voice = mode !== 'idle'
  const scatter = enabled ? scatterFrame : null
  const scatterId = scatter?.id

  const finishScatter = useCallback(() => {
    generation.current += 1
    scattering.current = false
    setScatter(null)
  }, [])
  const completeScatter = useCallback((id: number) => {
    if (generation.current === id) finishScatter()
  }, [finishScatter])

  // Native UI-thread integration, initialized with the frame that is actually being rendered.
  // No JS timer determines progress, so dropped frames and geometry measurement cannot teleport the points.
  const flight = useFrameCallback(({ timeSincePreviousFrame }) => {
    'worklet'
    if (!scatter || !enabled) return
    const dt = Math.min(80, timeSincePreviousFrame ?? 0) / 1000
    const t = time.get(), touch = finger.get(), pulse = burst.get(), rockingPulse = shake.get()
    const word = enabled ? wordPulse?.get() ?? 0 : 0
    const listen = listening.get(), think = thinking.get(), speak = speaking.get()
    const layout=orbDragLayout(scatter.size,scatter.stageWidth,scatter.stageHeight,drag.get(),touch.pressure,Math.min(1,connecting.get()+listen+think+speak),restY)
    const origin=stageOrigin.get()
    const attraction={left:origin.x,top:origin.y,width:scatter.stageWidth,height:scatter.stageHeight,edge:edgeAttraction.get(),drag:drag.get(),restY,elastic:elastic.get(),composer:orbComposerObstacle(obstacles?.get()??[],0,0)}
    const targets = orbTargets(layout.size, origin.x+layout.x, origin.y+layout.y, t, pulse, touch, listen, think, speak, word, rockingPulse, connecting.get(), microphone.get(), stretch.get(),attraction)
    if (activeGeneration.get() !== scatter.id || !particles.get().length) {
      const previous = orbTargets(layout.size, origin.x+layout.x, origin.y+layout.y, t - 1 / 60, pulse, touch, listen, think, speak, word, rockingPulse, connecting.get(), microphone.get(), stretch.get(),attraction)
      elapsed.set(0);lastImpact.set(-1);contacts.set([])
      returnAt.set(ORB_SCATTER_SECONDS); endAt.set(ORB_TOTAL_SECONDS)
      viewport.set({width:scatter.width,height:scatter.height})
      finished.set(false)
      const bounds=orbTargetBounds(targets)
      particles.set(launchOrbParticles(targets, bounds.cx, bounds.cy, scatter.seeds, previous))
      activeGeneration.set(scatter.id)
      return
    }
    if (dt <= 0) return
    let state = particles.get()
    const old = viewport.get()
    if (old.width !== scatter.width || old.height !== scatter.height) {
      state = resizeOrbParticles(state, old.width, old.height, scatter.width,scatter.height)
      contacts.set([])
      viewport.set({width:scatter.width,height:scatter.height})
    }
    const currentTime = elapsed.get()
    if ((!interactive || voice || scatter.interrupted) && currentTime < returnAt.get()) {
      returnAt.set(currentTime); endAt.set(Math.min(endAt.get(),currentTime + ORB_INTERRUPTED_RETURN_SECONDS))
    }
    const end = endAt.get(), next = Math.min(end, currentTime + dt)
    const impacts={count:0,peak:0,contacts:[] as OrbContact[]}
    particles.set(stepOrbParticles(state, targets, scatter.seeds, scatter.width, scatter.height, next, dt, returnAt.get(), end, obstacles?.get()??[],impacts))
    contacts.set(recentOrbContacts(contacts.get(),next<returnAt.get()?impacts.contacts:[],next))
    if(shouldPulseOrbImpact(impacts,next,lastImpact.get(),returnAt.get())){
      lastImpact.set(next);runOnJS(orbImpactFeedback)(impacts.peak,Date.now())
    }
    elapsed.set(next)
    if (next >= end && !finished.get()) {
      finished.set(true)
      runOnJS(completeScatter)(scatter.id)
    }
  }, false)
  useEffect(() => {
    flight.setActive(scatterId !== undefined && enabled)
    return () => flight.setActive(false)
  }, [scatterId, enabled, flight])
  const geometryChanged = useCallback(() => {
    // A native layout can move the host before or during a return, without
    // changing the identity of the particles. Retarget, never restart.
    host.current?.measureInWindow((x,y,w,h) => {
      if (!(w>0 && h>0)) return
      stageOrigin.set(worldCanvas?{x,y}:{x:0,y:0})
      if(scatterId===undefined)return
      setScatter(old => {
        if (!old || old.id!==scatterId) return old
        if (old.x===x && old.y===y && old.size===size && old.width===width && old.height===height && old.stageWidth===stageWidth && old.stageHeight===stageHeight && (!voice || old.interrupted)) return old
        return {...old,x,y,size,width,height,stageWidth,stageHeight,interrupted:old.interrupted || voice || old.width!==width || old.height!==height || old.size!==size || old.stageWidth!==stageWidth || old.stageHeight!==stageHeight}
      })
    })
  },[scatterId,height,width,size,voice,stageWidth,stageHeight,stageOrigin,worldCanvas])
  useEffect(() => {
    const frame = requestAnimationFrame(geometryChanged)
    return () => cancelAnimationFrame(frame)
  },[geometryChanged])
  useEffect(() => {
    pinch.current = null; rocking.current = null; tap.current = null; touchBasis.current=null
    if (!enabled) {
      const frame = requestAnimationFrame(() => {finishScatter();elapsed.set(0);particles.set([])})
      return () => cancelAnimationFrame(frame)
    }
  }, [enabled, voice, size, width, height, elapsed, particles, finishScatter])

  useEffect(() => { onScatterChange?.(scatterId !== undefined) }, [scatterId, onScatterChange])
  useEffect(() => () => onScatterChange?.(false), [onScatterChange])

  const scatterFromSphere = () => {
    if (!enabled || !interactive || voice || scattering.current) return
    scattering.current = true
    const id = ++generation.current
    lastGesture.current = Date.now()
    cancelTension();release(); releaseStretch()
    host.current?.measureInWindow((x, y, measuredWidth, measuredHeight) => {
      if (!scattering.current || generation.current !== id) return
      if (measuredWidth <= 0 || measuredHeight <= 0) { scattering.current = false; return }
      elapsed.set(0)
      particles.set([])
      finished.set(false)
      stageOrigin.set({x,y})
      setScatter({ id, x, y, width, height, size, stageWidth,stageHeight,seeds: makeOrbScatterSeeds(HERO_POINTS.length) })
    })
    if (!host.current) scattering.current = false
  }
  const rockPulse = () => {
    if (!enabled || voice || scattering.current || Date.now() - lastRock.current < 380) return
    lastRock.current = Date.now()
    lastGesture.current = lastRock.current
    selectionFeedback()
    rock()
  }
  const spread = (event: GestureResponderEvent) => {
    const touches = event.nativeEvent.touches
    if (touches.length !== 2) { pinch.current = null; releaseStretch(); return false }
    rocking.current = null
    tap.current = null
    touchBasis.current = null
    release()
    const dx = touches[1].pageX - touches[0].pageX, dy = touches[1].pageY - touches[0].pageY
    const distance = Math.hypot(dx,dy)
    if (pinch.current === null) {pinch.current = distance;cancelTension()}
    const progress = orbPinchProgress(pinch.current,distance,size)
    pull(dx,dy,progress)
    if (progress>=1) scatterFromSphere()
    return true
  }
  const touchStart = (event: GestureResponderEvent) => {
    if (!enabled || !interactive || voice || scattering.current) return
    if (spread(event)) return
    const { locationX, locationY, pageX, pageY } = event.nativeEvent
    if (tap.current) return
    tap.current = { x: pageX, y: pageY, at: Date.now(), moved: false }
    rocking.current = { x: pageX, y: pageY, dx: 0, dy: 0, reversals: 0, at: Date.now() }
    const x=Number.isFinite(locationX)?Math.max(0,Math.min(stageWidth,locationX)):stageWidth/2
    const y=Number.isFinite(locationY)?Math.max(0,Math.min(stageHeight,locationY)):stageHeight/2
    touchBasis.current={pageX,pageY,x,y}
    hold(x,y)
  }
  const touchMove = (event: GestureResponderEvent) => {
    if (!enabled || !interactive || voice || scattering.current) return
    if (spread(event)) return
    const { locationX, locationY, pageX, pageY } = event.nativeEvent
    // iOS changes locationX/Y with native target/layout. Keep the original
    // stage-local contact and integrate stable page-coordinate displacement.
    const basis=touchBasis.current
    if(basis){move(basis.x+pageX-basis.pageX,basis.y+pageY-basis.pageY)}
    else{touchBasis.current={pageX,pageY,x:locationX,y:locationY};hold(locationX,locationY)}
    if (tap.current && Math.hypot(pageX - tap.current.x, pageY - tap.current.y) > 12) tap.current.moved = true
    const prev = rocking.current
    if (!prev) return
    const dx = pageX - prev.x, dy = pageY - prev.y
    if (Math.hypot(dx, dy) < Math.max(7, size * 0.022)) return
    const now = Date.now()
    const directionChanged = dx * prev.dx + dy * prev.dy < -Math.hypot(dx, dy) * Math.hypot(prev.dx, prev.dy) * 0.45
    const reversals = now - prev.at > 520 ? 0 : prev.reversals + Number(directionChanged)
    rocking.current = { x: pageX, y: pageY, dx, dy, reversals, at: now }
    if (reversals >= 2) { rocking.current.reversals = 0; rockPulse() }
  }
  const finishTouch = () => {
    const start = tap.current
    tap.current = null
    touchBasis.current=null
    pinch.current = null
    rocking.current = null
    release(); releaseStretch()
    if (start && !start.moved && Date.now() - start.at <= 450 && !scattering.current && Date.now() - lastGesture.current > 500) react()
  }
  const touchEnd = (event: GestureResponderEvent) => {
    if (event.nativeEvent.touches.length < 2) {pinch.current = null; releaseStretch()}
    if (!event.nativeEvent.touches.length) finishTouch()
  }
  const cancelTouch = () => { cancelTension();touchBasis.current=null;tap.current = null; pinch.current = null; rocking.current = null; release(); releaseStretch(); if (scattering.current) {if(scatterId===undefined){generation.current+=1;scattering.current=false}else setScatter(old => old ? {...old,interrupted:true} : old)} }

  // The sphere is anchored; tag threads use these same live coordinates.
  const liveScene=useDerivedValue(()=>{
    const touch=finger.get(), weight=Math.min(1,connecting.get()+listening.get()+thinking.get()+speaking.get())
    const origin=stageOrigin.get(),left=worldCanvas?origin.x:0,top=worldCanvas?origin.y:0,w=scatter?.stageWidth??stageWidth,h=scatter?.stageHeight??stageHeight
    const layout=orbDragLayout(scatter?.size??size,w,h,drag.get(),touch.pressure,weight,restY)
    const dots=orbTargets(layout.size,left+layout.x,top+layout.y,time.get(),burst.get(),touch,listening.get(),thinking.get(),speaking.get(),enabled?wordPulse?.get()??0:0,shake.get(),connecting.get(),microphone.get(),stretch.get(),{left,top,width:w,height:h,edge:edgeAttraction.get(),drag:drag.get(),restY,elastic:elastic.get(),composer:orbComposerObstacle(obstacles?.get()??[],0,0)})
    return dots
  })
  const rings = useDerivedValue(() => {
    const paths = Array.from({length:HERO_LAYER_COUNT},()=>Skia.PathBuilder.Make())
    const state = scatter && activeGeneration.get() === scatter.id ? particles.get() : []
    if (state.length && scatter) {
      const old = viewport.get(), sx = scatter.width / Math.max(1,old.width), sy = scatter.height / Math.max(1,old.height)
      for (let i = 0; i < HERO_POINTS.length; i++) {
        if(graph.pointGroup[i]>=0)continue
        const j = i * PARTICLE_STRIDE
        paths[orbDepthLayer(state[j+7])].addCircle(state[j]*sx,state[j+1]*sy,state[j+6]*Math.min(sx,sy))
      }
    } else {
      const dots=liveScene.get()
      for (let i = 0; i < HERO_POINTS.length; i++) {
        if(graph.pointGroup[i]>=0)continue
        const j = i * TARGET_STRIDE
        paths[orbDepthLayer(dots[j + 3])].addCircle(dots[j], dots[j + 1], dots[j + 2])
      }
    }
    return paths.map(path=>path.detach())
  })
  // One geometric scene and one Skia picture, with real continuous per-edge
  // alpha. The old discrete path bands could jump visibly every band boundary.
  const graphScene=useDerivedValue(()=>{
    const state=scatter&&activeGeneration.get()===scatter.id?particles.get():[]
    const flying=Boolean(scatter&&state.length),source=flying?state:liveScene.get()
    const stride=flying?PARTICLE_STRIDE:TARGET_STRIDE
    const old=viewport.get(),sx=flying?(scatter?.width??old.width)/Math.max(1,old.width):1,sy=flying?(scatter?.height??old.height)/Math.max(1,old.height):1
    const alpha=orbGraphLinkAlpha(flying,elapsed.get(),returnAt.get(),endAt.get())
    const pull=drag.get(),pinch=stretch.get()
    const visible=alpha>0?visibleOrbGraphThreads(graph,source,stride,flying?6:2,flying?7:3,scatter?.size??size,sx,sy,pull.x-.5+pinch.x*pinch.amount*.3,pull.y-restY+pinch.y*pinch.amount*.3):[]
    return {source,stride,flying,sx,sy,alpha,visible}
  })
  const threadVisibility=useSharedValue<OrbThreadVisibility>({})
  const topologyKey=graph.groups.map(group=>group.tagId+':'+group.edges.map(edge=>`${edge.from}-${edge.to}`).join(',')).join('|')
  const visibilityFrame=useFrameCallback(({timeSincePreviousFrame})=>{
    'worklet'
    const dt=Math.min(.05,(timeSincePreviousFrame??0)/1000)
    threadVisibility.set(advanceOrbThreadVisibility(threadVisibility.get(),graphScene.get().visible,dt))
  },false)
  useEffect(()=>{
    threadVisibility.set({})
    visibilityFrame.setActive(enabled&&graph.groups.length>0)
    return ()=>visibilityFrame.setActive(false)
  },[enabled,topologyKey,graph.groups.length,visibilityFrame,threadVisibility])
  const graphColors=graph.groups.map(group=>Skia.Color(group.color?colorMix(group.color,palette.text,86):palette.textSecondary))
  const graphIntensities=graph.groups.map(group=>orbGraphIntensity(group.completionCount))
  const graphPicture=useDerivedValue(()=>{
    const recorder=Skia.PictureRecorder(),canvas=recorder.beginRecording()
    const {source,stride,flying,sx,sy,alpha,visible}=graphScene.get()
    const shown=threadVisibility.get(),paint=Skia.Paint()
    paint.setAntiAlias(true);paint.setStrokeCap(StrokeCap.Round)
    for(let index=0;index<graph.groups.length;index++){
      const group=graph.groups[index],intensity=graphIntensities[index]
      paint.setColor(graphColors[index]);paint.setStyle(PaintStyle.Stroke)
      for(const edge of visible[index]??[]){
        const level=orbPersistentThreadOpacity(shown,index,edge,enabled)
        if(level<=.001)continue
        const completion=edge.kind==='completion',a=edge.from*stride,b=edge.to*stride
        paint.setStrokeWidth(completion?.76+.15*intensity:.62+.1*intensity)
        paint.setAlphaf(alpha*level*(completion?.48+.22*intensity:.35+.13*intensity))
        const destination=Skia.PathBuilder.Make()
        destination.moveTo(source[a]*sx,source[a+1]*sy)
        destination.quadTo(edge.cx,edge.cy,source[b]*sx,source[b+1]*sy)
        canvas.drawPath(destination.detach(),paint)
      }
      paint.setStyle(PaintStyle.Fill)
      for(const node of group.nodes){
        const j=node.point*stride,depth=source[j+(flying?7:3)],r=source[j+(flying?6:2)]*Math.min(sx,sy)*(node.kind==='tag'?1.25:1)
        paint.setAlphaf(.52+.4*Math.max(0,Math.min(1,(depth-.8)/1.4)))
        canvas.drawCircle(source[j]*sx,source[j+1]*sy,r,paint)
      }
    }
    return recorder.finishRecordingAsPicture()
  })
  const contactPaths=useDerivedValue(()=>{
    const origin=stageOrigin.get(),touch=finger.get()
    const flying=Boolean(scatter&&activeGeneration.get()===scatter.id)
    if(!enabled||(!flying&&touch.pressure<.05))return [] as SkPath[][]
    const hits=flying?contacts.get():orbMeshContacts(liveScene.get(),{left:worldCanvas?origin.x:0,top:worldCanvas?origin.y:0,width:stageWidth,height:stageHeight,edge:edgeAttraction.get(),drag:drag.get(),restY,elastic:elastic.get(),composer:orbComposerObstacle(obstacles?.get()??[],0,0)},touch.pressure)
    if(!hits.length)return [] as SkPath[][]
    const paths=Array.from({length:HERO_LAYER_COUNT+graph.groups.length},()=>[Skia.PathBuilder.Make(),Skia.PathBuilder.Make()])
    for(const hit of hits){
      const level=flying?contactGlowStrength(hit,elapsed.get()):hit.strength
      if(level<=.025)continue
      const pair=paths[orbContactColorBucket(hit.point,hit.depth,graph.pointGroup,graph.groups.length)]
      pair[0].addCircle(hit.x,hit.y,10*Math.sqrt(level))
      pair[1].addCircle(hit.x,hit.y,3.8*Math.sqrt(level))
    }
    return paths.map(pair=>pair.map(path=>path.detach()))
  })
  const colors = [palette.textSecondary, palette.text, palette.text, palette.text]
  const voiceColors = [palette.textSecondary, palette.text, colorMix(palette.text, accent, 60), colorMix(palette.text, accent, 76)]
  // A shake briefly tints the points uniformly; there is no colored background.
  const pulseColor = colorMix(palette.text, accent, 55)
  const pointColors = useDerivedValue(() => {
    const weight = Math.min(1, connecting.get() + listening.get() + thinking.get() + speaking.get())
    const anchors = colors.map((base,index)=>interpolateColor(weight,[0,1],[base,voiceColors[index]]))
    return HERO_LAYER_IDS.map(index=>{const mix=orbLayerMix(index);return interpolateColor(shake.get(),[0,1],[interpolateColor(mix.amount,[0,1],[anchors[mix.low],anchors[mix.high]]),pulseColor])})
  })
  const canInteract=interactive&&!voice
  return (
    <View ref={host} pointerEvents="box-none" collapsable={false} onLayout={geometryChanged} style={{ width: stageWidth, height: stageHeight, overflow: 'visible', zIndex: scatter ? 10 : 0 }}>
      <Animated.View pointerEvents="none" style={[{position:'absolute',width:worldCanvas?width:stageWidth,height:worldCanvas?height:stageHeight},canvasOffset]}>
      <Canvas pointerEvents="none" style={StyleSheet.absoluteFill}>
        {HERO_LAYER_IDS.map(index=><OrbContactLayer key={'neutral-contact'+index} index={index} paths={contactPaths} pointColors={pointColors} />)}
        {graph.groups.map((group,index)=><OrbContactLayer key={'tag-contact'+group.tagId} index={HERO_LAYER_COUNT+index} paths={contactPaths} pointColors={pointColors} tagInk={group.color?colorMix(group.color,palette.text,86):palette.textSecondary} />)}
        <Picture picture={graphPicture} />
        {HERO_LAYER_IDS.map(index => <OrbLayer key={index} index={index} rings={rings} colors={pointColors} />)}
      </Canvas>
      </Animated.View>
      <View testID={voice ? 'timi-voice-sphere-' + mode : 'timi-hero-sphere'}
        pointerEvents={canInteract ? 'auto' : 'none'} accessible={canInteract}
        accessibilityRole={canInteract ? 'button' : undefined} accessibilityLabel={canInteract ? 'Коснуться шара' : undefined}
        onStartShouldSetResponder={() => enabled && canInteract}
        onResponderGrant={touchStart} onResponderMove={touchMove} onResponderRelease={finishTouch}
        onResponderTerminationRequest={() => false} onResponderTerminate={cancelTouch}
        onTouchStart={touchStart} onTouchEnd={touchEnd} onTouchCancel={cancelTouch}
        onAccessibilityTap={() => { if (canInteract && !scattering.current) react() }}
        style={[StyleSheet.absoluteFill, { zIndex: 1 }]} />
    </View>
  )
}
