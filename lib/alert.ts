import { Alert as NativeAlert, Platform } from 'react-native'
import { createAlertQueue } from './alertQueue'

/** Actual OS alert on device; the RN Web implementation is a no-op, so only web uses the visual host. */
export const webAlertQueue = createAlertQueue()
export const Alert = {
  alert(...args: Parameters<typeof NativeAlert.alert>) {
    if (Platform.OS === 'web') {
      const [title, message, buttons, options] = args
      const actions = buttons?.map(({ onPress, ...button }) => ({ ...button,
        onPress: typeof onPress === 'function' ? () => Reflect.apply(onPress, undefined, []) : undefined,
      }))
      const onDismiss = options?.onDismiss; const config = options ? { ...options, onDismiss: typeof onDismiss === 'function'
        ? () => Reflect.apply(onDismiss, undefined, []) : undefined } : undefined
      webAlertQueue.enqueue(title ?? '', message ?? undefined, actions, config)
      return
    }
    NativeAlert.alert(...args)
  },
}
