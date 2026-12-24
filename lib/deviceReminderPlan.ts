export const DEVICE_REMINDER_SCOPE = 'cof-personal-reminder-v1'
export const DEVICE_REMINDER_LIMIT = 20

export type ServerReminder = { id: string; at: string }
export type LocalReminder = { identifier: string; data?: Record<string, unknown> | null }

export function planDeviceReminders(owner: string | null, input: readonly ServerReminder[] | null, existing: readonly LocalReminder[], now: number) {
  const planned = new Map<string, { id: string; at: number }>()
  if (owner && input) {
    for (const item of input) {
      if (!item || typeof item.id !== 'string' || !/^[a-z0-9_-]{1,64}$/iu.test(item.id) || typeof item.at !== 'string') continue
      const at = Date.parse(item.at)
      if (!Number.isFinite(at) || at <= now + 1500) continue
      const earliest = planned.get(item.id)
      if (!earliest || earliest.at > at) planned.set(item.id, { id: item.id, at })
    }
  }
  const slots = new Map(Array.from(planned).sort((a, b) => a[1].at - b[1].at || a[0].localeCompare(b[0])).slice(0, DEVICE_REMINDER_LIMIT))
  const cancel: string[] = []
  for (const entry of existing) {
    const data = entry.data
    if (data?.scope !== DEVICE_REMINDER_SCOPE) continue
    if (!owner || data.owner !== owner) { cancel.push(entry.identifier); continue }
    if (!input) continue // A network failure is not a request to cancel reminders.
    const expected = typeof data.id === 'string' ? slots.get(data.id) : undefined
    if (!expected || expected.at !== data.at) cancel.push(entry.identifier)
    else slots.delete(expected.id)
  }
  return { cancel, add: [...slots.values()] }
}
