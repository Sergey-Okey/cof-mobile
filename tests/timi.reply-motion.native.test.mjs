import assert from 'node:assert/strict'
import test from 'node:test'
import {readFileSync} from 'node:fs'
import { timiReportSummary,timiRevealDelay,TIMI_REVEAL_DURATION } from '../components/timi/timiReplyPresentation.ts'

test('report summary never marks mixed or failed actions as wholly successful',()=>{
  assert.deepEqual(timiReportSummary([]),{confirmed:0,warnings:0,state:'unconfirmed'})
  assert.deepEqual(timiReportSummary([{kind:'warn'}]),{confirmed:0,warnings:1,state:'unconfirmed'})
  assert.deepEqual(timiReportSummary([{kind:'add'},{kind:'warn'}]),{confirmed:1,warnings:1,state:'partial'})
  assert.deepEqual(timiReportSummary([{kind:'complete'},{kind:'update'}]),{confirmed:2,warnings:0,state:'confirmed'})
})
test('new reply stagger is bounded even for long answers',()=>{
 assert.equal(timiRevealDelay(0),0)
 assert.equal(timiRevealDelay(1),24)
 assert.equal(timiRevealDelay(200),144)
 assert.ok(TIMI_REVEAL_DURATION+timiRevealDelay(200)<400)
})
test('history and cancelled requests do not fabricate new reveal or confirmed actions',()=>{
 const file=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8')
 const workspace=file('components/timi/TimiWorkspace.tsx'),message=file('components/timi/TimiMessage.tsx'),motion=file('components/timi/TimiRevealBlock.tsx'),provider=file('lib/timi.tsx')
 assert.match(workspace,/useState<\{id:string;token:string\}\|null>\(null\)/)
 assert.match(workspace,/if\(answer&&!answer.failed&&!regenerationError\) setRevealRun/)
 assert.match(workspace,/if\(answer && !manual.current\)/)
 assert.match(motion,/if\(!token\)\{progress.set\(1\);return\}/)
 assert.match(motion,/reduceMotion:ReduceMotion.System/)
 assert.match(provider,/if\(!invoked\)throw new Error/)
 assert.match(provider,/applied.push\(\.\.\.result.notes.filter\(note=>note.kind==='warn'\)\)/)
 assert.match(message,/if\(copied\)onCopyFeedback\?\.\(\)/)
 assert.match(workspace,/<TimiCopyToast[^>]+bottom=\{composerHeight\+space\[2\]\}/)
})
