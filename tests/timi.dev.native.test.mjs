import test from 'node:test'
import assert from 'node:assert/strict'
import { registerHooks } from 'node:module'
import { readFileSync } from 'node:fs'

// The native project uses Metro's extensionless relative TS imports.
const hooks = registerHooks({
  resolve(specifier, context, next) {
    try { return next(specifier, context) }
    catch (error) {
      if (error.code !== 'ERR_MODULE_NOT_FOUND' || !specifier.startsWith('./') || /\.[a-z]+$/i.test(specifier)) throw error
      return next(specifier + '.ts', context)
    }
  },
})
globalThis.__DEV__ = true
const { createDevWorkspace, devTimiResponse, DEV_TIMI_PREFIX } = await import('../lib/devMode.ts')
hooks.deregister()

test('local Dev replies show actual fixtures without pretending to be an AI model', () => {
  const data = createDevWorkspace(new Date(2026, 11, 24))
  for (const [command, kind] of [['Задачи','tasks'], ['Привычки','habits'], ['Календарь','calendar'], ['Статистика','stats'], ['Доски','boards']]) {
    const reply = devTimiResponse(command, data)
    assert.equal(reply.liveWidget, kind)
    assert.ok(reply.text.startsWith(DEV_TIMI_PREFIX))
    assert.equal(reply.actions, undefined)
  }
  const plan = devTimiResponse('С чего начать проект?', data)
  assert.equal(plan.widget.items[0].label, 'Набросать первый план')
  data.tasks.tasks[1].done = true
  assert.ok(devTimiResponse('С чего начать проект?', data).widget.items.every(item => item.label !== 'Набросать первый план'))
  assert.match(devTimiResponse('Файл «sample.txt»:\nтекст', data).text, /Анализ моделью недоступен/)
  assert.match(devTimiResponse('Что значит слово?', data).text, /не модель/)
})

test('Dev does not reuse an account history or send photo and audio to the server', () => {
  const source = name => readFileSync(new URL('../' + name, import.meta.url), 'utf8')
  const timi = source('lib/timi.tsx')
  const voice = source('lib/useTimiVoice.ts')
  const panel = source('components/timi/TimiPanel.tsx')
  assert.match(timi, /devMode \? CHATS_KEY \+ ':local-dev'/)
  assert.match(timi, /if \(devMode\) \{\s*appendMessage\(\{ id: nextId\(\), role: 'agent', \.\.\.devTimiResponse/)
  assert.match(timi, /Фото выбрано локально\. Анализ не выполнен, снимок не отправлен на сервер/)
  assert.match(voice, /if \(session.localOnly\) \{[\s\S]*?return[\s\S]*?file\.base64\(\)/)
  assert.match(voice, /if \(!session.localOnly && !available.current\)/)
  assert.match(panel, /const canPickPhoto=devMode \|\|/)
  assert.match(panel, /canPickPhoto=\{canPickPhoto\}/)
  assert.match(panel, /if \(loadingFile \|\| !canPickPhoto\) return/)
})