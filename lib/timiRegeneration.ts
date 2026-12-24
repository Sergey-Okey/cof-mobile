import type { TimiMessage } from './timi'

export function canReplayTimiUserMessage(message: Pick<TimiMessage, 'role' | 'text' | 'media'>) {
  return message.role === 'user' && !message.media && !message.text.trim().endsWith('\nФото')
}

export function timiRegenerationTarget(messages: TimiMessage[], answerId: string) {
  const answerIndex = messages.findIndex((entry) => entry.id === answerId && entry.role === 'agent')
  if (answerIndex < 1) return null
  for (let index = answerIndex - 1; index >= 0; index -= 1) {
    const source = messages[index]
    if (source.role !== 'user' || source.queued) continue
    const prompt = source.text.trim()
    // Photos are intentionally not saved in chat history.
    if (!prompt || !canReplayTimiUserMessage(source)) return null
    return { prompt, context: messages.slice(0, index) }
  }
  return null
}

export function replaceTimiAnswer(messages: TimiMessage[], answer: TimiMessage): TimiMessage[] {
  return messages.map((entry) => entry.role === 'agent' && entry.id === answer.id ? answer : entry)
}
