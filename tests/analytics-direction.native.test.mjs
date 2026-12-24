import assert from 'node:assert/strict'
import { registerHooks } from 'node:module'
import test from 'node:test'
import { directionDetail } from '../components/analytics/directionDetails.ts'

const hooks = registerHooks({ resolve(specifier, context, next) {
  if (specifier === './product' && context.parentURL?.endsWith('/lib/analytics.ts')) return next('./product.ts',context)
  return next(specifier,context)
}})
const { buildAnalytics } = await import('../lib/analytics.ts')
hooks.deregister()
const stamp = date => new Date(date+'T12:00:00').getTime()
const task=(id,type,done=false)=>({id,type,title:id,tagIds:[],done,createdAt:stamp('2026-11-01'),updatedAt:stamp('2026-12-01')})
const values = detail => detail.rows.map(row=>row.value)

test('ring details preserve active-board scope, weighted progress and partial milestones',()=>{
  const workspace={tasks:{tasks:[task('done','TASK_DAY',true),task('todo','TASK_DAY')]},branches:{branches:[
    {id:'active',displayName:'Active',order:0,taskIds:[],milestones:[{id:'m',taskIds:['done','todo'],status:'active'}]},
    {id:'complete',displayName:'Complete',order:1,taskIds:['done'],milestones:[]},
  ],boards:[{id:'other',branches:[{id:'other',displayName:'Other',order:0,taskIds:['todo'],milestones:[]}]}]}}
  const model=buildAnalytics({workspace,rangeDays:14,todayKey:'2026-12-10'})
  const summary=directionDetail(model,true)
  assert.equal(summary.percent,75)
  assert.deepEqual(values(summary),['2','1','1','2'])
  assert.match(summary.scope,/Активная доска/)
  const partial=directionDetail(model,true,'active')
  assert.equal(partial.percent,50)
  assert.deepEqual(values(partial),['0','1','1'])
  assert.equal(directionDetail(model,true,'other').title,summary.title)
})

test('fallback focus details use actual task and habit counts, not fictitious percentages',()=>{
  const today='2026-12-10'
  const workspace={tasks:{tasks:[task('a','TASK_DAY',true), task('b','TASK_DAY'), {...task('h','HABIT'),lastCompletedAt:stamp(today)},task('buy','PURCHASE')],completionLog:[
    {id:'entry',taskId:'a',type:'TASK_DAY',title:'a',at:stamp('2026-12-05')},
  ]}}
  const model=buildAnalytics({workspace,rangeDays:7,todayKey:today})
  assert.deepEqual(values(directionDetail(model,false,'tasks')),['1','1','2'])
  assert.deepEqual(values(directionDetail(model,false,'habits')),['1','0','1'])
  assert.match(directionDetail(model,false,'habits').scope,/сегодня/)
  assert.match(directionDetail(model,false,'activity').scope,/За 7 дн/)
  const monthly=buildAnalytics({workspace,rangeDays:30,todayKey:today})
  assert.match(directionDetail(monthly,false,'activity').scope,/За 30 дн/)
  assert.equal(directionDetail(model,false).percent,model.focusScore)
})
