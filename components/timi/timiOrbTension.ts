import { advanceOrbPulse } from './timiOrbGeometry'

export type OrbElasticPose = { x:number; y:number; value:number }
export type OrbTensionKind = 'strain'|'release'|'settled'
export type OrbTensionState = OrbElasticPose & { velocity:number; stress:number; load:number; held:boolean; releaseStrength:number }
export const ORB_TENSION_REST:OrbTensionState={x:1,y:0,value:0,velocity:0,stress:0,load:0,held:false,releaseStrength:0}
const clamp=(value:number,min:number,max:number)=>{ 'worklet'; return Math.max(min,Math.min(max,value)) }

/** A loaded stick-slip spring. Stress can accumulate only while a real drag
 * pulls beyond the sphere's soft surface. A slip releases accumulated energy;
 * neither an idle tick nor an arbitrary timer can invent an impact. */
export function advanceOrbTension(previous:OrbTensionState,{held,dragX,dragY,width,height,size,restY,dt}: {held:boolean;dragX:number;dragY:number;width:number;height:number;size:number;restY:number;dt:number}) {
  'worklet'
  if(dt<=0)return {state:previous,event:null as null|{kind:OrbTensionKind;strength:number}}
  const dx=(dragX-.5)*width,dy=(dragY-restY)*height,distance=Math.hypot(dx,dy)
  const load=held?clamp((distance-size*.25)/Math.max(1,size*.48),0,1):0
  let x=previous.x,y=previous.y,stress=previous.stress,velocity=previous.velocity,releaseStrength=previous.releaseStrength
  let event:null|{kind:OrbTensionKind;strength:number}=null
  if(held){
    releaseStrength=0
    if(distance>size*.15){x=dx/distance;y=dy/distance}
    stress=clamp(stress+Math.max(0,load-previous.load)*.65+dt*(load*load*1.15-(1-load)*.45),0,1)
    if(stress>=.82&&load>.55&&Math.abs(previous.value)<.026){
      velocity-=.72*load;stress*=.16;event={kind:'strain',strength:load}
    }
  }else{
    stress=0
    if(previous.held&&previous.load>.25){
      releaseStrength=previous.load;velocity-=1.85*releaseStrength;event={kind:'release',strength:releaseStrength}
    }
  }
  const motion=advanceOrbPulse(previous.value,velocity,dt)
  if(!held&&releaseStrength>0&&motion.value===0&&motion.velocity===0){event={kind:'settled',strength:releaseStrength};releaseStrength=0}
  return {state:{x,y,value:motion.value,velocity:motion.velocity,stress,load,held,releaseStrength},event}
}
