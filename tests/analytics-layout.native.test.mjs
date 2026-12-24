import test from 'node:test'
import assert from 'node:assert/strict'
import { activityTicks, activeProgressTicks, habitGridColumns, habitIconForTitle, heatLevel, heatmapRows, leaderBarCount } from '../components/analytics/layout.ts'

test('mobile heatmap is row-major Monday–Sunday, right-aligned blanks only',()=>{
  const days=Array.from({length:30},(_,i)=>{
    const date=new Date(2026,11,2+i,12)
    return {date:date.getFullYear()+'-'+String(date.getMonth()+1).padStart(2,'0')+'-'+String(date.getDate()).padStart(2,'0'),label:'day',shortLabel:'day',count:i,isToday:i===29}
  })
  const rows=heatmapRows(days)
  assert.equal(rows[0].length,7)
  assert.equal(rows[0][0],null);assert.equal(rows[0][1],null)
  assert.equal(rows[0][2],days[0])
  assert.deepEqual(rows.flat().filter(Boolean),days)
  assert.equal(rows.length,5)
  assert.deepEqual(heatmapRows([]),[])
  assert.deepEqual([0,1,2,3,4,6,7,90].map(heatLevel),[0,1,2,2,3,3,4,4])
})

test('chart scaling, grid and progress are bounded and derived from actual counts',()=>{
  assert.deepEqual(activityTicks(1),[1,0])
  assert.deepEqual(activityTicks(3),[3,2,1,0])
  assert.deepEqual(activityTicks(12),[12,9,6,3,0])
  assert.deepEqual([0,1,4,5,10,99].map(habitGridColumns),[2,2,2,3,4,4])
  assert.equal(activeProgressTicks(0,0),0)
  assert.equal(activeProgressTicks(1,3),8)
  assert.equal(activeProgressTicks(5,3),24)
  assert.equal(leaderBarCount(0,0,9),0)
  assert.equal(leaderBarCount(1,9,7),1)
  assert.equal(leaderBarCount(0,7,7),7)
})

test('habit pictograms are semantic and not arbitrary repeated icons',()=>{
  assert.equal(habitIconForTitle('Утренняя тренировка'),'dumbbell')
  assert.equal(habitIconForTitle('Чтение книг'),'book-open')
  assert.equal(habitIconForTitle('Пить воду'),'droplet')
  assert.equal(habitIconForTitle('Кодинг'),'code')
  assert.equal(habitIconForTitle('Моя привычка'),'target')
})
