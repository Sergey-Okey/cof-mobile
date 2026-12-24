import assert from 'node:assert/strict'
import { registerHooks } from 'node:module'
import test from 'node:test'
const hooks = registerHooks({ resolve(specifier, context, next) {
  if (specifier === './product' && context.parentURL?.endsWith('/lib/analytics.ts')) return next('./product.ts',context)
  return next(specifier,context)
}})
const { buildAnalytics } = await import('../lib/analytics.ts')
hooks.deregister()

const stamp = date => new Date(date+'T12:00:00').getTime()
const task=(id,type,completedAt)=>({id,type,title:id,tagIds:[],done:type!=='HABIT',completedAt:type==='HABIT'?undefined:completedAt,lastCompletedAt:type==='HABIT'?completedAt:undefined,createdAt:stamp('2026-11-01'),updatedAt:stamp('2026-12-01')})
const entry=(id,type,date)=>({id:id+'-'+date,taskId:id,type,title:id,at:stamp(date),dateKey:type==='HABIT'?date:undefined})

test('native analytics anchors all periods to the requested local day',()=>{
  const workspace={tasks:{tasks:[task('done','TASK_DAY',stamp('2026-12-10'))],completionLog:[entry('done','TASK_DAY','2026-12-10')]}}
  const model=buildAnalytics({workspace,rangeDays:7,todayKey:'2026-12-10'})
  assert.equal(model.activitySeries[0].date,'2026-12-04')
  assert.equal(model.activitySeries.at(-1).date,'2026-12-10')
  assert.equal(model.activitySeries.filter(day=>day.isToday).length,1)
  assert.equal(model.periodTotal,1)
  assert.equal(model.heatmapDays.length,30)
})

test('habit mix and trend use selected period, reconcile last completion, exclude purchases',()=>{
  const workspace={tasks:{tasks:[task('a','HABIT',stamp('2026-12-10')),task('b','HABIT',stamp('2026-12-09')),task('buy','PURCHASE',stamp('2026-12-10'))],completionLog:[entry('a','HABIT','2026-12-10'),entry('a','HABIT','2026-12-01'),entry('buy','PURCHASE','2026-12-10')]}}
  const week=buildAnalytics({workspace,rangeDays:7,todayKey:'2026-12-10'})
  assert.equal(week.habitMixItems.find(item=>item.key==='a').value,1)
  assert.equal(week.habitMixItems.find(item=>item.key==='b').value,1)
  assert.equal(week.habitTrendSeries.reduce((sum,d)=>sum+d.count,0),2)
  assert.equal(week.analyticsTasks.some(item=>item.type==='PURCHASE'),false)
  const month=buildAnalytics({workspace,rangeDays:30,todayKey:'2026-12-10'})
  assert.equal(month.habitMixItems.find(item=>item.key==='a').value,2)
  assert.equal(month.habitTrendSeries.reduce((sum,d)=>sum+d.count,0),3)
})

test('empty active board does not silently report branches from another board',()=>{
  const workspace={branches:{branches:[],boards:[{id:'elsewhere',branches:[{id:'b',displayName:'Other board',taskIds:[],milestones:[],order:0}]}]}}
  assert.deepEqual(buildAnalytics({workspace,rangeDays:7,todayKey:'2026-12-10'}).branchStats,[])
})
