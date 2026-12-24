import test from 'node:test'
import assert from 'node:assert/strict'
import { advanceNotificationToast } from '../lib/notificationToast.ts'
const now = Date.parse('2026-12-23T17:00:00Z')
const item = (id, offset=0, readAt=null) => ({ id, kind:'calendar', title:id, body:'test', actionKind:null, actionId:null, priority:'normal', readAt, createdAt:new Date(now+offset).toISOString() })
test('first poll and old inbox never trigger a toast', () => {
  const initial = advanceNotificationToast(null,[item('old',-420000),item('unread')],now)
  assert.equal(initial.toast,null)
  assert.equal(advanceNotificationToast(initial.history,[item('old',-420000),item('unread')],now+60000).toast,null)
})
test('new unread IDs coalesce to newest and never repeat; read and stale ignored', () => {
  const initial = advanceNotificationToast(null,[item('old')],now)
  const next = advanceNotificationToast(initial.history,[item('old'),item('new-a',30000),item('new-b',45000),item('read',50000,'read'),item('stale',-360000)],now+60000)
  assert.equal(next.toast.item.id,'new-b')
  assert.equal(next.toast.count,2)
  assert.equal(advanceNotificationToast(next.history,[item('new-a',30000),item('new-b',45000)],now+90000).toast,null)
})
test('returning to foreground resets baseline instead of replaying notifications', () => {
  assert.equal(advanceNotificationToast(null,[item('just-arrived')],now).toast,null)
})


test('notification swipe is horizontal only, reveals on a short intentional drag and deletes on a large drag',async()=>{
 const {shouldStartNotificationSwipe,notificationSwipeDecision}=await import('../components/navigation/notificationSwipe.ts')
 assert.equal(shouldStartNotificationSwipe(-8,0,false),false)
 assert.equal(shouldStartNotificationSwipe(-30,60,false),false)
 assert.equal(shouldStartNotificationSwipe(45,0,false),false)
 assert.equal(shouldStartNotificationSwipe(-30,5,false),true)
 assert.equal(notificationSwipeDecision(-22,340,false),'close')
 assert.equal(notificationSwipeDecision(-60,340,false),'reveal')
 assert.equal(notificationSwipeDecision(-210,340,false),'delete')
 assert.equal(notificationSwipeDecision(45,340,true),'close')
})
