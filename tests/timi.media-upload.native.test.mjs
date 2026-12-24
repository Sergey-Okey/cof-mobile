import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { TIMI_MAX_MEDIA_BYTES, TIMI_CHUNK_LIMIT, timiChunkBytes, uploadConfirmedChunks } from '../lib/timiMediaProtocol.ts'
const signal = () => new AbortController().signal
const defaults = { signal: signal(), offset: 0, chunkBytes: TIMI_CHUNK_LIMIT, recoverable: () => true, delay: async () => {}, progress: () => {} }
test('300 MiB transfers via 400 bounded confirmed chunks, no whole-file allocation', async () => {
  let chunks = 0, sent = 0
  const result = await uploadConfirmedChunks({ ...defaults, size: TIMI_MAX_MEDIA_BYTES, read: async (start,length) => {
    assert.equal(start,sent);assert.ok(length<=TIMI_CHUNK_LIMIT);return length
  }, put: async (start,length,chunk) => {assert.equal(length,chunk);chunks++;sent=start+length;return sent}, check: async()=>sent })
  assert.equal(result,TIMI_MAX_MEDIA_BYTES);assert.equal(chunks,400)
  await assert.rejects(uploadConfirmedChunks({...defaults,size:TIMI_MAX_MEDIA_BYTES+1,read:async()=>0,put:async()=>0,check:async()=>0}),/размер/)
  assert.equal(timiChunkBytes(1048576),TIMI_CHUNK_LIMIT)
})
test('lost response checks confirmed offset rather than resending committed bytes', async()=>{
  let sent=0, calls=0
  const result=await uploadConfirmedChunks({...defaults,size:20,chunkBytes:10,read:async(_,n)=>n,
    put:async(start,len)=>{calls++;sent=start+len;if(calls===1)throw new TypeError('network');return sent},
    check:async()=>sent})
  assert.equal(result,20);assert.equal(calls,2)
})
test('temporary failed request and status retry only the same offset',async()=>{
  let calls=0, checks=0;const offsets=[]
  const result=await uploadConfirmedChunks({...defaults,size:15,chunkBytes:10,read:async(_,n)=>n,
    put:async(start,len)=>{offsets.push(start);if(++calls===1)throw new TypeError('network');return start+len},
    check:async()=>{checks++;throw new TypeError('network')}})
  assert.equal(result,15);assert.deepEqual(offsets,[0,0,10]);assert.equal(checks,1)
})
test('mismatched offset stops and cancellation does not send the next fragment',async()=>{
  await assert.rejects(uploadConfirmedChunks({...defaults,size:20,chunkBytes:10,read:async()=>0,put:async()=>{throw new TypeError()},check:async()=>3}),/позиция/i)
  const controller=new AbortController();let calls=0
  await assert.rejects(uploadConfirmedChunks({...defaults,signal:controller.signal,size:20,chunkBytes:10,read:async()=>0,put:async(s,n)=>{calls++;controller.abort();return s+n},check:async()=>0}),/остановлена/)
  assert.equal(calls,1)
})
test('native upload reads bounded disk chunks, selects supported MIME, and only sends on explicit submit',()=>{
  const client=readFileSync(new URL('../lib/timiMediaUpload.ts',import.meta.url),'utf8')
  const panel=readFileSync(new URL('../components/timi/TimiPanel.tsx',import.meta.url),'utf8')
  const provider=readFileSync(new URL('../lib/timi.tsx',import.meta.url),'utf8')
  assert.match(client,/handle.readBytes\(length\)/)
  assert.match(client,/webFile.slice\(offset, offset \+ length\).arrayBuffer/)
  assert.match(client,/uploadConfirmedChunks/)
  assert.match(client,/X-Attachment-Offset/)
  assert.match(panel,/base64: false/)
  assert.match(panel,/analyzeAttachment\(selected, submitted\)/)
  assert.match(provider,/onProgress|sent, total/)
  assert.match(provider,/if \(id\) void deleteTimiMedia\(id\)/)
})

import { canReplayTimiUserMessage, timiRegenerationTarget } from '../lib/timiRegeneration.ts'
import { timiHistory } from '../lib/timiPresentation.ts'
test('expired file, video and photo cannot be silently edited or regenerated as plain text',()=>{
  for(const media of ['file','video','photo']){
    const user={id:'u',role:'user',text:'Question about attachment',media}
    const answer={id:'a',role:'agent',text:'Result'}
    assert.equal(canReplayTimiUserMessage(user),false)
    assert.equal(timiRegenerationTarget([user,answer],'a'),null)
    assert.match(timiHistory([user,answer])[0].text,/оригинал в истории недоступен/)
  }
  assert.equal(canReplayTimiUserMessage({role:'user',text:'Question'}),true)
})
