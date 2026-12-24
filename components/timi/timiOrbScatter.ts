import { HERO_POINTS, ORB_REST_STRETCH, projectHeroPoint, type OrbStretch } from './timiOrbGeometry'
import type { OrbElasticPose } from './timiOrbTension'

// One stateful, continuous particle trajectory per original sphere point.
// This simulation is shared by the native UI-thread renderer and the visual web fallback.
export const ORB_SCATTER_SECONDS = 3
export const ORB_RETURN_SECONDS = 1.2
export const ORB_TOTAL_SECONDS = ORB_SCATTER_SECONDS + ORB_RETURN_SECONDS
export const ORB_INTERRUPTED_RETURN_SECONDS = .9
export const PARTICLE_STRIDE = 8 // x, y, vx, vy, lastTargetX, lastTargetY, radius, depthLayer
export const TARGET_STRIDE = 4 // x, y, radius, depthLayer

export type OrbScatterSeed = { angle: number; speed: number; phase: number; wobble: number; frequency: number }
export function makeOrbScatterSeeds(count: number): OrbScatterSeed[] {
  return Array.from({ length: count }, () => ({
    angle: Math.random() * Math.PI * 2,
    speed: 155 + Math.random() * 285,
    phase: Math.random() * Math.PI * 2,
    wobble: 32 + Math.random() * 72,
    frequency: 1.7 + Math.random() * 2.4,
  }))
}

function clamp(value: number, min: number, max: number) {
  'worklet'
  return Math.min(max, Math.max(min, value))
}
function smooth(value: number) {
  'worklet'
  const t = clamp(value, 0, 1)
  return t * t * (3 - 2 * t)
}

/** A launch keeps exactly the real rendered particle centres, sizes, and depths. */
export function launchOrbParticles(targets: number[], originX: number, originY: number, seeds: OrbScatterSeed[], previous?: number[]) {
  'worklet'
  const result = new Array<number>(seeds.length * PARTICLE_STRIDE)
  for (let i = 0; i < seeds.length; i++) {
    const a = i * TARGET_STRIDE, b = i * PARTICLE_STRIDE
    const x = targets[a], y = targets[a + 1], seed = seeds[i]
    const dx = x - originX, dy = y - originY
    const length = Math.max(12, Math.hypot(dx, dy))
    const velocityX = previous ? clamp((x - previous[a]) * 60, -125, 125) : 0
    const velocityY = previous ? clamp((y - previous[a + 1]) * 60, -125, 125) : 0
    // Radial impulse coherently breaks the sphere apart; tangential motion differs for every point.
    result[b] = x; result[b + 1] = y
    result[b + 2] = velocityX + seed.speed * (dx / length * 0.73 + Math.cos(seed.angle) * 0.64)
    result[b + 3] = velocityY + seed.speed * (dy / length * 0.73 + Math.sin(seed.angle) * 0.64)
    result[b + 4] = x; result[b + 5] = y
    result[b + 6] = targets[a + 2]; result[b + 7] = targets[a + 3]
  }
  return result
}

/** A changed viewport rescales the existing positions and velocity, not the identity/order of the dots. */
export function resizeOrbParticles(state: number[], oldWidth: number, oldHeight: number, width: number, height: number) {
  'worklet'
  if (oldWidth === width && oldHeight === height) return state
  const sx = width / Math.max(1, oldWidth), sy = height / Math.max(1, oldHeight)
  const next = state.slice(), radiusScale = Math.min(sx,sy)
  for(let i=0;i<state.length;i+=PARTICLE_STRIDE) {
    next[i]*=sx; next[i+1]*=sy;next[i+2]*=sx;next[i+3]*=sy;next[i+4]*=sx;next[i+5]*=sy;next[i+6]*=radiusScale
  }
  return next
}

export type OrbObstacle = { x:number; y:number; width:number; height:number; radius:number; kind?:'header'|'composer' }
export type OrbContact = { x:number; y:number; strength:number; at:number; point:number; depth:number }
export type OrbCollisionStats = { count:number; peak:number; contacts?:OrbContact[] }
export const ORB_CONTACT_LIFETIME = .18
export const ORB_IMPACT_INTERVAL = .12
const CONTACT_LIMIT = 32
function recordOrbImpact(stats:OrbCollisionStats|undefined,speed:number,x:number,y:number,at:number,point:number,depth:number){
  'worklet'
  if(!stats||speed<=18)return
  stats.count++;stats.peak=Math.max(stats.peak,speed)
  if(!stats.contacts)return
  const strength=clamp(speed/280,.12,1)
  const contact={x,y,strength,at,point,depth}
  if(stats.contacts.length<CONTACT_LIMIT)stats.contacts.push(contact)
  else {
    let weakest=0
    for(let i=1;i<stats.contacts.length;i++)if(stats.contacts[i].strength<stats.contacts[weakest].strength)weakest=i
    if(strength>stats.contacts[weakest].strength)stats.contacts[weakest]=contact
  }
}
export function shouldPulseOrbImpact(stats:OrbCollisionStats,elapsed:number,last:number,returnAt:number){
  'worklet'
  return elapsed<returnAt&&elapsed-last>=ORB_IMPACT_INTERVAL&&stats.count>0&&stats.peak>=55
}
export function recentOrbContacts(previous:OrbContact[],next:OrbContact[],elapsed:number){
  'worklet'
  return [...previous.filter(hit=>elapsed-hit.at<ORB_CONTACT_LIFETIME),...next].slice(-CONTACT_LIMIT)
}
export function contactGlowStrength(hit:OrbContact,elapsed:number){
  'worklet'
  return hit.strength*Math.pow(clamp(1-(elapsed-hit.at)/ORB_CONTACT_LIFETIME,0,1),2)
}
/** Circle against the measured rounded surface (Minkowski expansion).
 * Preserve tangential inertia; reflect only the inward normal velocity. */
export function bounceOrbObstacle(x:number,y:number,vx:number,vy:number,r:number,ob:OrbObstacle,width:number,height:number){
  'worklet'
  const extra=Math.max(1,r+.5),corner=Math.max(0,Math.min(ob.radius,ob.width/2,ob.height/2))
  const left=ob.x+corner,right=ob.x+ob.width-corner,top=ob.y+corner,bottom=ob.y+ob.height-corner
  const cx=clamp(x,left,right),cy=clamp(y,top,bottom)
  const dx=x-cx,dy=y-cy,d=Math.hypot(dx,dy),boundary=corner+extra
  if(d>=boundary)return null
  let nx=0,ny=0,px=x,py=y
  if(d>1e-6){
    nx=dx/d;ny=dy/d;px=cx+nx*(boundary+.05);py=cy+ny*(boundary+.05)
  }
  // An animated panel may move over a particle. Eject through the closest
  // reachable face, never through an edge outside the device viewport.
  if(d<=1e-6||px<extra||px>width-extra||py<extra||py>height-extra){
    const faces=[
      {x:ob.x-extra-.05,y,nx:-1,ny:0},{x:ob.x+ob.width+extra+.05,y,nx:1,ny:0},
      {x,y:ob.y-extra-.05,nx:0,ny:-1},{x,y:ob.y+ob.height+extra+.05,nx:0,ny:1},
    ]
    let best=Infinity
    for(const face of faces){
      if(face.x<extra||face.x>width-extra||face.y<extra||face.y>height-extra)continue
      const distance=(face.x-x)**2+(face.y-y)**2
      if(distance<best){best=distance;px=face.x;py=face.y;nx=face.nx;ny=face.ny}
    }
    if(!Number.isFinite(best))return null
  }
  const inward=vx*nx+vy*ny
  const impulse=inward<0?1.82*inward:0
  return {x:px,y:py,vx:vx-impulse*nx,vy:vy-impulse*ny,impact:Math.max(0,-inward),contactX:px-nx*(extra+.05),contactY:py-ny*(extra+.05)}
}

/** Semi-implicit integration with <=1/120s substeps. Collision restitution preserves inertia. */
export function stepOrbParticles(previous: number[], targets: number[], seeds: OrbScatterSeed[], width: number, height: number, elapsed: number, dt: number, returnAt = ORB_SCATTER_SECONDS, endAt = ORB_TOTAL_SECONDS, obstacles:readonly OrbObstacle[] = [], impacts?:OrbCollisionStats) {
  'worklet'
  if (dt <= 0) return previous
  const particles = previous.slice()
  const steps = Math.max(1, Math.ceil(dt * 120))
  const h = dt / steps
  for (let i = 0; i < seeds.length; i++) {
    const a = i * TARGET_STRIDE, b = i * PARTICLE_STRIDE, seed = seeds[i]
    let x = particles[b], y = particles[b + 1], vx = particles[b + 2], vy = particles[b + 3]
    let r = particles[b + 6], layer = particles[b + 7]
    const tx = targets[a], ty = targets[a + 1]
    const prevX = particles[b + 4], prevY = particles[b + 5]
    const tvx = clamp((tx - prevX) / dt, -260, 260), tvy = clamp((ty - prevY) / dt, -260, 260)
    for (let sub = 0; sub < steps; sub++) {
      const t = elapsed - dt + (sub + 1) * h
      const gatheringDelay = (Math.sin(seed.phase) + 1) * .055
      const returning = smooth((t - returnAt - gatheringDelay * Math.min(1, (endAt-returnAt)/ORB_RETURN_SECONDS)) / 0.22)
      // Slowly changing acceleration produces genuine curved, independent flight paths.
      const turbulenceX = seed.wobble * (Math.cos(seed.phase + t * seed.frequency) + 0.42 * Math.sin(y * .025 + t * 1.7))
      const turbulenceY = seed.wobble * (Math.sin(seed.phase + t * seed.frequency * .84) + 0.42 * Math.cos(x * .018 - t * 1.4))
      const aimX = prevX + (tx - prevX) * (sub + 1) / steps
      const aimY = prevY + (ty - prevY) * (sub + 1) / steps
      // Critically damped relative spring: target and its velocity are both live, no stationary end-point interpolation.
      const omega = endAt-returnAt < ORB_RETURN_SECONDS ? 14 : 10.5
      const ax = (turbulenceX - vx * .23) * (1 - returning) + (omega * omega * (aimX - x) - 2 * omega * (vx - tvx)) * returning
      const ay = (turbulenceY - vy * .23) * (1 - returning) + (omega * omega * (aimY - y) - 2 * omega * (vy - tvy)) * returning
      vx += ax * h; vy += ay * h
      x += vx * h; y += vy * h
      const inset = Math.max(1, r + .5), right = Math.max(inset, width - inset), bottom = Math.max(inset, height - inset)
      // Reflect the overrun rather than clamping the point at the wall. The other axis keeps its momentum.
      if (x < inset) { recordOrbImpact(impacts,-vx,0,clamp(y,0,height),t,i,layer); x = clamp(2 * inset - x, inset, right); vx = Math.abs(vx) * .79; vy *= .97 }
      else if (x > right) { recordOrbImpact(impacts,vx,width,clamp(y,0,height),t,i,layer); x = clamp(2 * right - x, inset, right); vx = -Math.abs(vx) * .79; vy *= .97 }
      if (y < inset) { recordOrbImpact(impacts,-vy,clamp(x,0,width),0,t,i,layer); y = clamp(2 * inset - y, inset, bottom); vy = Math.abs(vy) * .79; vx *= .97 }
      else if (y > bottom) { recordOrbImpact(impacts,vy,clamp(x,0,width),height,t,i,layer); y = clamp(2 * bottom - y, inset, bottom); vy = -Math.abs(vy) * .79; vx *= .97 }
      for(const obstacle of obstacles){
        // Fast broad phase: only dots near an actual island need collision math.
        const margin=r*1.25+.5
        if(x<obstacle.x-margin||x>obstacle.x+obstacle.width+margin||y<obstacle.y-margin||y>obstacle.y+obstacle.height+margin)continue
        const hit=bounceOrbObstacle(x,y,vx,vy,r*1.25,obstacle,width,height)
        if(hit){recordOrbImpact(impacts,hit.impact,hit.contactX,hit.contactY,t,i,layer);x=hit.x;y=hit.y;vx=hit.vx;vy=hit.vy}
      }
      if (returning > 0) {
        const follow = 1 - Math.exp(-h * 9 * returning)
        r += (targets[a + 2] - r) * follow
        layer += (targets[a + 3] - layer) * follow
      }
    }
    // The spring is already settled near the end. Smoothly close the remaining subpixel error,
    // with zero relative velocity at hand-off; the live sphere can then resume without a pop.
    const settle = smooth((elapsed - (endAt - .23)) / .23)
    particles[b] = x + (tx - x) * settle; particles[b + 1] = y + (ty - y) * settle
    particles[b + 2] = vx + (tvx - vx) * settle; particles[b + 3] = vy + (tvy - vy) * settle
    if(elapsed<endAt)for(const obstacle of obstacles){
      const hit=bounceOrbObstacle(particles[b],particles[b+1],particles[b+2],particles[b+3],r*1.25,obstacle,width,height)
      if(hit){particles[b]=hit.x;particles[b+1]=hit.y;particles[b+2]=hit.vx;particles[b+3]=hit.vy}
    }
    particles[b + 4] = tx; particles[b + 5] = ty
    particles[b + 6] = r + (targets[a + 2] - r) * settle
    particles[b + 7] = layer + (targets[a + 3] - layer) * settle
  }
  return particles
}

/** The visible bounds are derived from the exact 300 projected dots, not
 * the square canvas which contains transparent margins. */
export function orbTargetBounds(dots:number[]){
  'worklet'
  if(!dots.length)return {left:0,right:0,top:0,bottom:0,cx:0,cy:0,width:0,height:0}
  let left=Infinity,right=-Infinity,top=Infinity,bottom=-Infinity
  for(let j=0;j<dots.length;j+=TARGET_STRIDE){const radius=dots[j+2];left=Math.min(left,dots[j]-radius);right=Math.max(right,dots[j]+radius);top=Math.min(top,dots[j+1]-radius);bottom=Math.max(bottom,dots[j+1]+radius)}
  return {left,right,top,bottom,cx:(left+right)/2,cy:(top+bottom)/2,width:right-left,height:bottom-top}
}

/** Full-stage touch field. The anchor stays at the resting center. */
export type OrbStageAttraction={left:number;top:number;width:number;height:number;edge:{x:number;y:number;amount:number};drag:{x:number;y:number};restY:number;composer?:OrbObstacle;elastic?:OrbElasticPose}

/** Project the measured composer to this canvas coordinate system. */
export function orbComposerObstacle(obstacles:readonly OrbObstacle[],originX:number,originY:number){
  'worklet'
  const ob=obstacles.find(item=>item.kind==='composer')
  return ob ? {...ob,x:ob.x-originX,y:ob.y-originY} : undefined
}

/** First contact along a segment with the rounded composer, inflated by dot radius.
 * Central strips + corner circles form the exact rounded rectangle. */
export function clipOrbComposer(ax:number,ay:number,bx:number,by:number,ob:OrbObstacle,extra:number){
  'worklet'
  const dx=bx-ax,dy=by-ay,c=Math.max(0,Math.min(ob.radius,ob.width/2,ob.height/2)),r=c+extra
  const l=ob.x,t=ob.y,w=ob.width,h=ob.height
  if(Math.max(ax,bx)<l-extra||Math.min(ax,bx)>l+w+extra||Math.max(ay,by)<t-extra||Math.min(ay,by)>t+h+extra)return 1
  let first=1
  const rect=(left:number,top:number,right:number,bottom:number)=>{
    let enter=0,exit=1
    if(Math.abs(dx)<1e-8){if(ax<left||ax>right)return}else{const a=(left-ax)/dx,b=(right-ax)/dx;enter=Math.max(enter,Math.min(a,b));exit=Math.min(exit,Math.max(a,b))}
    if(Math.abs(dy)<1e-8){if(ay<top||ay>bottom)return}else{const a=(top-ay)/dy,b=(bottom-ay)/dy;enter=Math.max(enter,Math.min(a,b));exit=Math.min(exit,Math.max(a,b))}
    if(enter<=exit)first=Math.min(first,enter)
  }
  rect(l+c,t-extra,l+w-c,t+h+extra);rect(l-extra,t+c,l+w+extra,t+h-c)
  const length=dx*dx+dy*dy
  if(length>1e-8)for(const x of [l+c,l+w-c])for(const y of [t+c,t+h-c]){
    const ox=ax-x,oy=ay-y,projection=ox*dx+oy*dy,k=ox*ox+oy*oy-r*r,disc=projection*projection-length*k
    if(k<=0){first=0;continue}
    if(disc>=0){const u=(-projection-Math.sqrt(disc))/length;if(u>=0&&u<=1)first=Math.min(first,u)}
  }
  return first
}

/** Only actual dot contacts; no edge attraction background or full-panel lighting. */
export function orbMeshContacts(dots:number[],stage:OrbStageAttraction,pressure:number){
  'worklet'
  const out:OrbContact[]=[]
  if(pressure<.05)return out
  const {left,top,width,height,composer}=stage
  for(let i=0;i<dots.length;i+=TARGET_STRIDE){
    const x=dots[i],y=dots[i+1],r=dots[i+2]
    const gaps=[x-left,width+left-x,y-top,height+top-y]
    const gap=Math.min(...gaps)
    if(gap-r<=.6){out.push({x:gap===gaps[0]?left:gap===gaps[1]?left+width:x,y:gap===gaps[2]?top:gap===gaps[3]?top+height:y,strength:pressure*.6,at:0,point:i/TARGET_STRIDE,depth:dots[i+3]})}
    if(composer){
      const c=Math.min(composer.radius,composer.width/2,composer.height/2),cx=clamp(x,composer.x+c,composer.x+composer.width-c),cy=clamp(y,composer.y+c,composer.y+composer.height-c)
      const dx=x-cx,dy=y-cy,d=Math.hypot(dx,dy)
      if(d>0&&Math.abs(d-c-r)<=.7)out.push({x:cx+dx*c/d,y:cy+dy*c/d,strength:pressure*.6,at:0,point:i/TARGET_STRIDE,depth:dots[i+3]})
    }
    if(out.length>=CONTACT_LIMIT)break
  }
  return out
}
/** Elastic surface deformation: only the facing hemisphere extends. The
 * opposite hemisphere and core remain attached to their original coordinates.
 * The deformation is continuous and proportional to the finger displacement. */
export function deformOrbMesh(dots:number[],stage:OrbStageAttraction,cx:number,cy:number,size:number,pressure:number){
  'worklet'
  const strength=clamp(pressure,0,1)
  if(strength<=.0001||!dots.length)return dots
  const {left,top,width,height,edge,drag}=stage,right=left+width,bottom=top+height
  const rest=clamp(stage.restY,0,1)
  // Map normalized gesture travel around the actual anchor. This preserves
  // the center on tall/short stages even when the layout clamps the restY.
  const coordinate=(v:number,mid:number,origin:number,low:number,high:number)=>{
    const bounded=clamp(v,0,1)
    return bounded<=mid?origin-(origin-low)*(mid-bounded)/Math.max(.0001,mid):origin+(high-origin)*(bounded-mid)/Math.max(.0001,1-mid)
  }
  const pullX=coordinate(drag.x,.5,cx,left,right)
  const pullY=coordinate(drag.y,rest,cy,top,bottom)
  // A soft edge snap stretches the leading dots to the true viewport border.
  // It never moves the sphere layout or the opposite hemisphere.
  const snap=clamp(edge.amount,0,1)**2
  let tx=pullX+(left+edge.x*width-pullX)*snap
  let ty=pullY+(top+edge.y*height-pullY)*snap
  if(stage.composer){
    const stop=clipOrbComposer(cx,cy,tx,ty,stage.composer,0)
    tx=cx+(tx-cx)*stop;ty=cy+(ty-cy)*stop
  }
  const dx=tx-cx,dy=ty-cy,distance=Math.hypot(dx,dy)
  if(distance<.5)return dots
  const ux=dx/distance,uy=dy/distance,rx=-uy,ry=ux
  let front=0
  for(let j=0;j<dots.length;j+=TARGET_STRIDE)front=Math.max(front,(dots[j]-cx)*ux+(dots[j+1]-cy)*uy)
  if(front<=.5)return dots
  const distanceWeight=smooth(distance/Math.max(1,size*.32))
  // Even within the sphere, a small touch has some give. Beyond its surface,
  // the leading points can follow the finger all the way to the stage edge.
  const extension=Math.max(distance-front, Math.min(distance*.17,size*.075))*strength*distanceWeight
  if(extension<=.01)return dots
  const taper=clamp(extension/Math.max(1,size*.45),0,1)*.32
  for(let j=0;j<dots.length;j+=TARGET_STRIDE){
    const px=dots[j]-cx,py=dots[j+1]-cy,along=px*ux+py*uy
    if(along<=0)continue
    // Quadratic falloff fixes the equator and makes the leading surface
    // stretch much more than the neighboring dots.
    const influence=Math.pow(clamp(along/front,0,1),2.65)
    const side=px*rx+py*ry,advance=extension*influence,contract=side*taper*influence
    const radius=dots[j+2]
    const x=clamp(dots[j]+ux*advance-rx*contract,left+radius,right-radius)
    const y=clamp(dots[j+1]+uy*advance-ry*contract,top+radius,bottom-radius)
    const stop=stage.composer?clipOrbComposer(dots[j],dots[j+1],x,y,stage.composer,radius):1
    dots[j]+=(x-dots[j])*stop;dots[j+1]+=(y-dots[j+1])*stop
  }
  return dots
}

/** Recoil deforms only the formerly pulled side around its fixed anchor.
 * Signed spring displacement can briefly overshoot inward and rebound; the
 * same measured boundary and dot clearances apply during every frame. */
export function recoilOrbMesh(dots:number[],stage:OrbStageAttraction,cx:number,cy:number,size:number){
  'worklet'
  const elastic=stage.elastic
  if(!elastic||Math.abs(elastic.value)<.0001)return dots
  const ux=elastic.x,uy=elastic.y,amplitude=clamp(elastic.value,-.16,.16)*size
  let front=0
  for(let i=0;i<dots.length;i+=TARGET_STRIDE)front=Math.max(front,(dots[i]-cx)*ux+(dots[i+1]-cy)*uy)
  if(front<=.5)return dots
  const bounded=clamp(amplitude,-front*.24,front*.24)
  for(let i=0;i<dots.length;i+=TARGET_STRIDE){
    const px=dots[i],py=dots[i+1],along=(px-cx)*ux+(py-cy)*uy,r=dots[i+2]
    if(along<=0)continue
    const motion=bounded*Math.pow(clamp(along/front,0,1),2.2)
    const x=clamp(px+ux*motion,stage.left+r,stage.left+stage.width-r)
    const y=clamp(py+uy*motion,stage.top+r,stage.top+stage.height-r)
    const stop=stage.composer?clipOrbComposer(px,py,x,y,stage.composer,r):1
    dots[i]=px+(x-px)*stop;dots[i+1]=py+(y-py)*stop
  }
  return dots
}

export function orbTargets(size: number, x: number, y: number, time: number, burst: number, finger: { x: number; y: number; pressure: number },
  listening: number, thinking: number, speaking: number, word: number, shake: number, connecting = 0, mic = 0, stretch: OrbStretch = ORB_REST_STRETCH, stage?: OrbStageAttraction) {
  'worklet'
  const result = new Array<number>(HERO_POINTS.length * TARGET_STRIDE)
  // A subtle circular pulse keeps intentional rocking tactile without a vertical
  // displacement of the center or individual points.
  const rockScale=1+Math.sin(time*45)*shake*.007
  for (let i = 0; i < HERO_POINTS.length; i++) {
    const point = HERO_POINTS[i], j = i * TARGET_STRIDE
    const dot = projectHeroPoint(point, time, burst, finger.x, finger.y, finger.pressure, listening, thinking, speaking, word, connecting, mic, stretch)
    result[j] = x + (.5+(dot.x-.5)*rockScale)*size
    result[j + 1] = y + (.5+(dot.y-.5)*rockScale)*size
    result[j + 2] = dot.radius * size; result[j + 3] = dot.layer
  }
  if(!stage)return result
  return recoilOrbMesh(deformOrbMesh(result,stage,x+size/2,y+size/2,size,finger.pressure),stage,x+size/2,y+size/2,size)
}
