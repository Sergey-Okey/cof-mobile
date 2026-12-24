export type TimiQuota = { limit: 3; remaining: number | null; resetAt: number }
export type TimiPhase = 'context' | 'model' | 'search' | 'sources' | 'tools' | 'plan' | 'apply'
export type TimiProgress = { phase: TimiPhase; label: string; icon: string }
const phases: Record<TimiPhase, [string,string]> = {
  context: ['Собираю контекст…', 'layers'], model: ['Готовлю ответ…', 'brain'],
  search: ['Ищу информацию…', 'search'], sources: ['Изучаю источники…', 'book'],
  tools: ['Проверяю данные…', 'settings'], plan: ['Составляю план…', 'target'],
  apply: ['Вношу изменения…', 'list'],
}
export function timiProgress(phase: unknown, label?: unknown, icon?: unknown): TimiProgress {
  const valid = typeof phase === 'string' && Object.prototype.hasOwnProperty.call(phases, phase) ? phase as TimiPhase : 'context'
  const [base, fallback] = phases[valid]
  const safeLabel = typeof label === 'string' && label.trim().length > 4 && label.length <= 80 && !/[<>]/.test(label) ? label.trim() : base
  const allowed = ['sparkles','target','flame','clock','chart','wallet','heart','star','list','calendar','zap','rocket','leaf','search','book','users','briefcase','map','settings','layers','shield','arrow-right','pause','help','brain']
  return { phase: valid, label: safeLabel, icon: typeof icon === 'string' && allowed.includes(icon) ? icon : fallback }
}
export function timiRequestId() {
  // This is a correlation ID only. The server independently scopes status by actor.
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, c => {
    const n = Math.floor(Math.random() * 16)
    return (c === 'x' ? n : (n & 3) | 8).toString(16)
  })
}
export function timiHistory(messages: {role: string; text: string; queued?: boolean; failed?: boolean; id: string; question?: string|null; options?: {label:string}[]; media?: 'file'|'video'|'photo';}[], exclude?: string) {
  return messages.filter(m => !m.queued && !m.failed && m.id !== exclude).slice(-20).map(m => {
    const question = m.question?.trim()
    const menu = m.options?.map((option,i) => (i+1)+'. '+option.label).join('\n')
    const mediaNote = m.role === 'user' && (m.media || m.text.trim().endsWith('\nФото')) ? '[Вложение обработано отдельным запросом; оригинал в истории недоступен.]' : ''
    const pieces = [...(mediaNote ? [mediaNote] : []), m.text, ...(question && !m.text.includes(question) ? [question] : []), ...(question && menu && !m.text.includes(menu) ? [menu] : [])]
    return {role: m.role === 'agent' ? 'assistant' : 'user', text: pieces.join('\n').slice(0, m.role === 'agent' ? 4700 : 2000)}
  })
}
export function accountTimiScope(input:string, previousUser='', previousAssistant='', noBoard=false):boolean{
  const request=input.trim()==='Подтверждаю действие'&&/подтверди|подтверждаю действие/iu.test(previousAssistant)?previousUser:input
  if (/(?:на|в|с)\s+(?:(?:этой|текущей|активной|моей)\s+)?доск/iu.test(request))return false
  if(/(?:обнули|сбрось|очисти)\s+(?:(?:всю|мою|все|всё|личную)\s+)?(?:аналитику|статистику|историю выполнений|уровни|прогресс)/iu.test(request))return true
  const habit=/привыч|каждый день|ежедневно/iu.test(request)
  const task=/задач/iu.test(request)
  if(/(?:создай|добавь|запиши|заведи|поставь)\s+/iu.test(request))return habit||(noBoard&&task)
  return (habit||task)&&/(?:переименуй|измени|обнови|отредактируй|перенеси|отметь|закрой|удали|убери|очисти|архивируй|заархивируй|верни|восстанови|переоткрой)\s+/iu.test(request)
}
export function quotaLocked(quota: TimiQuota | null) { return quota?.remaining === 0 }
