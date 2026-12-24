import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import ts from 'typescript'
import test from 'node:test'
import { HERO_POINTS, projectHeroPoint, sphereVoiceActivity, timiVoiceOrbMode, latestOrbMeter, TIMI_VOICE_CAPTION, advanceOrbPulse, kickOrbPulse, advanceOrbDrag, orbApproach, orbDragLayout, orbDragTarget, orbEdgeAttraction, orbDepthLayer, orbLayerOpacity, HERO_LAYER_COUNT, orbPinchProgress, orbPinchAxis, orbContactColorBucket } from '../components/timi/timiOrbGeometry.ts'

test('шар отличает слушание, ожидание модели и реальное начало озвучивания', () => {
  const idle = { phase: 'idle', speaking: false, playing: false, waiting: false }
  assert.equal(timiVoiceOrbMode(idle), 'idle')
  assert.equal(timiVoiceOrbMode({ ...idle, phase: 'preparing' }), 'connecting')
  assert.equal(timiVoiceOrbMode({ ...idle, phase: 'recording' }), 'listening')
  assert.equal(timiVoiceOrbMode({ ...idle, phase: 'transcribing' }), 'thinking')
  assert.equal(timiVoiceOrbMode({ ...idle, waiting: true }), 'thinking')
  assert.equal(timiVoiceOrbMode({ ...idle, speaking: true }), 'thinking')
  assert.equal(timiVoiceOrbMode({ ...idle, speaking: true, playing: true }), 'speaking')
})

test('деформация речи неоднородна по широте и меняется с импульсом слова', () => {
  const displacement = point => {
    const quiet = projectHeroPoint(point, 3.2, 0, .5, .5, 0, 0, 0, 1, 0)
    const word = projectHeroPoint(point, 3.2, 0, .5, .5, 0, 0, 0, 1, 1)
    return word.x - quiet.x
  }
  const spans = [-0.75, -0.25, 0.25, 0.75].map(y => {
    const dots = HERO_POINTS.filter(p => Math.abs(p.y - y) < 0.15)
    return dots.reduce((sum, point) => sum + displacement(point), 0) / dots.length
  })
  assert.ok(Math.max(...spans) > 0.025)
  assert.ok(Math.min(...spans) < -0.025)
})

test('точки не обрезаются в кадре при дыхании, ожидании и изгибах речи', () => {
  for (const mode of ['idle', 'connecting', 'listening', 'thinking', 'speaking']) {
    const v = sphereVoiceActivity(mode)
    for (let frame = 0; frame < 120; frame++) {
      for (const word of [0, 0.4, 1]) {
        for (const point of HERO_POINTS) {
          const dot = projectHeroPoint(point, frame / 10, 0, .5, .5, 0, v.listening, v.thinking, v.speaking, word, v.connecting, word)
          assert.ok(dot.x - dot.radius >= 0 && dot.x + dot.radius <= 1, mode + ' x ' + dot.x)
          assert.ok(dot.y - dot.radius >= 0 && dot.y + dot.radius <= 1, mode + ' y ' + dot.y)
          assert.ok(dot.radius > 0 && dot.layer >= 0 && dot.layer <= 3)
        }
      }
    }
  }
})

test('tap expands and rebounds; stationary hold leaves all projected centers fixed', () => {
  const shape = (burst, x, y, pressure) => HERO_POINTS.map(p => projectHeroPoint(p, 3.2, burst, x, y, pressure))
  const meanRadius = dots => dots.reduce((sum, p) => sum + Math.hypot(p.x - .5, p.y - .5), 0) / dots.length
  const rest = shape(0, .5, .5, 0)
  assert.ok(meanRadius(shape(1, .5, .5, 0)) > meanRadius(rest) * 1.12)
  assert.ok(meanRadius(shape(-.26, .5, .5, 0)) < meanRadius(rest) * .98)
  for (const [x,y] of [[.5,.5],[.85,.5],[.15,.5],[.5,.85]]) {
    const held=shape(0,x,y,1);
    for(let i=0;i<held.length;i++){
      assert.equal(held[i].x,rest[i].x);
      assert.equal(held[i].y,rest[i].y);
      assert.ok(held[i].radius>=rest[i].radius);
    }
  }
  for (const pressure of [0, .5, 1]) for (const burst of [-.26, 0, 1]) {
    for (const [x, y] of [[0,0],[.5,.5],[1,1],[1,0],[0,1]]) {
      for (const dot of shape(burst, x, y, pressure)) {
        assert.ok(dot.x - dot.radius >= 0 && dot.x + dot.radius <= 1)
        assert.ok(dot.y - dot.radius >= 0 && dot.y + dot.radius <= 1)
      }
    }
  }
})

test('connecting, listening and thinking remain separate silhouettes; meter is never simulated', () => {
  assert.equal(latestOrbMeter([]), 0)
  assert.equal(latestOrbMeter([.9, NaN]), 0)
  assert.equal(latestOrbMeter([.2, 1.4]), 1)
  assert.equal(latestOrbMeter([.8, .3]), .3)
  assert.notEqual(TIMI_VOICE_CAPTION.connecting, TIMI_VOICE_CAPTION.listening)
  const size = (mode, mic) => {
    const v = sphereVoiceActivity(mode)
    return HERO_POINTS.reduce((sum,p) => {const d=projectHeroPoint(p, 3.2, 0, .5, .5, 0, v.listening,v.thinking,v.speaking,0,v.connecting,mic);return sum + Math.hypot(d.x-.5,d.y-.5)},0)/HERO_POINTS.length
  }
  assert.ok(size('connecting', 0) < size('listening', 0)*.91)
  assert.ok(size('thinking', 0) < size('listening', 0)*.96)
  assert.ok(size('listening', 1) > size('listening', 0)*1.045)
  assert.equal(size('idle', 0), size('idle', 1))
  assert.equal(size('connecting', 0), size('connecting', 1))
})

test('intermediate voice state blends preserve all points inside the canvas', () => {
  const modes=['idle','connecting','listening','thinking','speaking']
  for(let i=0;i<modes.length;i++)for(let j=0;j<modes.length;j++) {
    const a=sphereVoiceActivity(modes[i]), b=sphereVoiceActivity(modes[j])
    for (const t of [.2,.5,.8]) for (const time of [0,1.9,4.2,7.6]) {
      const blend=k=>a[k]+(b[k]-a[k])*t
      for (const p of HERO_POINTS) {
        const d=projectHeroPoint(p,time,0,.5,.5,0,blend('listening'),blend('thinking'),blend('speaking'),1,blend('connecting'),1)
        assert.ok(d.x-d.radius>=0&&d.x+d.radius<=1&&d.y-d.radius>=0&&d.y+d.radius<=1)
      }
    }
  }
})

// The production module uses Metro's extensionless import. Resolve that one
// import explicitly for Node's isolated TypeScript logic tests. No app runtime.
const scatterFile = new URL('../components/timi/timiOrbScatter.ts',import.meta.url)
const geometryFile = new URL('../components/timi/timiOrbGeometry.ts',import.meta.url)
const scatterSource = readFileSync(scatterFile,'utf8').replace("'./timiOrbGeometry'",JSON.stringify(geometryFile.href))
const scatterCompiled = ts.transpileModule(scatterSource,{compilerOptions:{module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2022}}).outputText
const {orbTargets,launchOrbParticles,stepOrbParticles,bounceOrbObstacle,shouldPulseOrbImpact,orbComposerObstacle,clipOrbComposer,orbMeshContacts,recentOrbContacts,contactGlowStrength,resizeOrbParticles,PARTICLE_STRIDE,TARGET_STRIDE,ORB_INTERRUPTED_RETURN_SECONDS}=await import('data:text/javascript;base64,'+Buffer.from(scatterCompiled).toString('base64'))

test('tap spring preserves position on repeat and integration is frame-rate independent',()=>{
  const v=kickOrbPulse(0,0),one=advanceOrbPulse(0,v,1/30),half=advanceOrbPulse(0,v,1/60),two=advanceOrbPulse(half.value,half.velocity,1/60)
  assert.ok(Math.abs(one.value-two.value)<1e-10)
  assert.ok(Math.abs(one.velocity-two.velocity)<1e-10)
  let value=0,velocity=v,peak=0
  for(let i=0;i<180;i++){
    if(i===5||i===15){const before=value;velocity=kickOrbPulse(value,velocity);assert.equal(advanceOrbPulse(value,velocity,0).value,before)}
    const next=advanceOrbPulse(value,velocity,1/60);value=next.value;velocity=next.velocity;peak=Math.max(peak,value)
    assert.ok(Number.isFinite(value)&&Math.abs(value)<2)
  }
  assert.ok(peak>.7);assert.equal(value,0);assert.equal(velocity,0)
})

test('full-stage attraction stays bounded at every edge, fades monotonically after release',()=>{
  for(const [w,h] of [[320,530],[390,590],[844,210]])for(const [x,y] of [[0,0],[0,.5],[1,.5],[.5,0],[.5,1],[1,1],[.5,.5]]){
    const size=Math.min(w,h,440),rest=orbDragLayout(size,w,h,{x,y},0);assert.equal(rest.cx,w/2);assert.equal(rest.cy,h/2)
    let last=1,pressure=1
    for(let i=0;i<50;i++){
      const layout=orbDragLayout(size,w,h,{x,y},pressure)
      assert.ok(layout.x>=-1e-9&&layout.y>=-1e-9&&layout.x+layout.size<=w+1e-9&&layout.y+layout.size<=h+1e-9)
      const dots=orbTargets(layout.size,layout.x,layout.y,2.1,0,{x,y,pressure},0,0,0,0,0,0,0,{x:1,y:0,amount:1})
      for(let j=0;j<dots.length;j+=TARGET_STRIDE){assert.ok(dots[j]-dots[j+2]>=0&&dots[j]+dots[j+2]<=w&&dots[j+1]-dots[j+2]>=0&&dots[j+1]+dots[j+2]<=h)}
      const glow=orbEdgeAttraction(w,h,{x,y},pressure);assert.ok(glow.amount<=last+1e-10&&glow.amount>=0);last=glow.amount
      pressure=orbApproach(pressure,0,1/60,8)
    }
    assert.ok(last<.003)
  }
  assert.equal(orbEdgeAttraction(390,590,{x:.5,y:.5},1).amount,0)
  assert.equal(orbEdgeAttraction(390,590,{x:0,y:.5},1).amount,1)
})

test('depth shades retain original color opacity endpoints with smaller per-dot steps',()=>{
  assert.equal(HERO_LAYER_COUNT,13);assert.equal(orbLayerOpacity(0),.24);assert.equal(orbLayerOpacity(HERO_LAYER_COUNT-1),.92)
  for(let i=1;i<HERO_LAYER_COUNT;i++){assert.ok(orbLayerOpacity(i)>=orbLayerOpacity(i-1));assert.ok(orbLayerOpacity(i)-orbLayerOpacity(i-1)<.07)}
  assert.equal(orbDepthLayer(0),0);assert.equal(orbDepthLayer(3),HERO_LAYER_COUNT-1)
})

test('particle launch, viewport resize and interrupted return keep identities and converge to live moving sphere',()=>{
  const target=(x,y,time)=>orbTargets(180,x,y,time,0,{x:.5,y:.5,pressure:0},0,0,0,0,0)
  const first=target(70,170,0),seeds=HERO_POINTS.map((_,i)=>({angle:i*.9,speed:210,phase:i*.7,wobble:42,frequency:2.4}))
  let state=launchOrbParticles(first,160,260,seeds)
  assert.equal(state.length,HERO_POINTS.length*PARTICLE_STRIDE)
  for(let i=0;i<HERO_POINTS.length;i++){const a=i*TARGET_STRIDE,b=i*PARTICLE_STRIDE;assert.equal(state[b],first[a]);assert.equal(state[b+1],first[a+1]);assert.equal(state[b+6],first[a+2]);assert.equal(state[b+7],first[a+3])}
  const dt=1/60;let elapsed=0
  for(let i=0;i<45;i++){elapsed+=dt;state=stepOrbParticles(state,target(70,170,elapsed),seeds,320,530,elapsed,dt)}
  const resized=resizeOrbParticles(state,320,530,844,390),rescale=resizeOrbParticles(resized,844,390,320,530)
  for(let i=0;i<state.length;i++) if(i%PARTICLE_STRIDE!==6)assert.ok(Math.abs(state[i]-rescale[i])<1e-9)
  state=resized;const ret=elapsed,end=ret+ORB_INTERRUPTED_RETURN_SECONDS
  for(let i=0;i<Math.ceil((end-ret)/dt);i++){const next=Math.min(end,elapsed+dt),current=target(280+12*Math.sin(next),90,next);state=stepOrbParticles(state,current,seeds,844,390,next,next-elapsed,ret,end);elapsed=next;assert.ok(state.every(Number.isFinite))}
  const final=target(280+12*Math.sin(end),90,end)
  for(let i=0;i<HERO_POINTS.length;i++){const a=i*TARGET_STRIDE,b=i*PARTICLE_STRIDE;assert.ok(Math.abs(state[b]-final[a])<1e-7);assert.ok(Math.abs(state[b+1]-final[a+1])<1e-7);assert.ok(Math.abs(state[b+6]-final[a+2])<1e-7);assert.ok(Math.abs(state[b+7]-final[a+3])<1e-7)}
})

test('stationary holds and actual finger travel keep the whole sphere layout fixed',()=>{
  const w=390,h=545,origin={x:82,y:323}, size=390
  assert.deepEqual(orbDragTarget(origin,origin,w,h),{x:.5,y:.5})
  assert.deepEqual(orbDragTarget(origin,{x:87,y:325},w,h),{x:.5,y:.5})
  const target=orbDragTarget(origin,{x:1,y:323},w,h)
  assert.ok(target.x<.01)
  const rest=orbDragLayout(size,w,h,{x:.5,y:.5},1), pulled=orbDragLayout(size,w,h,target,1)
  assert.equal(rest.cx,w/2);assert.equal(rest.cy,h/2);assert.equal(rest.size,size)
  assert.deepEqual(pulled,rest)
  assert.ok(orbEdgeAttraction(w,h,target,1).amount>.9)
})

test('edge drag stretches only the facing mesh, with a fixed anchor and unchanged opposite hemisphere',()=>{
  for(const [w,h] of [[320,530],[390,590],[844,210]])for(const [x,y,side] of [[0,.5,'left'],[1,.5,'right'],[.5,0,'top'],[.5,1,'bottom']]){
    const size=Math.min(w,h,440),layout=orbDragLayout(size,w,h,{x,y},1),finger={x,y,pressure:1}
    const rest=orbDragLayout(size,w,h,{x:.5,y:.5},0)
    assert.deepEqual(layout,rest);
    const edge=orbEdgeAttraction(w,h,{x,y},1);assert.equal(edge.amount,1)
    const stage={left:0,top:0,width:w,height:h,edge,drag:{x,y},restY:.5}
    const base=orbTargets(layout.size,layout.x,layout.y,2.1,0,finger,0,0,0,0,0),pulled=orbTargets(layout.size,layout.x,layout.y,2.1,0,finger,0,0,0,0,0,0,0,undefined,stage)
    const extent=(dots)=>{let l=Infinity,r=-Infinity,t=Infinity,b=-Infinity;for(let i=0;i<dots.length;i+=TARGET_STRIDE){const radius=dots[i+2];l=Math.min(l,dots[i]-radius);r=Math.max(r,dots[i]+radius);t=Math.min(t,dots[i+1]-radius);b=Math.max(b,dots[i+1]+radius)}return {left:l,right:r,top:t,bottom:b}}
    const original=extent(base),actual=extent(pulled),target={left:0,right:w,top:0,bottom:h}
    assert.ok(Math.abs(actual[side]-target[side])<1e-6,side+' '+actual[side])
    assert.ok(actual.left>=-1e-6&&actual.top>=-1e-6&&actual.right<=w+1e-6&&actual.bottom<=h+1e-6)
    const opposite={left:'right',right:'left',top:'bottom',bottom:'top'}[side]
    assert.ok(Math.abs(actual[opposite]-original[opposite])<1e-6,'opposite side shifted')
    let fixed=0,moved=0
    const ux=(x-.5)*2,uy=(y-.5)*2
    for(let i=0;i<base.length;i+=TARGET_STRIDE){
      const along=(base[i]-layout.cx)*ux+(base[i+1]-layout.cy)*uy
      if(along<=0){assert.equal(pulled[i],base[i]);assert.equal(pulled[i+1],base[i+1]);fixed++}
      else if(Math.hypot(pulled[i]-base[i],pulled[i+1]-base[i+1])>1)moved++;
      assert.equal(pulled[i+2],base[i+2]);assert.equal(pulled[i+3],base[i+3])
    }
    assert.ok(fixed>=100&&moved>=25,'mesh must bend locally')
    assert.equal(pulled.length,base.length)
  }
})
test('two-finger spread deforms both sides along its axis, without translating the center',()=>{
  const base=HERO_POINTS.map(p=>projectHeroPoint(p,2.4,0));
  for(const [x,y] of [[1,0],[0,1]]){
    const stretched=HERO_POINTS.map(p=>projectHeroPoint(p,2.4,0,.5,.5,0,0,0,0,0,0,0,{x,y,amount:1}));
    let negative=0,positive=0;
    for(let i=0;i<base.length;i++){
      const a=base[i],b=stretched[i],delta=(b.x-a.x)*x+(b.y-a.y)*y,side=(a.x-.5)*x+(a.y-.5)*y;
      assert.ok(delta*side>=-1e-10);
      assert.ok(Math.abs((b.x-a.x)*y-(b.y-a.y)*x)<1e-10);
      if(delta<-.01)negative++;if(delta>.01)positive++;
    }
    assert.ok(negative>40&&positive>40);
  }
})

test('continuous spring keeps the pose on interruption and settles to the original anchor',()=>{
  const one=advanceOrbDrag(.5,0,.91,1/30);
  const a=advanceOrbDrag(.5,0,.91,1/60);
  const b=advanceOrbDrag(a.value,a.velocity,.91,1/60);
  assert.ok(Math.abs(one.value-b.value)<1e-12)
  assert.ok(Math.abs(one.velocity-b.velocity)<1e-12)
  let v=.5,velocity=0;
  for(let i=0;i<60;i++){let p=advanceOrbDrag(v,velocity,1,1/60);v=p.value;velocity=p.velocity}
  assert.ok(Math.abs(v-1)<.002)
  for(let i=0;i<120;i++){let p=advanceOrbDrag(v,velocity,.5,1/60);v=p.value;velocity=p.velocity;assert.ok(Number.isFinite(v))}
  assert.equal(v,.5);assert.equal(velocity,0);
})

test('sphere draws graph threads, not an edge gradient; composer is independent',()=>{
  const native=readFileSync(new URL('../components/timi/TimiHeroSphere.native.tsx',import.meta.url),'utf8')
  const web=readFileSync(new URL('../components/timi/TimiHeroSphere.tsx',import.meta.url),'utf8')
  assert.doesNotMatch(native+web,/OrbDropLayer|orbAttractionDrop|ORB_DROP_|createLinearGradient|BlurMask/)
  assert.match(native,/<Picture picture=\{graphPicture\}/)
  assert.match(native,/paint.setAlphaf\(alpha\*level\*/)
  assert.match(native,/destination.quadTo/)
  assert.match(web,/ctx.quadraticCurveTo/)
  assert.ok(native.includes("graph.pointGroup[i]>=0"))
  assert.ok(web.includes("graph.pointGroup[i]>=0"))
})
test('horizontal/vertical finger travel never moves the fixed layout or creates a perpendicular pull',()=>{
  const horizontal=orbDragTarget({x:120,y:390},{x:1,y:390},390,590)
  assert.ok(horizontal.x<.01);assert.equal(horizontal.y,.5)
  const vertical=orbDragTarget({x:80,y:340},{x:80,y:589},390,590)
  assert.equal(vertical.x,.5);assert.ok(vertical.y>.99)
  for(const d of [horizontal,vertical,{x:1,y:1}]){
    assert.deepEqual(orbDragLayout(390,390,590,d,1),orbDragLayout(390,390,590,{x:.5,y:.5},0))
  }
})

test('full-scene sphere keeps the visible resting center, independent of transparent header and input',()=>{
  const w=390,h=776,header=66,composer=160,rest=(header+(h-header-composer)/2)/h;
  const hold=orbDragTarget({x:120,y:390},{x:120,y:390},w,h,rest);
  assert.equal(hold.y,rest);
  const idle=orbDragLayout(390,w,h,hold,1,0,rest);
  assert.ok(Math.abs(idle.cy-h*rest)<1e-8);
  const horizontal=orbDragTarget({x:120,y:390},{x:1,y:390},w,h,rest);
  assert.equal(horizontal.y,rest);
  assert.ok(Math.abs(orbDragLayout(390,w,h,horizontal,1,0,rest).cy-h*rest)<1e-8);
  for(const y of [0,1]){
    const edge=orbEdgeAttraction(w,h,{x:.5,y},1);
    const layout=orbDragLayout(390,w,h,{x:.5,y},1,0,rest);
    assert.equal(edge.y,y);
    assert.equal(edge.amount,1);
    assert.equal(layout.cy,idle.cy);
    assert.notEqual(edge.y*h,header);
    assert.notEqual(edge.y*h,h-composer);
  }
  const workspace=readFileSync(new URL('../components/timi/TimiWorkspace.tsx',import.meta.url),'utf8');
  assert.match(workspace,/styles.hero, \{ top: 0, bottom: 0, zIndex:/);
  assert.match(workspace,/stageHeight=\{hero.height\} restY=\{restY\}/);
});

test('rounded chrome collision preserves tangent velocity and bounces on the actual curved edge',()=>{
 const ob={x:20,y:20,width:90,height:50,radius:25}
 // Unoccupied transparent corner and gap are not walls.
 assert.equal(bounceOrbObstacle(20,20,1,1,1,ob,390,844),null)
 const top=bounceOrbObstacle(65,19,17,100,2,ob,390,844)
 assert.ok(top.y<18);assert.ok(top.vy<0);assert.equal(top.vx,17)
 const bottom=bounceOrbObstacle(65,71,12,-100,2,ob,390,844)
 assert.ok(bottom.y>72);assert.ok(bottom.vy>0);assert.equal(bottom.vx,12)
 const corner=bounceOrbObstacle(27,30,80,80,2,ob,390,844)
 assert.ok(corner.x<27&&corner.y<30);assert.ok(corner.vx<0&&corner.vy<0)
 const dock={x:0,y:690,width:390,height:154,radius:32}
 const trapped=bounceOrbObstacle(3,815,-10,50,2,dock,390,844)
 assert.ok(trapped.y<690);assert.ok(trapped.x>=2.5)
})
test('all scattered dots remain outside both measured header islands and the moving composer',()=>{
 const W=390,H=844,corner=36
 const islands=[{x:12,y:12,width:84,height:50,radius:25},{x:267,y:12,width:111,height:50,radius:25}]
 const target=t=>orbTargets(320,35,162,t,0,{x:.5,y:.5,pressure:0},0,0,0,0,0)
 const seeds=HERO_POINTS.map((_,i)=>({angle:i*2.399,speed:360,phase:i*.7,wobble:42,frequency:2.4}))
 let state=launchOrbParticles(target(0),195,322,seeds),elapsed=0
 const dt=1/60,end=4.2
 for(let f=0;f<252;f++){
  const next=Math.min(end,elapsed+dt)
  const composer={x:8,y:620+30*Math.sin(next*2),width:374,height:154,radius:corner}
  const obstacles=[...islands,composer]
  state=stepOrbParticles(state,target(next),seeds,W,H,next,next-elapsed,3,end,obstacles);elapsed=next
  for(let i=0;i<300;i++){
   const j=i*PARTICLE_STRIDE,x=state[j],y=state[j+1],r=state[j+6]*1.25
   for(const ob of obstacles){
    const c=ob.radius,dx=Math.max(ob.x+c-x,0,x-(ob.x+ob.width-c)),dy=Math.max(ob.y+c-y,0,y-(ob.y+ob.height-c))
    assert.ok(Math.hypot(dx,dy)>=c+r+.45,'particle '+i+' intersects measured chrome at '+next)
   }
  }
 }
 const final=target(end);for(let i=0;i<300;i++){assert.ok(Math.abs(state[i*PARTICLE_STRIDE]-final[i*TARGET_STRIDE])<1e-6);assert.ok(Math.abs(state[i*PARTICLE_STRIDE+1]-final[i*TARGET_STRIDE+1])<1e-6)}
})

test('haptics require a real impact, are throttled, and stop during return',()=>{
 const empty={count:0,peak:0},weak={count:10,peak:40},strong={count:12,peak:300}
 assert.equal(shouldPulseOrbImpact(empty,1,0,3),false)
 assert.equal(shouldPulseOrbImpact(weak,1,0,3),false)
 assert.equal(shouldPulseOrbImpact(strong,1,.92,3),false)
 assert.equal(shouldPulseOrbImpact(strong,1,.86,3),true)
 assert.equal(shouldPulseOrbImpact(strong,3.01,2.4,3),false)
 const target=[15,35,1,2],state=[15,35,-300,0,15,35,1,2],seed={angle:0,speed:0,phase:0,wobble:0,frequency:0}
 const stats={count:0,peak:0};
 stepOrbParticles(state,target,[seed],390,844,.08,.08,3,4.2,[],stats)
 assert.equal(stats.count,1);assert.ok(stats.peak>250)
})


test('collision spots originate at actual contacted surface, expire, and never appear in empty flight',()=>{
 const target=[15,35,1,2],state=[15,35,-300,0,15,35,1,2],seed={angle:0,speed:0,phase:0,wobble:0,frequency:0}
 const stats={count:0,peak:0,contacts:[]}
 stepOrbParticles(state,target,[seed],390,844,.08,.08,3,4.2,[],stats)
 assert.equal(stats.contacts.length,1)
 const hit=stats.contacts[0]
 assert.equal(hit.point,0);assert.equal(hit.depth,2)
 assert.equal(hit.x,0);assert.ok(Math.abs(hit.y-35)<.1)
 assert.ok(contactGlowStrength(hit,hit.at)>.8)
 assert.equal(contactGlowStrength(hit,hit.at+.2),0)
 assert.deepEqual(recentOrbContacts(stats.contacts,[],hit.at+.2),[])
 const stationary={count:0,peak:0,contacts:[]}
 stepOrbParticles([15,35,0,0,15,35,1,2],target,[seed],390,844,.08,.08,3,4.2,[],stationary)
 assert.deepEqual(stationary.contacts,[])
 const ob={x:20,y:600,width:350,height:150,radius:36,kind:'composer'}
 const bounce=bounceOrbObstacle(190,599,0,250,1,ob,390,844)
 assert.ok(Math.abs(bounce.contactY-600)<.001);assert.equal(bounce.contactX,190)
})

test('mesh stretches to measured composer, not navigation or a bounding-box corner',()=>{
 const ob={x:12,y:600,width:366,height:154,radius:36,kind:'composer'}
 const header={x:10,y:15,width:100,height:44,radius:22,kind:'header'}
 assert.deepEqual(orbComposerObstacle([header,ob],3,7),{...ob,x:9,y:593})
 assert.equal(orbComposerObstacle([header],0,0),undefined)
 assert.ok(Math.abs(clipOrbComposer(195,300,195,844,ob,2)-(598-300)/(844-300))<1e-8)
 assert.equal(clipOrbComposer(0,590,12,600,ob,1),1)
 const w=390,h=844,size=350,drag={x:.5,y:1},restY=.43,finger={...drag,pressure:1},layout=orbDragLayout(size,w,h,drag,1,0,restY)
 const stage={left:0,top:0,width:w,height:h,edge:orbEdgeAttraction(w,h,drag,1),drag,restY,composer:ob}
 const dots=orbTargets(layout.size,layout.x,layout.y,0,0,finger,0,0,0,0,0,0,0,undefined,stage)
 let lowest=0
 for(let i=0;i<dots.length;i+=TARGET_STRIDE)lowest=Math.max(lowest,dots[i+1]+dots[i+2])
 assert.ok(lowest>590&&lowest<610,`mesh ends near composer: ${lowest}`)
 const contacts=orbMeshContacts(dots,stage,1)
 assert.ok(contacts.length>0&&contacts.every(hit=>hit.y>=599&&hit.y<610))
 assert.deepEqual(orbMeshContacts(dots,stage,0),[])
})

test('scatter handoff retains precisely one fixed world canvas and no local/world coordinate swap',()=>{
 const native=readFileSync(new URL('../components/timi/TimiHeroSphere.native.tsx',import.meta.url),'utf8')
 const preview=readFileSync(new URL('../components/timi/TimiHeroSphere.tsx',import.meta.url),'utf8')
 assert.equal((native.match(/<Canvas\s/g)||[]).length,1)
 assert.equal((preview.match(/<canvas\s/g)||[]).length,1)
 assert.match(native,/worldCanvas\?width:stageWidth,height:worldCanvas\?height:stageHeight/)
 assert.match(native,/left=worldCanvas\?origin.x:0,top=worldCanvas\?origin.y:0/)
 assert.match(native,/canvasOffset=useAnimatedStyle\(/)
 assert.match(preview,/worldCanvas\?width:stageWidth, h = worldCanvas\?height:stageHeight/)
 assert.doesNotMatch(native+preview,/top:\s*-scatter\.y|top:\s*-\(scatter\?\.y/)
})

test('contact glow preserves the exact impacting dot identity and its own theme/tag ink',()=>{
 const groups=[-1,2,-1,0]
 assert.equal(orbContactColorBucket(1,2,groups,3),HERO_LAYER_COUNT+2)
 assert.equal(orbContactColorBucket(3,0,groups,3),HERO_LAYER_COUNT)
 assert.equal(orbContactColorBucket(0,1.3,groups,3),orbDepthLayer(1.3))
 assert.equal(orbContactColorBucket(8,2,groups,3),orbDepthLayer(2))
 const native=readFileSync(new URL('../components/timi/TimiHeroSphere.native.tsx',import.meta.url),'utf8')
 const preview=readFileSync(new URL('../components/timi/TimiHeroSphere.tsx',import.meta.url),'utf8')
 assert.match(native,/orbContactColorBucket\(hit.point,hit.depth,graph.pointGroup,graph.groups.length\)/)
 assert.match(preview,/orbContactColorBucket\(hit.point,hit.depth,graph.pointGroup,graph.groups.length\)/)
 assert.match(native,/tagInk=\{group.color\?colorMix\(group.color,palette.text,86\):palette.textSecondary\}/)
 assert.match(native,/opacity=\{.78\}/);assert.match(preview,/ctx.globalAlpha=.72\*level/)
})

test('inward pinch compresses the axis around a fixed center, springs back, and never triggers outward scatter',()=>{
 const size=350,start=120,threshold=Math.max(22,size*.075)
 assert.equal(orbPinchProgress(start,start+threshold,size),1)
 assert.equal(orbPinchProgress(start,start,size),0)
 assert.equal(orbPinchProgress(start,0,size),-1)
 assert.ok(orbPinchProgress(start,start-18,size)<0)
 const axis=orbPinchAxis(-12,0,{x:1,y:0,amount:-.4});assert.equal(axis.x,1)
 for(const [x,y] of [[1,0],[0,1],[Math.SQRT1_2,Math.SQRT1_2]]){
  const base=HERO_POINTS.map(p=>projectHeroPoint(p,2,0));const compressed=HERO_POINTS.map(p=>projectHeroPoint(p,2,0,.5,.5,0,0,0,0,0,0,0,{x,y,amount:-1}))
  for(let i=0;i<base.length;i++){
   const a=base[i],b=compressed[i],u=(a.x-.5)*x+(a.y-.5)*y,v=(b.x-.5)*x+(b.y-.5)*y
   assert.ok(Math.abs(v-u*.58)<.00001)
   assert.ok(Math.abs(-y*(b.x-.5)+x*(b.y-.5)-(-y*(a.x-.5)+x*(a.y-.5))*1.07)<.00001)
  }
  assert.equal(base.length,compressed.length)
 }
 let amount=-1,velocity=0,overshoot=false
 for(let n=0;n<100;n++){const next=advanceOrbDrag(amount,velocity,0,1/60);amount=next.value;velocity=next.velocity;if(amount>.005)overshoot=true}
 assert.equal(amount,0);assert.ok(overshoot)
 for(const name of ['TimiHeroSphere.native.tsx','TimiHeroSphere.tsx']){
  const source=readFileSync(new URL('../components/timi/'+name,import.meta.url),'utf8')
  assert.match(source,/orbPinchProgress\(pinch.current,distance,size\)/);assert.match(source,/if\s*\(progress>=1\)/)
 }
})
