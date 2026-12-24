import type { Task, Workspace } from '@/lib/types'
import { HERO_POINTS } from './timiOrbGeometry'

export const ORB_GRAPH_MAX_GROUPS = 12
export const ORB_GRAPH_MAX_TASKS_PER_TAG = 8
export const ORB_GRAPH_MAX_COMPLETIONS_PER_TAG = 12

export type OrbGraphNode = { point: number; kind: 'tag'|'task'|'completion' }
export type OrbGraphEdge = { from:number; to:number; kind:'task'|'completion' }
export type OrbGraphGroup = { tagId:string; color:string; nodes:OrbGraphNode[]; edges:OrbGraphEdge[]; taskCount:number; completionCount:number }
export type OrbGraph = { groups:OrbGraphGroup[]; pointGroup:number[] }
export const EMPTY_ORB_GRAPH:OrbGraph = {groups:[],pointGroup:Array<number>(HERO_POINTS.length).fill(-1)}

const pointSpace=HERO_POINTS.map(p=>({x:Math.cos(p.angle)*p.ring,y:p.y,z:Math.sin(p.angle)*p.ring}))
export const ORB_GRAPH_NEIGHBOR_MAX = .275
function distanceSquared(a:number,b:number){
  const u=pointSpace[a],v=pointSpace[b]
  return (u.x-v.x)**2+(u.y-v.y)**2+(u.z-v.z)**2
}
// Gabriel neighbors: a short link is valid only when its diameter contains
// no other sphere point. Computed once in the fixed unit-sphere geometry.
export const ORB_GRAPH_NEIGHBORS = pointSpace.map((_,a)=>{
  const neighbors:number[]=[]
  for(let b=0;b<pointSpace.length;b++){
    if(a===b)continue
    const d=distanceSquared(a,b)
    if(d>ORB_GRAPH_NEIGHBOR_MAX**2)continue
    if(pointSpace.some((__,c)=>c!==a&&c!==b&&distanceSquared(a,c)+distanceSquared(b,c)<d-1e-8))continue
    neighbors.push(b)
  }
  return neighbors.sort((b,c)=>distanceSquared(a,b)-distanceSquared(a,c)||b-c)
})
function hash(value:string){
  let h=2166136261
  for(let i=0;i<value.length;i++)h=Math.imul(h^value.charCodeAt(i),16777619)
  return h>>>0
}
function colorOf(color:unknown){
  return typeof color==='string'&&/^#(?:[\da-f]{3}|[\da-f]{6})$/i.test(color)?color:''
}
function localDay(at:number){
  const d=new Date(at)
  return `${d.getFullYear()}-${d.getMonth()+1}-${d.getDate()}`
}

/** Each node represents real tag membership or recorded activity. Links are
 * local visual mesh connections within a tag, not arbitrary task dependencies.
 * No inferred interests or generated statistics. */
export function buildTimiOrbGraph(data:Workspace|null|undefined,now=Date.now()):OrbGraph{
  const catalog=new Map((data?.tags?.tags??[]).filter(tag=>tag.id).map(tag=>[tag.id,tag]))
  if(!catalog.size)return EMPTY_ORB_GRAPH
  const tasks=new Map<string,Task>()
  for(const task of data?.tasks?.tasks??[])if(task.id&&task.type!=='PURCHASE')tasks.set(task.id,task)
  const completions=new Map<string,Map<string,number>>()
  const record=(task:Task|undefined,at:number,dateKey?:string)=>{
    if(!task||!Number.isFinite(at)||at<=0||at>now)return
    const key=task.type==='HABIT'?(dateKey||localDay(at)).replace(/-(0)(\d)/g,'-$2'):'done'
    const entries=completions.get(task.id)??new Map<string,number>()
    entries.set(key,Math.max(at,entries.get(key)??0));completions.set(task.id,entries)
  }
  for(const entry of data?.tasks?.completionLog??[])record(tasks.get(entry.taskId),entry.at,entry.dateKey)
  // Older accounts may have a timestamp on the task but not a full log.
  for(const task of tasks.values()){
    const at=task.type==='HABIT'?task.lastCompletedAt:task.done?task.completedAt:undefined
    if(typeof at==='number')record(task,at)
  }
  const members=new Map<string,Task[]>()
  for(const task of tasks.values()){
    if(task.archivedAt&&!completions.has(task.id))continue
    for(const id of new Set([...(task.tagIds??[]),...(task.tags??[]).map(tag=>tag.id)])){
      if(!catalog.has(id))continue
      const group=members.get(id)??[];group.push(task);members.set(id,group)
    }
  }
  if(!members.size)return EMPTY_ORB_GRAPH

  const selected=[...members].map(([tagId,items])=>({
    tagId,items,completionCount:items.reduce((sum,t)=>sum+(completions.get(t.id)?.size??0),0),
  })).sort((a,b)=>(b.completionCount*2+b.items.length)-(a.completionCount*2+a.items.length)||a.tagId.localeCompare(b.tagId))
    .slice(0,ORB_GRAPH_MAX_GROUPS).sort((a,b)=>a.tagId.localeCompare(b.tagId))
  const pointGroup=Array<number>(HERO_POINTS.length).fill(-1)
  const groups:OrbGraphGroup[]=[]
  // Reserve stable hubs first. Grow each cluster only along genuine adjacent
  // sphere points; never jump across an unassigned point to reach another node.
  const occupiedAnchors:number[]=[]
  const anchors=selected.map((entry,i)=>{
    const start=hash('tag:'+entry.tagId)%HERO_POINTS.length
    let best=-1,score=-Infinity
    for(let n=0;n<HERO_POINTS.length;n++){
      if(pointGroup[n]!==-1)continue
      const spacing=occupiedAnchors.length?Math.min(...occupiedAnchors.map(index=>distanceSquared(n,index))):0
      const rank=spacing+((HERO_POINTS.length-(n+HERO_POINTS.length-start)%HERO_POINTS.length)/HERO_POINTS.length)*.12
      if(rank>score){best=n;score=rank}
    }
    if(best>=0){pointGroup[best]=i;occupiedAnchors.push(best)}
    return best
  })
  function allocate(key:string,groupIndex:number,group:OrbGraphGroup,preferred:number,kind:'task'|'completion'){
    let best=-1,parent=-1,score=Infinity
    for(const node of group.nodes){
      for(const to of ORB_GRAPH_NEIGHBORS[node.point]){
        if(pointGroup[to]!==-1)continue
        const direct=node.point===preferred?0:1
        const rank=direct+distanceSquared(to,preferred)+distanceSquared(to,node.point)*.5+(hash(key+':'+to)/4294967295)*.015
        if(rank<score){score=rank;best=to;parent=node.point}
      }
    }
    if(best>=0){
      pointGroup[best]=groupIndex
      group.nodes.push({point:best,kind})
      group.edges.push({from:parent,to:best,kind})
    }
    return best
  }
  for(let groupIndex=0;groupIndex<selected.length;groupIndex++){
    const item=selected[groupIndex],anchor=anchors[groupIndex],tag=catalog.get(item.tagId)!
    if(anchor<0)continue
    const group:OrbGraphGroup={tagId:item.tagId,color:colorOf(tag.color),nodes:[{point:anchor,kind:'tag'}],edges:[],taskCount:item.items.length,completionCount:item.completionCount}
    const ranked=item.items.slice().sort((a,b)=>Number(Boolean(completions.get(b.id)?.size))-Number(Boolean(completions.get(a.id)?.size))||a.id.localeCompare(b.id)).slice(0,ORB_GRAPH_MAX_TASKS_PER_TAG).sort((a,b)=>a.id.localeCompare(b.id))
    const taskPoints=new Map<string,number>()
    for(const task of ranked){
      const point=allocate(item.tagId+':task:'+task.id,groupIndex,group,anchor,'task')
      if(point<0)break
      taskPoints.set(task.id,point)
    }
    const activity=ranked.flatMap(task=>[...(completions.get(task.id)??[])].map(([key,at])=>({task,key,at})))
      .sort((a,b)=>b.at-a.at||a.task.id.localeCompare(b.task.id)||a.key.localeCompare(b.key)).slice(0,ORB_GRAPH_MAX_COMPLETIONS_PER_TAG).sort((a,b)=>a.task.id.localeCompare(b.task.id)||a.key.localeCompare(b.key))
    for(const event of activity){
      const from=taskPoints.get(event.task.id)
      if(from===undefined)continue
      if(allocate(item.tagId+':completion:'+event.task.id+':'+event.key,groupIndex,group,from,'completion')<0)break
    }
    groups.push(group)
  }
  return {groups,pointGroup}
}

/** During scatter, connections dissolve and only the colored dots travel.
 * Connections return near the end of the actual particle reassembly. */
export function orbGraphLinkAlpha(scattering:boolean,elapsed:number,returnAt:number,endAt:number){
  'worklet'
  if(!scattering)return 1
  const smooth=(x:number)=>{const t=Math.max(0,Math.min(1,x));return t*t*(3-2*t)}
  if(elapsed<.16)return 1-smooth(elapsed/.16)
  const span=Math.max(.001,endAt-returnAt)
  return smooth((elapsed-returnAt-span*.62)/(span*.38))
}


/** All-time activity still influences the visible cluster when its edge count
 * reaches the visual cap. A logarithmic scale prevents visual clutter. */
export function orbGraphIntensity(count:number){ return Math.max(0,Math.min(1,Math.log1p(Math.max(0,count))/Math.log(201))) }


/** Filter visual links in the actual rendered frame, not the resting sphere.
 * A 3D neighbor can project across a dot on the opposite hemisphere or another
 * segment; in that case render no link instead of drawing a false connection.
 * Both native Skia and the Canvas preview use this exact function. */
export function visibleOrbGraphEdges(graph:OrbGraph,source:number[],stride:number,radiusOffset:number,depthOffset:number,size:number,sx=1,sy=1):OrbGraphEdge[][]{
  'worklet'
  const result=graph.groups.map(()=>[] as OrbGraphEdge[])
  if(!graph.groups.length||size<=0)return result
  const candidates:{group:number;edge:OrbGraphEdge;length:number}[]=[]
  const count=Math.floor(source.length/stride),radiusScale=Math.min(sx,sy)
  const maxLength=size*.175
  for(let group=0;group<graph.groups.length;group++){
    for(const edge of graph.groups[group].edges){
      const a=edge.from*stride,b=edge.to*stride
      if(source[a+depthOffset]<1||source[b+depthOffset]<1)continue
      const dx=(source[b]-source[a])*sx,dy=(source[b+1]-source[a+1])*sy
      const length=dx*dx+dy*dy
      const minLength=(source[a+radiusOffset]+source[b+radiusOffset])*radiusScale*1.25+1
      if(!Number.isFinite(length)||length<minLength*minLength||length>maxLength*maxLength)continue
      candidates.push({group,edge,length})
    }
  }
  // Stable topology priority avoids switching winners when projected lengths reorder.
  candidates.sort((a,b)=>a.edge.from-b.edge.from||a.edge.to-b.edge.to||a.group-b.group)
  const accepted:OrbGraphEdge[]=[]
  for(const candidate of candidates){
    const edge=candidate.edge,a=edge.from*stride,b=edge.to*stride
    const ax=source[a]*sx,ay=source[a+1]*sy,bx=source[b]*sx,by=source[b+1]*sy
    const dx=bx-ax,dy=by-ay,length=candidate.length
    const minX=Math.min(ax,bx),maxX=Math.max(ax,bx),minY=Math.min(ay,by),maxY=Math.max(ay,by)
    let blocked=false
    for(let i=0;i<count;i++){
      if(i===edge.from||i===edge.to)continue
      const j=i*stride,px=source[j]*sx,py=source[j+1]*sy
      // Hub dots are up to 25% larger. Include line thickness and a clear gap.
      const clearance=source[j+radiusOffset]*radiusScale*1.25+.8
      if(px<minX-clearance||px>maxX+clearance||py<minY-clearance||py>maxY+clearance)continue
      const t=Math.max(0,Math.min(1,((px-ax)*dx+(py-ay)*dy)/length))
      const ex=px-ax-t*dx,ey=py-ay-t*dy
      if(ex*ex+ey*ey<clearance*clearance){blocked=true;break}
    }
    if(blocked)continue
    for(const other of accepted){
      if(other.from===edge.from||other.from===edge.to||other.to===edge.from||other.to===edge.to)continue
      const c=other.from*stride,d=other.to*stride
      const cx=source[c]*sx,cy=source[c+1]*sy,ux=(source[d]-source[c])*sx,uy=(source[d+1]-source[c+1])*sy
      const determinant=dx*uy-dy*ux
      if(Math.abs(determinant)<1e-7)continue
      const rx=cx-ax,ry=cy-ay
      const t=(rx*uy-ry*ux)/determinant,u=(rx*dy-ry*dx)/determinant
      if(t>=0&&t<=1&&u>=0&&u<=1){blocked=true;break}
    }
    if(!blocked){accepted.push(edge);result[candidate.group].push(edge)}
  }
  return result
}

export type OrbGraphThread = OrbGraphEdge & { cx:number; cy:number; opacity:number }
export const ORB_THREAD_BANDS=6
export const ORB_THREAD_BAND_IDS=Array.from({length:ORB_THREAD_BANDS},(_,i)=>i)
export function orbThreadBand(opacity:number){
  'worklet'
  return Math.max(-1,Math.min(ORB_THREAD_BANDS-1,Math.round(opacity*ORB_THREAD_BANDS)-1))
}
function softClearance(value:number,width:number){
  'worklet'
  const t=Math.max(0,Math.min(1,value/Math.max(.001,width)))
  return t*t*(3-2*t)
}
function distanceToLink(px:number,py:number,ax:number,ay:number,bx:number,by:number){
  'worklet'
  const dx=bx-ax,dy=by-ay,l=dx*dx+dy*dy
  const t=l>0?Math.max(0,Math.min(1,((px-ax)*dx+(py-ay)*dy)/l)):0
  return Math.hypot(px-ax-t*dx,py-ay-t*dy)
}

/** The elastic mesh already follows a damped spring. Each thread bows with
 * that same displacement, never with an independent timer or loose endpoint.
 * Limit the quadratic control offset by a continuous safe corridor: the
 * actual curve deviates by at most half its control offset from the chord. */
export function visibleOrbGraphThreads(graph:OrbGraph,source:number[],stride:number,radiusOffset:number,depthOffset:number,size:number,sx=1,sy=1,pullX=0,pullY=0):OrbGraphThread[][]{
  'worklet'
  const edges=visibleOrbGraphEdges(graph,source,stride,radiusOffset,depthOffset,size,sx,sy)
  const possible=graph.groups.flatMap(group=>group.edges)
  const scale=Math.min(sx,sy),count=Math.floor(source.length/stride)
  // Potential competitors enter the blocker set continuously, before the
  // strict eligible interval. Precompute once; don't scan all dots per pair.
  const blockerWeights=possible.map(other=>{
    const a=other.from*stride,b=other.to*stride,ax=source[a]*sx,ay=source[a+1]*sy,bx=source[b]*sx,by=source[b+1]*sy
    const length=Math.hypot(bx-ax,by-ay),minLength=(source[a+radiusOffset]+source[b+radiusOffset])*scale*1.25+1
    let weight=Math.min(softClearance(Math.min(source[a+depthOffset],source[b+depthOffset])-.55,.45),softClearance(length-minLength+5,5),softClearance(size*.175-length+5,5))
    if(weight<=0||!Number.isFinite(length))return 0
    for(let i=0;i<count;i++){
      if(i===other.from||i===other.to)continue
      const j=i*stride,px=source[j]*sx,py=source[j+1]*sy,r=source[j+radiusOffset]*scale*1.25+.8
      if(px<Math.min(ax,bx)-r||px>Math.max(ax,bx)+r||py<Math.min(ay,by)-r||py>Math.max(ay,by)+r)continue
      weight=Math.min(weight,softClearance(distanceToLink(px,py,ax,ay,bx,by)-r+2,2))
      if(weight<=0)break
    }
    return weight
  })
  return edges.map(group=>group.map(edge=>{
    const a=edge.from*stride,b=edge.to*stride
    const ax=source[a]*sx,ay=source[a+1]*sy,bx=source[b]*sx,by=source[b+1]*sy
    const dx=bx-ax,dy=by-ay,length=Math.hypot(dx,dy),nx=-dy/length,ny=dx/length
    // A small natural curvature at rest; the spring-driven drag progressively
    // flexes it in the perpendicular direction. Endpoints remain exact.
    const base=(edge.from%2===0?1:-1)*.095
    const desired=length*Math.max(-.30,Math.min(.30,base+.53*(nx*pullX+ny*pullY)))
    let limit=Math.abs(desired)
    const minLength=(source[a+radiusOffset]+source[b+radiusOffset])*scale*1.25+1
    let opacity=Math.min(softClearance(Math.min(source[a+depthOffset],source[b+depthOffset])-1,.6),softClearance(length-minLength,5),softClearance(size*.175-length,Math.max(3,size*.018)))
    for(let i=0;i<count;i++){
      if(i===edge.from||i===edge.to)continue
      const j=i*stride,px=source[j]*sx,py=source[j+1]*sy,r=source[j+radiusOffset]*scale*1.25+.8
      const padding=r+Math.max(5,limit*.5)
      if(px<Math.min(ax,bx)-padding||px>Math.max(ax,bx)+padding||py<Math.min(ay,by)-padding||py>Math.max(ay,by)+padding)continue
      const gap=distanceToLink(px,py,ax,ay,bx,by)-r
      opacity=Math.min(opacity,softClearance(gap,5))
      limit=Math.min(limit,Math.max(0,2*gap))
    }
    for(let index=0;index<possible.length;index++){
      const other=possible[index],weight=blockerWeights[index]
      if(weight<=0)continue
      if(limit<=0)break
      if(other.from===edge.from&&other.to===edge.to)continue
      const c=other.from*stride,d=other.to*stride,cx=source[c]*sx,cy=source[c+1]*sy,ex=source[d]*sx,ey=source[d+1]*sy
      const shared=other.from===edge.from||other.to===edge.from?edge.from:other.from===edge.to||other.to===edge.to?edge.to:-1
      if(shared>=0){
        // Near a mutual endpoint, keep both curves inside disjoint cones:
        // no crossing even when two adjacent links leave the same dot.
        const ox=shared===other.from?ex-cx:cx-ex,oy=shared===other.from?ey-cy:cy-ey
        const sign=shared===edge.from?1:-1
        const cosine=Math.max(-1,Math.min(1,(dx*ox+dy*oy)*sign/(length*Math.max(.001,Math.hypot(ox,oy)))))
        const angle=Math.acos(cosine)
        const corridor=length*.5*Math.tan(Math.min(.55,angle/3))
        limit=Math.min(limit,Math.abs(desired)+(Math.min(Math.abs(desired),corridor)-Math.abs(desired))*weight)
      }else{
        // Nonintersecting chords have their closest approach at an endpoint.
        // Each curve uses less than half that distance (including stroke gap).
        const gap=Math.min(distanceToLink(cx,cy,ax,ay,bx,by),distanceToLink(ex,ey,ax,ay,bx,by),
          distanceToLink(ax,ay,cx,cy,ex,ey),distanceToLink(bx,by,cx,cy,ex,ey))
        const corridor=Math.max(0,(gap-.5)*.8)
        limit=Math.min(limit,Math.abs(desired)+(Math.min(Math.abs(desired),corridor)-Math.abs(desired))*weight)
      }
    }
    // Fade as projected candidate chords approach one another, before hard safety culling.
    for(let index=0;index<possible.length;index++){
      const other=possible[index]
      if(other.from===edge.from||other.from===edge.to||other.to===edge.from||other.to===edge.to)continue
      const c=other.from*stride,d=other.to*stride
      const blockerWeight=blockerWeights[index]
      if(blockerWeight<=0)continue
      const cx=source[c]*sx,cy=source[c+1]*sy,ex=source[d]*sx,ey=source[d+1]*sy
      if(Math.max(cx,ex)<Math.min(ax,bx)-5||Math.min(cx,ex)>Math.max(ax,bx)+5||Math.max(cy,ey)<Math.min(ay,by)-5||Math.min(cy,ey)>Math.max(ay,by)+5)continue
      const ux=ex-cx,uy=ey-cy,det=dx*uy-dy*ux
      let gap=Math.min(distanceToLink(cx,cy,ax,ay,bx,by),distanceToLink(ex,ey,ax,ay,bx,by),distanceToLink(ax,ay,cx,cy,ex,ey),distanceToLink(bx,by,cx,cy,ex,ey))
      if(Math.abs(det)>1e-7){const t=((cx-ax)*uy-(cy-ay)*ux)/det,u=((cx-ax)*dy-(cy-ay)*dx)/det;if(t>=0&&t<=1&&u>=0&&u<=1)gap=0}
      opacity=Math.min(opacity,1-blockerWeight*(1-softClearance(gap,5)))
      if(opacity<=0)break
    }
    const offset=Math.sign(desired)*limit
    return {...edge,cx:(ax+bx)/2+nx*offset,cy:(ay+by)/2+ny*offset,opacity}
  }))
}


export type OrbThreadVisibility = Record<string,{alpha:number; age:number}>
export function orbThreadKey(group:number,edge:OrbGraphEdge){
  'worklet'
  return `${group}:${edge.from}:${edge.to}`
}

/** A line must stay geometrically safe long enough to fade in, and opacity
 * never exceeds the current geometry cap. Unsafe/absent lines vanish before
 * rendering and cannot be carried across an occluding dot or crossing. */
export function advanceOrbThreadVisibility(previous:OrbThreadVisibility,threads:OrbGraphThread[][],dt:number):OrbThreadVisibility{
  'worklet'
  const next:OrbThreadVisibility={}
  for(let group=0;group<threads.length;group++)for(const edge of threads[group]){
    const cap=Math.max(0,Math.min(1,edge.opacity))
    if(cap<=.015)continue
    const key=orbThreadKey(group,edge),old=previous[key],age=Math.min(.3,(old?.age??0)+Math.max(0,dt))
    const current=old?.alpha??0
    const alpha=age<.045?0:Math.min(cap,cap+(current-cap)*Math.exp(-Math.max(0,dt)*13))
    next[key]={alpha,age}
  }
  return next
}
export function orbPersistentThreadOpacity(visibility:OrbThreadVisibility,group:number,edge:OrbGraphThread,animate:boolean){
  'worklet'
  return animate?Math.min(edge.opacity,visibility[orbThreadKey(group,edge)]?.alpha??0):edge.opacity
}
