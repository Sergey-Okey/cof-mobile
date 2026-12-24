import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import { MAX_TIMI_PHOTO_SOURCE_BYTES, MAX_TIMI_VISION_BASE64, fitTimiVisionJpeg, requireTimiPhotoSize, requireTimiTextFileSize } from '../lib/timiAttachmentLimits.ts'
import {attachmentRowLayout,attachmentTileSlots,mergeTimiClipboard,attachmentToolSize,attachmentTileTypography} from '../components/timi/timiComposerInteraction.ts'
test('fitting attachment groups center, overflow starts at zero and scrolls',()=>{
 assert.deepEqual(attachmentRowLayout(350,88,1,8),{total:88,centered:true})
 assert.deepEqual(attachmentRowLayout(350,88,3,8),{total:280,centered:true})
 assert.deepEqual(attachmentRowLayout(350,88,5,8),{total:472,centered:false})
 assert.deepEqual(attachmentRowLayout(280,88,3,8),{total:280,centered:true})
 assert.equal(attachmentRowLayout(0,88,1,8).centered,false)
})
test('camera source tile identity survives capture and picker reopening',()=>{
 const open=attachmentTileSlots({picker:true,file:false,photo:false,card:false})
 assert.deepEqual(open.map(t=>t.kind),['pick-file','pick-photo','pick-camera','pick-clipboard','pick-task'])
 const captured=attachmentTileSlots({picker:false,file:false,photo:true,card:false,photoSource:'camera'})
 assert.deepEqual(captured,[{key:'camera',kind:'photo'}])
 const reopened=attachmentTileSlots({picker:true,file:false,photo:true,card:false,photoSource:'camera'})
 assert.equal(new Set(reopened.map(t=>t.key)).size,reopened.length)
 assert.equal(reopened.at(-1).key,'photo-preview')
})
test('clipboard appends text without overwriting draft or clipping it silently',()=>{
 assert.deepEqual(mergeTimiClipboard('Existing',' New ',2000),{ok:true,text:'Existing\nNew'})
 assert.deepEqual(mergeTimiClipboard('','    ',2000),{ok:false,reason:'empty'})
 assert.deepEqual(mergeTimiClipboard('x'.repeat(1999),'a',2000),{ok:false,reason:'too-long'})
 assert.equal(mergeTimiClipboard('','https://example.com',2000).text,'https://example.com')
})
test('new integrations only access device content on explicit press and preserve send boundary',()=>{
 const panel=readFileSync(new URL('../components/timi/TimiPanel.tsx',import.meta.url),'utf8')
 const strip=readFileSync(new URL('../components/timi/TimiAttachmentStrip.tsx',import.meta.url),'utf8')
 assert.match(panel,/requestCameraPermissionsAsync/)
 assert.match(panel,/source==='camera'\?await ImagePicker.launchCameraAsync/)
 assert.match(panel,/Clipboard.getStringAsync\(\)/)
 assert.match(panel,/setDraft\(merged.text\);setTray\(false\)/)
 assert.match(panel,/onSelect=\{task=>\{setTaskPickerOpen\(false\);setTray\(false\);askAboutTask\(task\)\}\}/)
 assert.match(strip,/row.centered&&\{minWidth:viewportWidth,justifyContent:'center'\}/)
 assert.match(strip,/showsHorizontalScrollIndicator=\{false\}/)
})

test('all five tools fit where possible without undersizing selected attachments',()=>{
 assert.equal(attachmentToolSize(350,88,5,8,true),63)
 assert.equal(attachmentToolSize(280,88,5,8,true),49)
 assert.equal(attachmentToolSize(350,88,1,8,false),88)
 assert.equal(attachmentToolSize(220,88,5,8,true),48)
 for(const size of [48,49,56,63,70,88]){
  const t=attachmentTileTypography(size)
  assert.ok(t.iconHeight+t.labelHeight+t.gap+8<=size)
 }
 const strip=readFileSync(new URL('../components/timi/TimiAttachmentStrip.tsx',import.meta.url),'utf8')
 assert.match(strip,/testID="timi-attachment-icon-slot"/)
 assert.match(strip,/testID="timi-attachment-label-slot"/)
 assert.match(strip,/height:typography.labelHeight/)
 assert.match(strip,/height:typography.iconHeight/)
})

test('accepts 20 MiB photo sources and refuses unknown, empty or oversized attachments',()=>{
 assert.doesNotThrow(()=>requireTimiPhotoSize(MAX_TIMI_PHOTO_SOURCE_BYTES))
 assert.throws(()=>requireTimiPhotoSize(MAX_TIMI_PHOTO_SOURCE_BYTES+1),/20 МБ/)
 for(const invalid of [undefined,0,-1,NaN]) assert.throws(()=>requireTimiPhotoSize(invalid),/размер/)
 assert.doesNotThrow(()=>requireTimiTextFileSize(64*1024))
 assert.throws(()=>requireTimiTextFileSize(300*1024*1024),/64 КБ/)
 assert.throws(()=>requireTimiTextFileSize(undefined),/размер/)
})

test('retries JPEG quality without crossing the existing vision payload limit',async()=>{
 const good='/9j/'+ 'A'.repeat(20)
 const oversized='/9j/'+'A'.repeat(MAX_TIMI_VISION_BASE64)
 const qualities=[]
 const result=await fitTimiVisionJpeg(async quality=>{
  qualities.push(quality)
  return quality===.85?{uri:'large.jpg',base64:oversized}:{uri:'small.jpg',base64:good}
 },()=>true)
 assert.deepEqual(qualities,[.85,.62])
 assert.deepEqual(result,{uri:'small.jpg',base64:good})
 await assert.rejects(fitTimiVisionJpeg(async()=>({uri:'large.jpg',base64:oversized}),()=>true),/подготовить фото/)
})

test('does not publish an encoded attachment after the picker is cancelled',async()=>{
 let active=true
 let saves=0
 const result=await fitTimiVisionJpeg(async()=>{
  saves++
  active=false
  return {uri:'photo.jpg',base64:'/9j/'+'A'.repeat(20)}
 },()=>active)
 assert.equal(result,null)
 assert.equal(saves,1)
})

test('picker never requests source base64, and size is checked before bounded decode',()=>{
 const panel=readFileSync(new URL('../components/timi/TimiPanel.tsx',import.meta.url),'utf8')
 const photo=readFileSync(new URL('../lib/timiPhoto.ts',import.meta.url),'utf8')
 assert.match(panel,/quality:1,base64:false/)
 assert.match(panel,/await prepareTimiPhoto/)
 assert.match(photo,/requireTimiPhotoSize\(size\)[\s\S]*?ImageManipulator\.manipulate/)
 assert.match(photo,/maxWidth: TIMI_VISION_LONG_EDGE,[\s\S]*?maxHeight: TIMI_VISION_LONG_EDGE/)
 assert.match(panel,/size <= MAX_TIMI_TEXT_FILE_BYTES\)[\s\S]*?requireTimiTextFileSize\(size\)[\s\S]*?await file\.text\(\)/)
})