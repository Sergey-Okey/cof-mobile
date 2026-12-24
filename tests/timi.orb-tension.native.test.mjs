import assert from 'node:assert/strict'
import test from 'node:test'
import { registerHooks } from 'node:module'
import { readFileSync } from 'node:fs'

const hooks=registerHooks({resolve(specifier,context,next){try{return next(specifier,context)}catch(error){if(error.code!=='ERR_MODULE_NOT_FOUND'||!specifier.startsWith('./')||/\.[a-z]+$/i.test(specifier))throw error;return next(specifier+'.ts',context)}}})
const {advanceOrbTension,ORB_TENSION_REST}=await import('../components/timi/timiOrbTension.ts')
const {orbTargets,TARGET_STRIDE}=await import('../components/timi/timiOrbScatter.ts')
hooks.deregister()
const step=(state,held,dragX,dragY=.5,dt=1/60)=>advanceOrbTension(state,{held,dragX,dragY,width:390,height:844,size:330,restY:.5,dt})

test('idle and weak touch cannot produce simulated strain or release events',()=>{
 for(const held of [false,true]){let state=ORB_TENSION_REST;for(let i=0;i<240;i++){const next=step(state,held,.53);assert.equal(next.event,null);state=next.state}assert.equal(state.value,0)}
})

test('actual loading causes bounded slips, release and precisely one settled event with original strength',()=>{
 let state=ORB_TENSION_REST,events=[]
 for(let i=0;i<120;i++){const next=step(state,true,.99);state=next.state;if(next.event)events.push(next.event);assert.ok(Math.abs(state.value)<.16)}
 assert.ok(events.some(event=>event.kind==='strain'));assert.ok(events.every(event=>event.kind==='strain'))
 const released=step(state,false,.5);assert.equal(released.event?.kind,'release');const strength=released.event.strength;state=released.state;events=[]
 let min=0,max=0
 for(let i=0;i<180;i++){const next=step(state,false,.5);state=next.state;min=Math.min(min,state.value);max=Math.max(max,state.value);if(next.event)events.push(next.event)}
 assert.ok(min<-.02&&max>.005);assert.equal(state.value,0);assert.deepEqual(events,[{kind:'settled',strength}])
})

test('elastic recoil preserves 300 identities, fixed opposite side and measured bounds',()=>{
 const w=390,h=640,size=300,stage={left:0,top:0,width:w,height:h,restY:.5,edge:{x:.5,y:.5,amount:0},drag:{x:.5,y:.5},elastic:{x:1,y:0,value:-.1}}
 const base=orbTargets(size,(w-size)/2,(h-size)/2,2,0,{x:.5,y:.5,pressure:0},0,0,0,0,0)
 const recoil=orbTargets(size,(w-size)/2,(h-size)/2,2,0,{x:.5,y:.5,pressure:0},0,0,0,0,0,0,0,undefined,stage)
 assert.equal(recoil.length,base.length)
 let changed=0
 for(let j=0;j<base.length;j+=TARGET_STRIDE){assert.equal(recoil[j+1],base[j+1]);assert.equal(recoil[j+2],base[j+2]);if(base[j]<=w/2)assert.equal(recoil[j],base[j]);else {assert.ok(recoil[j]<=base[j]);if(recoil[j]<base[j])changed++}}
 assert.ok(changed>50)
 const hook=readFileSync(new URL('../components/timi/timiHeroMotion.ts',import.meta.url),'utf8')
 assert.match(hook,/if\(recoil.event&&interactive&&mode==='idle'\)runOnJS\(orbTensionFeedback\)\(recoil.event.kind,recoil.event.strength,Date.now\(\)\)/)
})
