import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createNotificationPreviewCases, previewHistory, isPreviewNotification, NOTIFICATION_PREVIEW_SCOPE, NOTIFICATION_PREVIEW_INTERVAL_MS } from '../lib/notificationPreview.ts'
import { planDeviceReminders } from '../lib/deviceReminderPlan.ts'
const read=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8')

test('seven actual server kinds are spaced apart, explicitly fictitious, and remain isolated',()=>{
 const now=Date.now(), rows=createNotificationPreviewCases(now)
 assert.deepEqual(rows.map(row=>row.kind),['daily-plan','timi-guide-check-in','personal-reminder','friend_request','friend_accepted','board_invite','board_member_joined'])
 assert.equal(new Set(rows.map(row=>row.id)).size,7)
 assert.ok(rows.every(row=>isPreviewNotification(row)&&row.body.startsWith('[Тест]')&&!row.readAt))
 for(let i=1;i<rows.length;i++)assert.equal(Date.parse(rows[i].createdAt)-Date.parse(rows[i-1].createdAt),NOTIFICATION_PREVIEW_INTERVAL_MS)
 assert.ok(rows.filter(row=>row.actionId).every(row=>row.actionId.startsWith('preview-only-')))
 assert.ok(previewHistory(now).every(row=>isPreviewNotification(row)&&row.readAt&&Date.parse(row.createdAt)<now))
 assert.equal(isPreviewNotification({id:'c31b9df8-38fb-42d2-8e74-2cefd1cd5f43'}),false)
})
test('device reminder preview uses separate scope and never gets canceled by personal reminder reconciliation',()=>{
 const current=[{identifier:'qa',data:{scope:NOTIFICATION_PREVIEW_SCOPE}}]
 assert.deepEqual(planDeviceReminders(null,null,current,100).cancel,[])
 const native=read('lib/deviceReminders.native.ts')
 assert.ok(native.includes("if (!__DEV__) return { status: 'unsupported' }"))
 assert.ok(native.includes('row.identifier === identifier && row.content.data?.scope === NOTIFICATION_PREVIEW_SCOPE'))
 const hook=read('components/navigation/useNotificationPreview.ts')
 for(const banned of ['apiRequest','apiRead','fetch(']) assert.ok(!hook.includes(banned))
 assert.ok(hook.includes('token !== generation.current'))
 const header=read('components/navigation/AppHeader.tsx')
 assert.ok(header.includes('__DEV__ && !selected && !confirmClear && <ActionButton'))
 assert.ok(header.includes('if (isPreviewNotification(item)) { preview.setRows'))
 assert.ok(header.includes('if (preview.activeRef.current) { preview.setRows'))
})
