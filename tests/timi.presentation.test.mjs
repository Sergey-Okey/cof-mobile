import assert from 'node:assert/strict'
import test from 'node:test'
import { timiRequestId, timiProgress, quotaLocked, timiHistory, accountTimiScope } from '../lib/timiPresentation.ts'
import { parseTimiBlocks, parseTimiInline } from '../lib/timiTextFormat.ts'
test('progress is correlated, semantic, and renders no markup or success marker', ()=>{
  assert.match(timiRequestId(), /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/)
  assert.notEqual(timiRequestId(),timiRequestId())
  assert.deepEqual(timiProgress('search','Ищу материалы…','book'),{phase:'search',label:'Ищу материалы…',icon:'book'})
  assert.equal(timiProgress('model','<script>','check').icon,'brain')
  assert.equal(timiProgress('toString').phase,'context')
})
test('subscription lock is true only after quota is exhausted',()=>{
  assert.equal(quotaLocked(null),false)
  assert.equal(quotaLocked({limit:3,remaining:null,resetAt:0}),false)
  assert.equal(quotaLocked({limit:3,remaining:0,resetAt:123}),true)
})
test('history excludes failed and queued entries and retains numbered choices',()=>{
  const list=[{id:'one',role:'agent',text:'Первый вопрос',question:'Выбери',options:[{label:'Да'},{label:'Нет'}]},{id:'failed',role:'agent',text:'error',failed:true},{id:'queued',role:'user',text:'queued',queued:true}]
  assert.equal(timiHistory(list).length,1)
  assert.match(timiHistory(list)[0].text,/1\. Да\n2\. Нет/)
})
test('account scope follows confirmed personal operation, not board operation',()=>{
  assert.equal(accountTimiScope('Сбрось аналитику'),true)
  assert.equal(accountTimiScope('Подтверждаю действие','Сбрось аналитику','Подтверди'),true)
  assert.equal(accountTimiScope('Удалить задачу на текущей доске'),false)
  assert.equal(accountTimiScope('Создай задачу','','',false),false)
  assert.equal(accountTimiScope('Создай задачу','','',true),true)
})
test('native markdown remains structured without markup execution',()=>{
  const blocks=parseTimiBlocks('# План\n\n1. Первый\n2. Второй\n\n> [!TIP]\n> Совет')
  assert.deepEqual(blocks.map(b=>b.kind),['heading','list','callout'])
  assert.deepEqual(parseTimiInline('**Привет** мир'),[{kind:'bold',text:'Привет'},{kind:'plain',text:' мир'}])
})

test('safe HTTPS links are rendered as readable labels; dangerous schemes remain inert',()=>{
  assert.deepEqual(parseTimiInline('[Документ](https://example.org/plan)'),[{kind:'link',text:'Документ',url:'https://example.org/plan'}])
  assert.ok(parseTimiInline('[Документ](javascript:alert(1))').every(part=>part.kind!=='link'))
  assert.ok(parseTimiInline('[Документ](https://user:pass@example.org/)').every(part=>part.kind!=='link'))
})
