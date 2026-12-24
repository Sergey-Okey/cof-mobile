/** Web-only alert state. No callback runs until a real button is chosen. */
export type AppAlertButton = {
  text?: string
  onPress?: () => unknown
  style?: 'default' | 'cancel' | 'destructive'
  isPreferred?: boolean
}
export type AppAlertOptions = {
  cancelable?: boolean
  onDismiss?: () => void
  userInterfaceStyle?: 'unspecified' | 'light' | 'dark'
}
export type AppAlertRequest = {
  id: number
  title: string
  message?: string
  buttons: readonly AppAlertButton[]
  options?: AppAlertOptions
}

export function createAlertQueue() {
  let serial = 0
  let active: AppAlertRequest | null = null
  const pending: AppAlertRequest[] = []
  const listeners = new Set<() => void>()
  function publish(value: AppAlertRequest | null) {
    active = value
    for (const listener of [...listeners]) listener()
  }
  function advance() {
    publish(pending.shift() ?? null)
  }
  return {
    getSnapshot: () => active,
    subscribe(listener: () => void) {
      listeners.add(listener)
      return () => { listeners.delete(listener) }
    },
    enqueue(title: string, message?: string, buttons?: AppAlertButton[], options?: AppAlertOptions) {
      const request: AppAlertRequest = {
        id: ++serial, title, message,
        buttons: buttons?.length ? buttons.map(button => ({ ...button })) : [{ text: 'OK' }],
        options: options ? { ...options } : undefined,
      }
      if (active) pending.push(request)
      else publish(request)
      return request.id
    },
    choose(id: number, index: number) {
      if (!active || active.id !== id || !Number.isInteger(index)) return false
      const choice = active.buttons[index]
      if (!choice) return false
      // Consume before running callbacks: repeat presses, cancellation and nested alerts are safe.
      advance()
      choice.onPress?.()
      return true
    },
    dismiss(id: number) {
      if (!active || active.id !== id || !active.options?.cancelable) return false
      const callback = active.options.onDismiss
      advance()
      callback?.()
      return true
    },
  }
}
