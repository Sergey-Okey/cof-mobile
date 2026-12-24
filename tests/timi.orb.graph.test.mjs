import assert from 'node:assert/strict'
import test from 'node:test'
import { readFileSync } from 'node:fs'
import ts from 'typescript'
import { HERO_POINTS, projectHeroPoint } from '../components/timi/timiOrbGeometry.ts'
const src=readFileSync(new URL('../components/timi/timiOrbGraph.ts',import.meta.url),'utf8').replace("'./timiOrbGeometry'",JSON.stringify(new URL('../components/timi/timiOrbGeometry.ts',import.meta.url).href))
const compiled=ts.transpileModule(src,{compilerOptions:{module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2022}}).outputText
const {buildTimiOrbGraph,orbGraphLinkAlpha,orbGraphIntensity,visibleOrbGraphEdges,visibleOrbGraphThreads,orbThreadBand,advanceOrbThreadVisibility,orbPersistentThreadOpacity,ORB_GRAPH_NEIGHBORS,ORB_GRAPH_NEIGHBOR_MAX,ORB_GRAPH_MAX_GROUPS,ORB_GRAPH_MAX_TASKS_PER_TAG,ORB_GRAPH_MAX_COMPLETIONS_PER_TAG}=await import('data:text/javascript;base64,'+Buffer.from(compiled).toString('base64'))
const now=new Date('2026-12-24T11:00:00Z').getTime(),day=86400000
const tag=(id,color)=>({id,name:id,order:0,color})
const task=(id,tagIds,type='TASK_DAY',done=false)=>({id,title:id,tagIds,type,done,createdAt:now-day,updatedAt:now})
const log=(id,taskId,type,at,dateKey)=>({id,taskId,type,at,dateKey,title:taskId})
const workspace=(tags,tasks,completionLog=[])=>({tags:{tags},tasks:{tasks,completionLog}})
test('an empty or untagged workspace never fabricates a graph',()=>{
  for(const data of [null,{},workspace([tag('work','#ff0000')],[]),workspace([tag('work','#ff0000')],[task('a',['deleted'])])]){
    const graph=buildTimiOrbGraph(data,now);assert.equal(graph.groups.length,0);assert.ok(graph.pointGroup.every(n=>n===-1))
  }
})
test('real task and habit histories generate tag-colored relations; duplicates and future entries do not; old records remain',()=>{
 const data=workspace([tag('work','#FF8855'),tag('health','#22c55e')],[task('a',['work']),task('h',['health'],'HABIT'),task('untagged',[])],[
  log('one','a','TASK_DAY',now-day),log('two','a','TASK_DAY',now),log('h1','h','HABIT',now-day,'2026-12-23'),log('h1-copy','h','HABIT',now-day,'2026-12-23'),log('h2','h','HABIT',now,'2026-12-24'),log('old','h','HABIT',now-day*40,'2026-11-14'),log('future','h','HABIT',now+day),log('unknown','deleted','TASK_DAY',now),
 ])
 const result=buildTimiOrbGraph(data,now), work=result.groups.find(g=>g.tagId==='work'),health=result.groups.find(g=>g.tagId==='health')
 assert.equal(work.color,'#FF8855');assert.equal(health.color,'#22c55e');
 assert.equal(work.edges.filter(e=>e.kind==='completion').length,1);assert.equal(health.edges.filter(e=>e.kind==='completion').length,3)
 assert.equal(work.edges.filter(e=>e.kind==='task').length,1);assert.equal(health.completionCount,3)
 const all=result.groups.flatMap(g=>g.nodes.map(n=>n.point));assert.equal(new Set(all).size,all.length)
 for(const group of result.groups)for(const edge of group.edges){assert.ok(group.nodes.some(n=>n.point===edge.from));assert.ok(group.nodes.some(n=>n.point===edge.to))}
 const shuffled=structuredClone(data);shuffled.tasks.tasks.reverse();shuffled.tags.tags.reverse();shuffled.tasks.completionLog.reverse();
 assert.deepEqual(buildTimiOrbGraph(shuffled,now),result)
})
test('completion timestamps are a bounded fallback, not an additional duplicate log',()=>{
 const t={...task('h',['habit'],'HABIT'),lastCompletedAt:now};
 const data=workspace([tag('habit','#abf')],[t],[log('one','h','HABIT',now,'2026-12-24')])
 const result=buildTimiOrbGraph(data,now).groups[0]
 assert.equal(result.completionCount,1);assert.equal(result.edges.length,2)
})
test('capped topology never allocates more than 300 existing points, even for large accounts',()=>{
 const tags=Array.from({length:35},(_,i)=>tag('tag'+i,'#e96543')),tasks=[],logs=[];
 for(const item of tags)for(let i=0;i<30;i++){const t=task(item.id+':'+i,[item.id],'HABIT');tasks.push(t);for(let n=0;n<20;n++)logs.push(log(t.id+':'+n,t.id,'HABIT',now-n*day))}
 const graph=buildTimiOrbGraph(workspace(tags,tasks,logs),now),indices=graph.groups.flatMap(g=>g.nodes.map(n=>n.point));
 assert.equal(graph.groups.length,ORB_GRAPH_MAX_GROUPS);assert.ok(indices.length<=HERO_POINTS.length);assert.equal(new Set(indices).size,indices.length)
 for(const group of graph.groups){assert.ok(group.edges.filter(e=>e.kind==='task').length<=ORB_GRAPH_MAX_TASKS_PER_TAG);assert.ok(group.edges.filter(e=>e.kind==='completion').length<=ORB_GRAPH_MAX_COMPLETIONS_PER_TAG)}
})
test('threads dissolve during scatter and reappear during the final reassembly',()=>{
 assert.equal(orbGraphLinkAlpha(false,0,3,4.2),1);assert.equal(orbGraphLinkAlpha(true,0,3,4.2),1);assert.equal(orbGraphLinkAlpha(true,.16,3,4.2),0)
 assert.equal(orbGraphLinkAlpha(true,2,3,4.2),0);assert.ok(orbGraphLinkAlpha(true,4,3,4.2)>0);assert.ok(orbGraphLinkAlpha(true,4,3,4.2)<1)
 assert.equal(orbGraphLinkAlpha(true,4.2,3,4.2),1)
})


test('all-time intensity remains meaningful beyond the display edge cap',()=>{assert.equal(orbGraphIntensity(0),0);assert.ok(orbGraphIntensity(150)>orbGraphIntensity(12));assert.equal(orbGraphIntensity(10000),1)})

test('all connections are immediate Gabriel neighbors on the actual 300-point sphere',()=>{
 const tags=Array.from({length:12},(_,i)=>tag('tag'+i,'#e96543')),tasks=[],logs=[];
 for(const item of tags)for(let i=0;i<8;i++){const t=task(item.id+':'+i,[item.id],'HABIT');tasks.push(t);for(let n=0;n<6;n++)logs.push(log(t.id+':'+n,t.id,'HABIT',now-n*day))}
 const graph=buildTimiOrbGraph(workspace(tags,tasks,logs),now)
 const points=HERO_POINTS.map(p=>[Math.cos(p.angle)*p.ring,p.y,Math.sin(p.angle)*p.ring])
 const d=(a,b)=>points[a].reduce((sum,v,i)=>sum+(v-points[b][i])**2,0)
 for(const group of graph.groups){
  assert.equal(group.edges.length,group.nodes.length-1)
  for(const {from,to} of group.edges){
   assert.ok(ORB_GRAPH_NEIGHBORS[from].includes(to))
   const length=d(from,to);assert.ok(length<=ORB_GRAPH_NEIGHBOR_MAX**2)
   for(let p=0;p<points.length;p++)if(p!==from&&p!==to)assert.ok(d(from,p)+d(to,p)>=length-1e-8)
  }
 }
})
test('projection removes a link that skips any dot, and intersecting links across groups',()=>{
 const group=(edges)=>({edges,nodes:[],tagId:'test',color:'#ffffff',taskCount:0,completionCount:0})
 const edge=(from,to)=>({from,to,kind:'task'})
 const e1=edge(0,1),e2=edge(2,3)
 const points=[0,10,1,2,20,10,1,2,10,0,1,2,10,20,1,2]
 const graph={pointGroup:[],groups:[group([e1]),group([e2])]}
 const visible=visibleOrbGraphEdges(graph,points,4,2,3,200)
 assert.deepEqual(visible,[[e1],[]])
 const blocked=visibleOrbGraphEdges(graph,[...points,10,10,.5,0],4,2,3,200)
 assert.deepEqual(blocked,[[],[]])
 const bothBack=points.slice();bothBack[3]=0;bothBack[7]=0
 assert.deepEqual(visibleOrbGraphEdges(graph,bothBack,4,2,3,200),[[],[e2]])
})
test('many frame projections never cross another dot or another visible segment',()=>{
 const tags=[tag('work','#ff0000'),tag('health','#00ff00'),tag('learn','#0000ff')],tasks=[],logs=[]
 for(const item of tags)for(let i=0;i<8;i++){const t=task(item.id+':'+i,[item.id],'HABIT');tasks.push(t);for(let n=0;n<3;n++)logs.push(log(t.id+':'+n,t.id,'HABIT',now-n*day))}
 const graph=buildTimiOrbGraph(workspace(tags,tasks,logs),now)
 let total=0
 for(let frame=0;frame<100;frame++){
  const size=330,source=HERO_POINTS.flatMap(p=>{const dot=projectHeroPoint(p,frame*.19,0,.5,.5,0,0,0,0,0,0,0,{x:1,y:0,amount:frame%3===0?1:0});return [dot.x*size,dot.y*size,dot.radius*size,dot.layer]})
  const visible=visibleOrbGraphEdges(graph,source,4,2,3,size).flat();total+=visible.length
  for(const {from,to} of visible){
   const ax=source[from*4],ay=source[from*4+1],dx=source[to*4]-ax,dy=source[to*4+1]-ay
   const length=dx*dx+dy*dy
   for(let i=0;i<HERO_POINTS.length;i++){
    if(i===from||i===to)continue
    const px=source[i*4]-ax,py=source[i*4+1]-ay,t=Math.max(0,Math.min(1,(px*dx+py*dy)/length))
    assert.ok(Math.hypot(px-t*dx,py-t*dy)>=source[i*4+2]*1.25+.8-1e-6)
   }
   for(const other of visible){
    if([from,to].includes(other.from)||[from,to].includes(other.to))continue
    const cx=source[other.from*4]-ax,cy=source[other.from*4+1]-ay,ux=source[other.to*4]-source[other.from*4],uy=source[other.to*4+1]-source[other.from*4+1]
    const det=dx*uy-dy*ux;if(Math.abs(det)<1e-7)continue
    const t=(cx*uy-cy*ux)/det,u=(cx*dy-cy*dx)/det
    assert.ok(t<0||t>1||u<0||u>1)
   }
  }
 }
 assert.ok(total>400,'filter must preserve useful visible connections')
})

test('soft quadratic fibers bow continuously with the spring and keep exact endpoint identities',()=>{
 const edge={from:0,to:1,kind:'task'},graph={pointGroup:[],groups:[{edges:[edge],nodes:[],color:'#fff'}]}
 const points=[20,30,1,2,60,30,1,2]
 const thread=(pull)=>visibleOrbGraphThreads(graph,points,4,2,3,300,1,1,0,pull)[0][0]
 const rest=thread(0),pulled=thread(.4),partial=thread(.2)
 assert.equal(rest.cx,40);assert.notEqual(rest.cy,30)
 assert.ok(pulled.cy>partial.cy&&partial.cy>rest.cy)
 assert.equal(thread(0).cy,rest.cy)
 assert.deepEqual(rest.from,0);assert.deepEqual(rest.to,1)
 const withNearbyDot=[...points,40,33,1,2]
 const safe=visibleOrbGraphThreads(graph,withNearbyDot,4,2,3,300,1,1,0,.4)[0][0]
 assert.ok(safe.cy<32)
})
test('actual curved paths never cross a neighboring dot throughout rotation and pull',()=>{
 const tags=[tag('work','#ff0000'),tag('health','#00ff00'),tag('learn','#0000ff')],tasks=[],logs=[]
 for(const item of tags)for(let i=0;i<8;i++){const t=task(item.id+':'+i,[item.id],'HABIT');tasks.push(t);for(let n=0;n<3;n++)logs.push(log(t.id+':'+n,t.id,'HABIT',now-n*day))}
 const graph=buildTimiOrbGraph(workspace(tags,tasks,logs),now)
 let curved=0
 for(let frame=0;frame<100;frame++){
  const size=330,source=HERO_POINTS.flatMap(p=>{const dot=projectHeroPoint(p,frame*.19,0,.5,.5,0,0,0,0,0,0,0,{x:1,y:0,amount:frame%3===0?1:0});return [dot.x*size,dot.y*size,dot.radius*size,dot.layer]})
  const threads=visibleOrbGraphThreads(graph,source,4,2,3,size,1,1,.5*Math.sin(frame*.1),.5*Math.cos(frame*.1)).flat()
  if(frame%5===0){
   // Sample quadratic strokes, including their common endpoints. Distinct
   // threads may meet at a shared dot but never cross elsewhere.
   const sampled=threads.map(({from,to,cx,cy})=>Array.from({length:13},(_,i)=>{
    const t=i/12,u=1-t;return [u*u*source[from*4]+2*u*t*cx+t*t*source[to*4],u*u*source[from*4+1]+2*u*t*cy+t*t*source[to*4+1]]
   }))
   for(let a=0;a<sampled.length;a++)for(let b=a+1;b<sampled.length;b++){
    for(let i=0;i<12;i++)for(let j=0;j<12;j++){
     const [ax,ay]=sampled[a][i], [bx,by]=sampled[a][i+1], [cx,cy]=sampled[b][j], [dx,dy]=sampled[b][j+1]
     const ux=bx-ax,uy=by-ay,vx=dx-cx,vy=dy-cy,det=ux*vy-uy*vx
     if(Math.abs(det)<1e-8)continue
     const t=((cx-ax)*vy-(cy-ay)*vx)/det,u=((cx-ax)*uy-(cy-ay)*ux)/det
     const endA=(i+t)/12,endB=(j+u)/12
     if(t>=0&&t<=1&&u>=0&&u<=1)assert.ok((endA<1e-6||endA>1-1e-6)&&(endB<1e-6||endB>1-1e-6),'curved links cross away from a shared endpoint')
    }
   }
  }
  for(const thread of threads){
   const {from,to,cx,cy}=thread,ax=source[from*4],ay=source[from*4+1],bx=source[to*4],by=source[to*4+1]
   if(Math.hypot(cx-(ax+bx)/2,cy-(ay+by)/2)>.1)curved++
   for(let s=1;s<12;s++){
    const t=s/12,u=1-t,x=u*u*ax+2*u*t*cx+t*t*bx,y=u*u*ay+2*u*t*cy+t*t*by
    for(let i=0;i<HERO_POINTS.length;i++)if(i!==from&&i!==to)assert.ok(Math.hypot(x-source[i*4],y-source[i*4+1])>=source[i*4+2]*1.25+.8-1e-6)
   }
  }
 }
 assert.ok(curved>300)
})

test('visibility fades on the actual depth and dot clearance before the safety boundary',()=>{
 const edge={from:0,to:1,kind:'task'},graph={pointGroup:[],groups:[{tagId:'test',color:'#ffffff',nodes:[],edges:[edge],taskCount:1,completionCount:0}]}
 const depth=(z)=>visibleOrbGraphThreads(graph,[0,0,1,z,20,0,1,2],4,2,3,200)[0][0]?.opacity??0
 assert.equal(depth(.99),0);assert.equal(depth(1),0);assert.ok(depth(1.1)>0&&depth(1.1)<depth(1.3));assert.equal(depth(1.6),1)
 const clearance=(y)=>visibleOrbGraphThreads(graph,[0,0,1,2,20,0,1,2,10,y,1,0],4,2,3,200)[0][0]?.opacity??0
 assert.equal(clearance(2),0);assert.ok(clearance(2.2)>0&&clearance(2.2)<clearance(4));assert.equal(clearance(8),1)
 assert.equal(orbThreadBand(0),-1);assert.equal(orbThreadBand(1),5)
 const bands=Array.from({length:61},(_,i)=>orbThreadBand(i/60));for(let i=1;i<bands.length;i++)assert.ok(bands[i]-bands[i-1]<=1)
})

test('conflict preference does not swap merely because projected lengths change',()=>{
 const first={from:0,to:1,kind:'task'},second={from:2,to:3,kind:'task'}
 const group=(edge)=>({tagId:'test',color:'#fff',nodes:[],edges:[edge],taskCount:1,completionCount:0})
 const graph={pointGroup:[],groups:[group(first),group(second)]}
 for(const half of [6,10,14]){
  const points=[0,10,1,2,20,10,1,2,10,10-half,1,2,10,10+half,1,2]
  assert.deepEqual(visibleOrbGraphEdges(graph,points,4,2,3,200),[[first],[]])
 }
})

test('compressed mesh still connects only original neighboring dots and never crosses intervening points',()=>{
 const tags=[tag('work','#ff0000'),tag('health','#00ff00')],tasks=[]
 for(const item of tags)for(let i=0;i<8;i++)tasks.push(task(item.id+i,[item.id]))
 const graph=buildTimiOrbGraph(workspace(tags,tasks),now)
 let checked=0
 for(let frame=0;frame<24;frame++){
  const size=330,angle=frame*.13,source=HERO_POINTS.flatMap(p=>{const dot=projectHeroPoint(p,frame*.19,0,.5,.5,0,0,0,0,0,0,0,{x:Math.cos(angle),y:Math.sin(angle),amount:-1});return [dot.x*size,dot.y*size,dot.radius*size,dot.layer]})
  const threads=visibleOrbGraphThreads(graph,source,4,2,3,size).flat()
  for(const thread of threads){
   const {from,to,cx,cy}=thread,ax=source[from*4],ay=source[from*4+1],bx=source[to*4],by=source[to*4+1]
   assert.ok(ORB_GRAPH_NEIGHBORS[from].includes(to));checked++
   for(let s=1;s<12;s++){
    const t=s/12,u=1-t,x=u*u*ax+2*u*t*cx+t*t*bx,y=u*u*ay+2*u*t*cy+t*t*by
    for(let i=0;i<HERO_POINTS.length;i++)if(i!==from&&i!==to)assert.ok(Math.hypot(x-source[i*4],y-source[i*4+1])>=source[i*4+2]*1.25+.8-1e-6)
   }
  }
 }
 assert.ok(checked>0)
})

test('crossing competitor depth changes fade continuously, never flashing at the old .6 threshold',()=>{
 const edge={from:0,to:1,kind:'task'},other={from:2,to:3,kind:'task'}
 const group=(e)=>({tagId:'test',color:'#ffffff',nodes:[],edges:[e],taskCount:1,completionCount:0})
 const graph={pointGroup:[],groups:[group(edge),group(other)]}
 let prior=1
 for(let n=0;n<=50;n++){
  const z=.5+n*.01,points=[0,10,1,2,20,10,1,2,10,0,1,z,10,20,1,z]
  const opacity=visibleOrbGraphThreads(graph,points,4,2,3,200)[0][0]?.opacity??0
  assert.ok(opacity<=prior+1e-8);assert.ok(prior-opacity<.05);prior=opacity
 }
 assert.equal(prior,0)
})

test('persistent visibility cannot draw absent/unsafe edges; newly safe lines dwell and fade in',()=>{
 const edge={from:0,to:1,kind:'task',cx:10,cy:5,opacity:1},threads=[[edge]]
 let state={}
 for(let n=0;n<2;n++){state=advanceOrbThreadVisibility(state,threads,1/60);assert.equal(orbPersistentThreadOpacity(state,0,edge,true),0)}
 state=advanceOrbThreadVisibility(state,threads,1/60);const first=orbPersistentThreadOpacity(state,0,edge,true);assert.ok(first>0&&first<.3)
 for(let n=0;n<50;n++)state=advanceOrbThreadVisibility(state,threads,1/60)
 assert.ok(orbPersistentThreadOpacity(state,0,edge,true)>.99)
 const cap={...edge,opacity:.08};assert.equal(orbPersistentThreadOpacity(state,0,cap,true),.08)
 state=advanceOrbThreadVisibility(state,[[]],1/60);assert.deepEqual(state,{})
 state=advanceOrbThreadVisibility(state,threads,1/60);assert.equal(orbPersistentThreadOpacity(state,0,edge,true),0)
 assert.equal(orbPersistentThreadOpacity(state,0,edge,false),1)
})
