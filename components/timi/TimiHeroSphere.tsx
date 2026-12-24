import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Pressable, StyleSheet, View, useWindowDimensions, type PointerEvent, type ViewStyle } from 'react-native'

import { useTheme } from '@/lib/theme'
import { HERO_POINTS, HERO_LAYER_COUNT, HERO_LAYER_IDS, orbDepthLayer, orbLayerOpacity, orbLayerMix, orbDragLayout, orbContactColorBucket, orbPinchProgress } from './timiOrbGeometry'
import { useHeroSphereMotion, type TimiHeroSphereProps } from './timiHeroMotion'
import { colorMix } from './timiTheme'
import { EMPTY_ORB_GRAPH, orbGraphIntensity, orbGraphLinkAlpha, advanceOrbThreadVisibility, orbPersistentThreadOpacity, type OrbThreadVisibility, visibleOrbGraphThreads } from './timiOrbGraph'
import { launchOrbParticles, makeOrbScatterSeeds, orbTargetBounds, orbTargets, stepOrbParticles, resizeOrbParticles, orbComposerObstacle, orbMeshContacts, contactGlowStrength, recentOrbContacts, type OrbContact, ORB_SCATTER_SECONDS, ORB_INTERRUPTED_RETURN_SECONDS, ORB_TOTAL_SECONDS, PARTICLE_STRIDE, TARGET_STRIDE, type OrbScatterSeed } from './timiOrbScatter'

type ScatterFrame = { id: number; x: number; y: number; width: number; height: number; size: number; stageWidth:number; stageHeight:number; seeds: OrbScatterSeed[]; interrupted?:boolean }
type Simulation = {id:number; state:number[]; elapsed:number; returnAt:number; endAt:number; width:number; height:number; finished:boolean; contacts:OrbContact[]}

/** Browser preview uses the same geometry and physical simulation without depending on native Skia. */
export function TimiHeroSphere({ graph=EMPTY_ORB_GRAPH,obstacles,size, stageWidth=size, stageHeight=size, restY=.5, interactive=true, mode = 'idle', wordPulse, recordingSamples, initialPose, poseRef, onScatterChange }: TimiHeroSphereProps) {
  const { palette, accent } = useTheme()
  const { time, burst, finger, shake, stretch, drag, elastic, edgeAttraction, enabled, connecting, microphone, listening, thinking, speaking, react, rock, hold, move, release, cancelTension, pull, releaseStretch } = useHeroSphereMotion(size, mode, recordingSamples, initialPose, poseRef, stageWidth,stageHeight,interactive,restY)
  const { width, height } = useWindowDimensions()
  const canvas = useRef<HTMLCanvasElement>(null)
  const worldCanvas=Boolean(obstacles)
  const [scatterFrame, setScatter] = useState<ScatterFrame | null>(null)
  const active = useRef(false)
  const generation = useRef(0)
  const simulation = useRef<Simulation|null>(null)
  const threadVisibility=useRef<OrbThreadVisibility>({})
  const pointers = useRef(new Map<number, { x: number; y: number }>())
  const pinch = useRef<number | null>(null)
  const lastRock = useRef(-1e9)
  const lastGesture = useRef(-1e9)
  const lastPointerUp = useRef(-1e9)
  const tap = useRef<{ x: number; y: number; at: number; moved: boolean } | null>(null)
  const rocking = useRef<{ x: number; y: number; dx: number; dy: number; reversals: number; at: number } | null>(null)
  const voice = mode !== 'idle'
  const inks = useRef({ palette, accent })
  useLayoutEffect(() => { inks.current = { palette, accent } }, [palette, accent])
  const scatter = enabled ? scatterFrame : null
  const scatterId = scatter?.id
  const staticPalette = enabled ? null : palette
  const staticAccent = enabled ? null : accent

  useEffect(() => {
    tap.current = null; pinch.current = null; rocking.current = null; pointers.current.clear()
    if (!enabled) {
      active.current = false; simulation.current = null
      const frame = requestAnimationFrame(()=>setScatter(null))
      return ()=>cancelAnimationFrame(frame)
    }
  }, [enabled, voice, size, width, height])
  const refreshGeometry = () => {
    const frame = canvas.current?.parentElement?.getBoundingClientRect()
    if (!frame) return
    setScatter(old => {
      if(!old) return old
      if(old.x===frame.left && old.y===frame.top && old.width===width && old.height===height && old.size===size && old.stageWidth===stageWidth && old.stageHeight===stageHeight && (!voice || old.interrupted)) return old
      return {...old,x:frame.left,y:frame.top,width,height,size,stageWidth,stageHeight,interrupted:old.interrupted||voice||old.width!==width||old.height!==height||old.size!==size||old.stageWidth!==stageWidth||old.stageHeight!==stageHeight}
    })
  }
  useEffect(() => {
    if (scatterId===undefined) return
    // Re-measure only when the layout changes; the simulation survives RAF restarts.
    const frame=requestAnimationFrame(()=>{
      const rect=canvas.current?.parentElement?.getBoundingClientRect()
      if(rect)setScatter(old=>old&&old.id===scatterId ? {...old,x:rect.left,y:rect.top,width,height,size,stageWidth,stageHeight,interrupted:old.interrupted||voice||old.width!==width||old.height!==height||old.size!==size||old.stageWidth!==stageWidth||old.stageHeight!==stageHeight} : old)
    })
    return ()=>cancelAnimationFrame(frame)
  },[scatterId,width,height,size,voice,stageWidth,stageHeight])
  useEffect(() => { onScatterChange?.(scatterId!==undefined) }, [scatterId, onScatterChange])
  useEffect(() => () => onScatterChange?.(false), [onScatterChange])

  useLayoutEffect(() => {
    const node = canvas.current
    const ctx = node?.getContext('2d')
    if (!node || !ctx) return
    const w = worldCanvas?width:stageWidth, h = worldCanvas?height:stageHeight
    const pixelRatio = Math.min(2, window.devicePixelRatio || 1)
    const pxWidth=Math.max(1,Math.round(w*pixelRatio)),pxHeight=Math.max(1,Math.round(h*pixelRatio))
    if(node.width!==pxWidth)node.width=pxWidth
    if(node.height!==pxHeight)node.height=pxHeight
    let previousFrame = 0, raf = 0
    if (!scatter) simulation.current = null

    const draw = (timestamp: number) => {
      const { palette, accent } = inks.current
      const voiceWeight = Math.min(1, connecting.get() + listening.get() + thinking.get() + speaking.get())
      const anchors = [palette.textSecondary, palette.text, colorMix(palette.text, accent, 100 - 40 * voiceWeight),
        colorMix(palette.text, accent, 100 - 24 * voiceWeight)]
      const pulseColor = colorMix(palette.text, accent, 55)
      const dt = previousFrame ? Math.min(80, timestamp - previousFrame) / 1000 : 0
      previousFrame = timestamp
      const t = time.get(), touch = finger.get(), pulse = burst.get(), word = enabled ? wordPulse?.get() ?? 0 : 0
      const rockingPulse = enabled ? shake.get() : 0
      const layout=orbDragLayout(scatter?.size??size,scatter?.stageWidth??stageWidth,scatter?.stageHeight??stageHeight,drag.get(),touch.pressure,voiceWeight,restY)
      const hostRect=worldCanvas?node.parentElement?.getBoundingClientRect():null
      const x=hostRect?.left??0,y=hostRect?.top??0
      if(node.style.left!==`${-x}px`)node.style.left=`${-x}px`
      if(node.style.top!==`${-y}px`)node.style.top=`${-y}px`
      const targetSize=layout.size, tx=x+layout.x,ty=y+layout.y
      const attraction={left:x,top:y,width:scatter?.stageWidth??stageWidth,height:scatter?.stageHeight??stageHeight,edge:edgeAttraction.get(),drag:drag.get(),restY,elastic:elastic.get(),composer:orbComposerObstacle(obstacles?.get()??[],0,0)}
      const targets = orbTargets(targetSize,tx,ty,t,pulse,touch,listening.get(),thinking.get(),speaking.get(),word,rockingPulse,connecting.get(),microphone.get(),stretch.get(),attraction)
      let sim=simulation.current
      if (scatter) {
        if (!sim || sim.id!==scatter.id) {
          const previous = orbTargets(targetSize,tx,ty,t-1/60,pulse,touch,listening.get(),thinking.get(),speaking.get(),word,rockingPulse,connecting.get(),microphone.get(),stretch.get(),attraction)
          const origin=orbTargetBounds(targets)
          sim={id:scatter.id,state:launchOrbParticles(targets,origin.cx,origin.cy,scatter.seeds,previous),elapsed:0,returnAt:ORB_SCATTER_SECONDS,endAt:ORB_TOTAL_SECONDS,width:w,height:h,finished:false,contacts:[]}
          simulation.current=sim
        } else {
          if(sim.width!==w||sim.height!==h){sim.state=resizeOrbParticles(sim.state,sim.width,sim.height,w,h);sim.width=w;sim.height=h;sim.contacts=[]}
          if((!interactive||voice||scatter.interrupted)&&sim.elapsed<sim.returnAt){sim.returnAt=sim.elapsed;sim.endAt=Math.min(sim.endAt,sim.elapsed+ORB_INTERRUPTED_RETURN_SECONDS)}
          sim.elapsed=Math.min(sim.endAt,sim.elapsed+dt)
          const impacts={count:0,peak:0,contacts:[] as OrbContact[]}
          sim.state=stepOrbParticles(sim.state,targets,scatter.seeds,w,h,sim.elapsed,dt,sim.returnAt,sim.endAt,obstacles?.get()??[],impacts)
          sim.contacts=recentOrbContacts(sim.contacts,sim.elapsed<sim.returnAt?impacts.contacts:[],sim.elapsed)
          if(sim.elapsed>=sim.endAt&&!sim.finished){sim.finished=true;active.current=false;setScatter(old=>old?.id===sim?.id?null:old)}
        }
      }
      const state=scatter&&sim?.id===scatter.id?sim.state:[]
      ctx.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0)
      ctx.clearRect(0, 0, w, h)
      // Actual collision/mesh contact spots, not a viewport or panel-wide light.
      const hits=scatter&&sim?sim.contacts:orbMeshContacts(targets,attraction,touch.pressure)
      for(const hit of hits){
        const level=scatter&&sim?contactGlowStrength(hit,sim.elapsed):hit.strength
        if(level<=.025)continue
        const bucket=orbContactColorBucket(hit.point,hit.depth,graph.pointGroup,graph.groups.length)
        const group=bucket>=HERO_LAYER_COUNT?graph.groups[bucket-HERO_LAYER_COUNT]:undefined
        const mix=orbLayerMix(group?0:bucket)
        const neutral=colorMix(anchors[mix.high],anchors[mix.low],mix.amount*100)
        const ink=group?(group.color?colorMix(group.color,palette.text,86):palette.textSecondary):rockingPulse>0?colorMix(pulseColor,neutral,rockingPulse*100):neutral
        const radius=10*Math.sqrt(level)+5,glow=ctx.createRadialGradient(hit.x,hit.y,0,hit.x,hit.y,radius)
        glow.addColorStop(0,ink);glow.addColorStop(.26,ink);glow.addColorStop(1,'transparent')
        ctx.globalAlpha=.72*level;ctx.fillStyle=glow
        ctx.beginPath();ctx.arc(hit.x,hit.y,radius,0,Math.PI*2);ctx.fill()
      }
      ctx.globalAlpha=1
      // Threads share exact rendered coordinates and identities with the dots.
      const source=state.length?state:targets,stride=state.length?PARTICLE_STRIDE:TARGET_STRIDE
      const alpha=orbGraphLinkAlpha(Boolean(scatter&&state.length),sim?.elapsed??0,sim?.returnAt??ORB_SCATTER_SECONDS,sim?.endAt??ORB_TOTAL_SECONDS)
      const pull=drag.get(),pinch=stretch.get()
      const visible=alpha>0?visibleOrbGraphThreads(graph,source,stride,state.length?6:2,state.length?7:3,targetSize,1,1,pull.x-.5+pinch.x*pinch.amount*.3,pull.y-restY+pinch.y*pinch.amount*.3):[]
      threadVisibility.current=advanceOrbThreadVisibility(threadVisibility.current,visible,dt)
      for(const [index,group] of graph.groups.entries()){
        const ink=group.color?colorMix(group.color,palette.text,86):palette.textSecondary
        const intensity=orbGraphIntensity(group.completionCount)
        ctx.strokeStyle=ink;ctx.fillStyle=ink;ctx.lineCap='round'
        for(const edge of visible[index]??[]){
          const level=orbPersistentThreadOpacity(threadVisibility.current,index,edge,enabled)
          if(level<=0)continue
          const completion=edge.kind==='completion'
          ctx.beginPath();ctx.lineWidth=completion?.76+.15*intensity:.62+.1*intensity
          ctx.globalAlpha=alpha*level*(completion?.48+.22*intensity:.35+.13*intensity)
          const a=edge.from*stride,b=edge.to*stride
          ctx.moveTo(source[a],source[a+1]);ctx.quadraticCurveTo(edge.cx,edge.cy,source[b],source[b+1]);ctx.stroke()
        }
        for(const node of group.nodes){
          const j=node.point*stride,depth=source[j+(state.length?7:3)]
          const r=source[j+(state.length?6:2)]*(node.kind==='tag'?1.25:1)
          ctx.beginPath();ctx.globalAlpha=.52+.4*Math.max(0,Math.min(1,(depth-.8)/1.4))
          ctx.arc(source[j],source[j+1],r,0,Math.PI*2);ctx.fill()
        }
      }
      ctx.globalAlpha=1
      for (const layer of HERO_LAYER_IDS) {
        ctx.beginPath()
        for (let i = 0; i < HERO_POINTS.length; i++) {
          if(graph.pointGroup[i]>=0)continue
          const j = i * (state.length ? PARTICLE_STRIDE : TARGET_STRIDE)
          const source = state.length ? state : targets
          const depth = orbDepthLayer(source[j + (state.length ? 7 : 3)])
          if (depth !== layer) continue
          const radius = source[j + (state.length ? 6 : 2)]
          ctx.moveTo(source[j] + radius, source[j + 1]); ctx.arc(source[j], source[j + 1], radius, 0, Math.PI * 2)
        }
        const mix = orbLayerMix(layer)
        const color = colorMix(anchors[mix.high],anchors[mix.low],mix.amount*100)
        ctx.globalAlpha = orbLayerOpacity(layer)
        ctx.fillStyle = rockingPulse > 0 ? colorMix(pulseColor, color, rockingPulse * 100) : color
        ctx.fill()
      }
      ctx.globalAlpha = 1
      if (enabled && !(scatter && sim?.finished)) raf = requestAnimationFrame(draw)
    }
    draw(performance.now())
    return () => cancelAnimationFrame(raf)
  }, [scatter, graph, obstacles, enabled, interactive, initialPose, size, stageWidth,stageHeight, restY, mode, voice, time, burst, finger, shake, stretch, drag, elastic, edgeAttraction, connecting, microphone, listening, thinking, speaking, wordPulse, staticPalette, staticAccent, worldCanvas, width, height])

  const beginScatter = (frame: DOMRect) => {
    if (!enabled || !interactive || voice || active.current) return
    active.current = true; lastGesture.current = performance.now(); cancelTension();release(); releaseStretch()
    setScatter({ id:++generation.current,x: frame.left, y: frame.top, width, height, size, stageWidth,stageHeight,seeds: makeOrbScatterSeeds(HERO_POINTS.length) })
  }
  const spread = (frame: DOMRect) => {
    if (pointers.current.size !== 2) { pinch.current = null; releaseStretch(); return false }
    rocking.current = null
    tap.current = null
    release()
    const [a, b] = Array.from(pointers.current.values())
    const dx=b.x-a.x,dy=b.y-a.y,distance=Math.hypot(dx,dy)
    if (pinch.current === null) {pinch.current = distance;cancelTension()}
    const progress=orbPinchProgress(pinch.current,distance,size)
    pull(dx,dy,progress)
    if(progress>=1)beginScatter(frame)
    return true
  }
  const pointer = ({ currentTarget, nativeEvent }: PointerEvent, down: boolean) => {
    if (!enabled || !interactive || voice || active.current) return
    const node = currentTarget as unknown as HTMLElement, frame = node.getBoundingClientRect()
    if (!down && !pointers.current.has(nativeEvent.pointerId)) return
    if (down) node.setPointerCapture?.(nativeEvent.pointerId)
    pointers.current.set(nativeEvent.pointerId, { x: nativeEvent.clientX, y: nativeEvent.clientY })
    if (spread(frame)) return
    const x = nativeEvent.clientX - frame.left, y = nativeEvent.clientY - frame.top, now = performance.now()
    if (down) { tap.current = { x, y, at: now, moved: false }; hold(x, y); rocking.current = { x, y, dx: 0, dy: 0, reversals: 0, at: now }; return }
    move(x, y)
    if (tap.current && Math.hypot(x - tap.current.x, y - tap.current.y) > 12) tap.current.moved = true
    const prev = rocking.current
    if (!prev) return
    const dx = x - prev.x, dy = y - prev.y
    if (Math.hypot(dx, dy) < Math.max(7, size * .022)) return
    const changed = dx * prev.dx + dy * prev.dy < -Math.hypot(dx, dy) * Math.hypot(prev.dx, prev.dy) * .45
    const reversals = now - prev.at > 520 ? 0 : prev.reversals + Number(changed)
    rocking.current = { x, y, dx, dy, reversals, at: now }
    if (reversals >= 2 && now - lastRock.current > 380) { lastRock.current = now; lastGesture.current = now; rocking.current.reversals = 0; rock() }
  }
  const up = ({ nativeEvent }: PointerEvent, cancelled = false) => {
    pointers.current.delete(nativeEvent.pointerId)
    if (pointers.current.size < 2) {pinch.current = null;releaseStretch()}
    if (cancelled) {cancelTension();tap.current = null;if(active.current)setScatter(old=>old?{...old,interrupted:true}:old)}
    if (!pointers.current.size) {
      const start = tap.current, now = performance.now()
      tap.current = null; rocking.current = null; release();releaseStretch()
      if (start && !start.moved && now - start.at <= 450 && !active.current && now - lastGesture.current > 500) react()
      lastPointerUp.current = now // Pressable's later click must not trigger a second pulse.
    }
  }
  const canInteract=interactive&&!voice
  return (
    <View pointerEvents="box-none" onLayout={refreshGeometry} style={{ width: stageWidth, height: stageHeight, overflow: 'visible', zIndex: scatter ? 10 : 0 }}>
      <canvas ref={canvas} aria-hidden="true" style={{ position: 'absolute', pointerEvents: 'none', width: worldCanvas?width:stageWidth, height: worldCanvas?height:stageHeight }} />
      <Pressable testID={voice ? 'timi-voice-sphere-' + mode : 'timi-hero-sphere'}
        disabled={!canInteract} pointerEvents={canInteract ? 'auto' : 'none'} accessible={canInteract} accessibilityRole={canInteract ? 'button' : undefined}
        accessibilityLabel={canInteract ? 'Сфера Тими' : undefined}
        onPointerDown={(event) => pointer(event, true)} onPointerMove={(event) => pointer(event, false)}
        onPointerUp={(event) => up(event)} onPointerCancel={(event) => up(event, true)}
        onPress={() => { if (!active.current && performance.now() - lastPointerUp.current > 500 && performance.now() - lastGesture.current > 500) react() }}
        style={[StyleSheet.absoluteFill, { touchAction: 'none' } as ViewStyle]} />
    </View>
  )
}
