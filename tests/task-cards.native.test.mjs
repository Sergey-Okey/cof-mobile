import test from 'node:test'
import assert from 'node:assert/strict'
import { taskCardActions, taskCardSchedule, habitWeek } from '../lib/taskCardPresentation.ts'

test('card schedules include actual time and date without repeating today', () => {
  const today='2026-12-23'
  assert.equal(taskCardSchedule({type:'TASK_DAY',targetDate:today,targetTime:'17:00'},today,String),'17:00')
  assert.equal(taskCardSchedule({type:'TASK_DAY',targetDate:'2026-12-24',targetTime:'17:00'},today,String),'2026-12-24 · 17:00')
  assert.equal(taskCardSchedule({type:'TASK_WEEK',targetDate:'2026-12-25'},today,String),'2026-12-25')
  assert.equal(taskCardSchedule({type:'TASK_DAY'},today,String),'')
})
test('habit marks use actual local calendar dates across month and year boundaries',()=>{
 const week=habitWeek('2027-01-03',new Map([['2026-12-29',1],['2027-01-03',2]]))
 assert.equal(week.length,7)
 assert.deepEqual(week.map(day=>day.key),['2026-12-28','2026-12-29','2026-12-30','2026-12-31','2027-01-01','2027-01-02','2027-01-03'])
 assert.deepEqual(week.filter(day=>day.done).map(day=>day.key),['2026-12-29','2027-01-03'])
 assert.equal(week.filter(day=>day.today).length,1)
})
test('card overflow keeps edits, archives and Timi scoped to the task state',()=>{
 const base={habit:false,completed:false,archived:false,deleted:false,edit:true,archive:true,ask:true,remove:true}
 assert.deepEqual(taskCardActions(base),['edit','ask','archive','delete'])
 assert.deepEqual(taskCardActions({...base,habit:true}),['edit','delete'])
 assert.deepEqual(taskCardActions({...base,archived:true}),['edit','ask','delete'])
 assert.deepEqual(taskCardActions({...base,completed:true}),['ask'])
 assert.deepEqual(taskCardActions({...base,deleted:true}),['delete'])
})
