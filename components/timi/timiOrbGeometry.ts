export type TimiVoiceOrbMode = 'idle' | 'connecting' | 'listening' | 'thinking' | 'speaking'

export function timiVoiceOrbMode(input: {
  phase: 'idle' | 'preparing' | 'recording' | 'transcribing'
  speaking: boolean
  playing: boolean
  waiting: boolean
}): TimiVoiceOrbMode {
  if (input.phase === 'preparing') return 'connecting'
  if (input.phase === 'recording') return 'listening'
  if (input.playing) return 'speaking'
  if (input.phase === 'transcribing' || input.waiting || input.speaking) return 'thinking'
  return 'idle'
}

/** Labels are driven by actual recorder/player state, never by animation timing. */
export const TIMI_VOICE_CAPTION: Record<Exclude<TimiVoiceOrbMode, 'idle'>, string> = {
  connecting: 'Подключаю микрофон…', listening: 'Слушаю', thinking: 'Думаю', speaking: 'Отвечаю',
}

/** Missing or invalid dBFS samples are silence; never fabricate a microphone response. */
export function latestOrbMeter(samples: readonly number[]) {
  'worklet'
  const value = samples[samples.length - 1]
  return typeof value === 'number' && Number.isFinite(value) ? Math.min(1, Math.max(0, value)) : 0
}

const particleCount = 300
const golden = Math.PI * (3 - Math.sqrt(5))

export const HERO_POINTS = Array.from({ length: particleCount }, (_, index) => {
  const y = 1 - 2 * (index + 0.5) / particleCount
  return { y, ring: Math.sqrt(1 - y * y), angle: index * golden, grain: (index * 13 % 87) / 86 }
})
// Preserve the four original lighting anchors while smoothing depth crossings
// into intermediate shades. Each of the 300 dots is drawn exactly once.
export const HERO_OPACITY = [0.24, 0.39, 0.65, 0.92] as const
const DEPTH_STEPS = 4
export const HERO_LAYER_COUNT = 3 * DEPTH_STEPS + 1
export const HERO_LAYER_IDS = Array.from({ length: HERO_LAYER_COUNT }, (_, i) => i)
export function orbDepthLayer(depth: number) {
  'worklet'
  return Math.max(0, Math.min(HERO_LAYER_COUNT - 1, Math.round(depth * DEPTH_STEPS)))
}
export function orbLayerOpacity(index: number) {
  'worklet'
  const depth = Math.max(0,Math.min(3,index / DEPTH_STEPS))
  const lower = Math.floor(depth), upper = Math.min(3,lower+1)
  return HERO_OPACITY[lower] + (HERO_OPACITY[upper]-HERO_OPACITY[lower]) * (depth-lower)
}
export function orbLayerMix(index: number) {
  'worklet'
  const depth = Math.max(0, Math.min(3, index / DEPTH_STEPS))
  return { low: Math.floor(depth), high: Math.min(3, Math.ceil(depth)), amount: depth-Math.floor(depth) }
}
/** Preserve the original outward-scatter threshold, use a separate inward
 * compression range proportional to how far apart the two touches began. */
export function orbPinchProgress(start:number,current:number,size:number){
  const delta=current-start
  return delta>=0?delta/Math.max(22,size*.075):Math.max(-1,delta/Math.max(22,start*.55))
}

/** A pinch axis and its negative describe the same mesh deformation. Keep
 * the orientation continuous if touches swap order or briefly coincide. */
export function orbPinchAxis(dx:number,dy:number,previous:OrbStretch){
  const length=Math.hypot(dx,dy)
  if(length<.001)return {x:previous.x,y:previous.y}
  const x=dx/length,y=dy/length,sign=x*previous.x+y*previous.y<0?-1:1
  return {x:x*sign,y:y*sign}
}

/** Tagged contacts use the exact graph ink; neutral contacts resolve to the
 * same depth-color layer as the original point. */
export function orbContactColorBucket(point:number,depth:number,pointGroup:readonly number[],groupCount:number){
  'worklet'
  const group=pointGroup[point]
  return Number.isInteger(group)&&group>=0&&group<groupCount?HERO_LAYER_COUNT+group:orbDepthLayer(depth)
}

export type OrbFinger = { x: number; y: number; pressure: number }
export type OrbStretch = { x: number; y: number; amount: number }
export const ORB_REST_FINGER = { x: .5, y: .5, pressure: 0 }
export const ORB_REST_STRETCH = { x: 1, y: 0, amount: 0 }
export type OrbDrag = { x:number; y:number }
export const ORB_REST_DRAG = {x:.5,y:.5}
export type OrbPose = { time: number; burst: number; velocity: number; finger: OrbFinger; stretch: OrbStretch; shake: number; drag: OrbDrag }
/** The resting sphere is a fixed anchor. Gesture coordinates never translate
 * the layout or resize the entire cloud; the mesh alone can stretch. */
export function orbDragLayout(size:number,width:number,height:number,_drag:OrbDrag,_pressure:number,voiceWeight=0,restY=.5) {
  'worklet'
  const w=Math.max(1,width),h=Math.max(1,height)
  const visualSize=Math.min(size,w,h),half=visualSize/2
  const rest=Math.max(0,Math.min(1,restY))
  const cx=w/2,cy=Math.max(half,Math.min(h-half,h*rest-18*voiceWeight))
  return {x:cx-half,y:cy-half,size:visualSize,cx,cy}
}
/** A stationary hold or small finger jitter leaves the orb centered.
 * Real drag starts beyond 8pt and fades into the full attraction over 20pt. */
export function orbDragTarget(origin: OrbDrag | null, point: OrbDrag, width: number, height: number, restY=.5): OrbDrag {
  const rest={x:.5,y:Math.max(0,Math.min(1,restY))}
  if (!origin || !Number.isFinite(point.x) || !Number.isFinite(point.y)) return rest
  const dx=point.x-origin.x,dy=point.y-origin.y
  const smoothStep=(v:number)=>{const t=Math.max(0,Math.min(1,v));return t*t*(3-2*t)}
  const weight=smoothStep((Math.hypot(dx,dy)-8)/20)
  // An off-center starting touch must not make a horizontal sweep jump to
  // that unrelated vertical coordinate. Activate each moved axis on its own.
  const xWeight=weight*smoothStep((Math.abs(dx)-4)/12),yWeight=weight*smoothStep((Math.abs(dy)-4)/12)
  const bound = (value: number, extent: number) => Math.min(1, Math.max(0, value / Math.max(1,extent)))
  return {x:.5 + (bound(point.x,width)-.5)*xWeight, y:rest.y + (bound(point.y,height)-rest.y)*yWeight}
}
export function orbEdgeAttraction(width:number,height:number,drag:OrbDrag,pressure:number) {
  'worklet'
  const x=Math.min(1,Math.max(0,drag.x)),y=Math.min(1,Math.max(0,drag.y))
  const w=Math.max(1,width),h=Math.max(1,height)
  const left=x*w,right=(1-x)*w,top=y*h,bottom=(1-y)*h
  const distance=Math.min(left,right,top,bottom)
  const threshold=Math.max(28,Math.min(w,h)*.30),full=Math.min(18,threshold*.35)
  const proximity=Math.max(0,Math.min(1,(threshold-distance)/(threshold-full)))
  const amount=Math.max(0,Math.min(1,pressure))*proximity*proximity*(3-2*proximity)
  // The glow's hot spot belongs on the actual nearest boundary, not behind
  // the delayed sphere center. Near a corner it can spill onto both edges.
  return {x:distance===left?0:distance===right?1:x,y:distance===top?0:distance===bottom?1:y,amount}
}

/** A damped physical oscillator; another tap adds velocity, not a new curve or position. */
export function advanceOrbPulse(value: number, velocity: number, dt: number) {
  'worklet'
  if (dt <= 0) return { value, velocity }
  const decay = 5.5, omega = 10.66
  const cos = Math.cos(omega * dt), sin = Math.sin(omega * dt), e = Math.exp(-decay * dt)
  const a = value, b = (velocity + decay * value)/omega
  const next = e * (a*cos+b*sin)
  const speed = e * (-decay*(a*cos+b*sin)+omega*(-a*sin+b*cos))
  return Math.abs(next) < .0005 && Math.abs(speed) < .006 ? {value:0,velocity:0} : {value:next,velocity:speed}
}
export function kickOrbPulse(value: number, velocity: number) {
  'worklet'
  return Math.min(22,Math.max(0,velocity) + Math.max(0,1.08-value)*20)
}
/** Exact damped spring against the current touch target. No frame-rate-dependent
 * overshooting position animations or interrupt resets. */
export function advanceOrbDrag(value:number,velocity:number,target:number,dt:number) {
  'worklet'
  if(dt<=0)return {value,velocity}
  const decay=14,omega=15
  const a=value-target,b=(velocity+decay*a)/omega
  const cos=Math.cos(omega*dt),sin=Math.sin(omega*dt),e=Math.exp(-decay*dt)
  const next=target+e*(a*cos+b*sin)
  const speed=e*(-decay*(a*cos+b*sin)+omega*(-a*sin+b*cos))
  return Math.abs(next-target)<.00015&&Math.abs(speed)<.002?{value:target,velocity:0}:{value:next,velocity:speed}
}
export function orbApproach(current: number, target: number, dt: number, speed: number) {
  'worklet'
  const next = target + (current-target)*Math.exp(-Math.max(0,dt)*speed)
  return Math.abs(next-target)<.0001 ? target : next
}

export function projectHeroPoint(
  point: (typeof HERO_POINTS)[number], time: number, burst: number,
  fingerX = 0.5, fingerY = 0.5, pressure = 0,
  listening = 0, thinking = 0, speaking = 0, word = 0, connecting = 0, mic = 0, stretch: OrbStretch = ORB_REST_STRETCH,
) {
  'worklet'
  const wave = time * 0.68
  const yBase = point.y
  const syllable = 0.12 + 0.88 * Math.max(0, Math.min(1, word))
  const voiceWave = time * 7.3 - yBase * 5.3
  const meter = Math.min(1, Math.max(0, mic))
  // A traveling latitude band describes setup, not speech. The point count never changes.
  const startupBand = connecting * Math.pow(Math.max(0, Math.cos(yBase * 5.8 - time * 3.2)), 5)
  const spin = time * 0.43 + burst * (0.13 + 0.24 * point.grain)
  const turn = spin + speaking * (0.46 * yBase + 0.24 * Math.sin(voiceWave))
  const tilt = 0.25 + 0.09 * Math.sin(wave) + thinking * 0.17 * Math.cos(time * 1.5)
  const bloom = 0.05 * Math.sin(wave) * Math.cos(point.angle * 5 + wave + yBase * 3)
  const breath = listening * (-0.045 + 0.025 * Math.sin(time * 2.4 - yBase * 2.8) + meter * (0.075 + 0.025 * Math.cos(yBase * 4.5)))
  const ripple = speaking * (0.06 + 0.125 * syllable) * Math.sin(voiceWave + point.angle * 1.1)
  const radial = point.ring * (1 + bloom + breath + ripple - connecting * 0.15 - thinking * 0.095 + startupBand * 0.045 + burst * (0.09 + point.grain * 0.07))
  const bend = speaking * (0.10 + 0.37 * syllable) * Math.sin(voiceWave * 0.74) * (0.42 + 0.58 * point.ring)
  const x = Math.cos(point.angle + turn) * radial + bend
  const z = Math.sin(point.angle + turn) * radial + bend * 0.34
  const y = yBase * (1 + 0.03 * Math.sin(wave + yBase * 4) + listening * (0.025 + meter * 0.035) - connecting * 0.12 - thinking * 0.055 - speaking * syllable * 0.08)
  const projectedY = y * Math.cos(tilt) - z * Math.sin(tilt)
  const depth = z * Math.cos(tilt) + y * Math.sin(tilt)
  const perspective = 2.8 / (2.8 - depth * 0.33)
  const front = Math.max(0, Math.min(1, (depth + 1) / 2))
  const frame = 0.383 * (1 + burst * 0.08) / (1 + speaking * (0.046 + syllable * 0.32))
  const localX = (x * 0.986 - projectedY * 0.165) * perspective * frame
  const localY = (projectedY * 0.986 + x * 0.165) * perspective * frame
  // Two fingers pull along their actual axis before release. This is the
  // very same deformed geometry that launches into the particle simulation.
  const projection = localX * stretch.x + localY * stretch.y
  const amount=Math.max(-1,Math.min(1,stretch.amount))
  const pull = (amount<0?.42:.18) * amount * projection
  // Inward pinch compresses along the actual finger axis; the perpendicular
  // mesh gains a little volume instead of shrinking the whole layout.
  const cross=-Math.min(0,amount)*.07
  const px = .5 + localX + stretch.x * pull + (localX-stretch.x*projection)*cross
  const py = .5 + localY + stretch.y * pull + (localY-stretch.y*projection)*cross
  const dx = px - fingerX
  const dy = py - fingerY
  const local = pressure * Math.exp(-7 * (dx * dx + dy * dy))
  // Touch only changes local dot emphasis. Screen-space mesh deformation
  // is applied after projection, around the fixed resting anchor.
  const contained = (value: number) => Math.min(.985, Math.max(.015, value))
  return {
    x: contained(px),
    y: contained(py),
    radius: (0.00155 + front * 0.0028 + point.grain * 0.0007 + speaking * syllable * front * 0.0007 + startupBand * 0.00085 + listening * meter * front * 0.00042) * (1 + Math.max(0, burst) * .23 + local * .18),
    layer: Math.max(0, Math.min(3, front * 4 - .5)),
  }
}

export function sphereVoiceActivity(mode: TimiVoiceOrbMode) {
  return {
    connecting: Number(mode === 'connecting'),
    listening: Number(mode === 'listening'),
    thinking: Number(mode === 'thinking'),
    speaking: Number(mode === 'speaking'),
  }
}
