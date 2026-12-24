import { useCallback, useEffect, useRef, useState } from 'react'
import { useIsFocused } from 'expo-router'

import { apiRead } from './api'
import { useSession } from './session'

// Temporarily hide purchase and upsell UI in the native client. Backend entitlement and quota remain authoritative.
export const NATIVE_SUBSCRIPTIONS_VISIBLE: boolean = false
export const SUBSCRIPTION_PRICE = 250
export const SUBSCRIPTION_OFFER_END = '2027-01-01T00:00:00+03:00'

export type SubscriptionEntitlement = {
  active: boolean
  expiresAt: string
  permanent?: boolean
  checkoutAvailable?: boolean
}

export function subscriptionActive(value: SubscriptionEntitlement | null, now = Date.now()) {
  return value?.active === true && (value.permanent === true || Date.parse(value.expiresAt) > now)
}

export function subscriptionLabel(value: SubscriptionEntitlement | null) {
  if (!subscriptionActive(value)) return 'Базовый тариф'
  if (value?.permanent) return 'Бессрочный доступ'
  return 'Подписка до ' + new Date(value!.expiresAt).toLocaleDateString('ru-RU', {
    day: 'numeric', month: 'long', year: 'numeric',
  })
}

// Account-bound read only. Unverified or stale results never grant access.
// Dev is fully local; never contact an account endpoint from Dev.
export function useSubscriptionAccess(enabled = true) {
  const { user, devMode } = useSession()
  const focused = useIsFocused()
  const account = enabled && focused && !devMode ? user?.id ?? '' : ''
  const pendingRequest = useRef<AbortController | null>(null)
  const [state, setState] = useState<{ account: string; pending: boolean; failed: boolean; entitlement: SubscriptionEntitlement | null }>({
    account: '', pending: false, failed: false, entitlement: null,
  })
  const refresh = useCallback(async () => {
    pendingRequest.current?.abort()
    if (!account) return
    const request = new AbortController()
    pendingRequest.current = request
    setState({ account, pending: true, failed: false, entitlement: null })
    try {
      const result = await apiRead<SubscriptionEntitlement>('/api/subscription/status', request)
      if (pendingRequest.current !== request || request.signal.aborted) return
      if (typeof result?.active !== 'boolean') throw new Error('Invalid entitlement')
      setState({ account, pending: false, failed: false, entitlement: result })
    } catch {
      if (pendingRequest.current === request) setState({ account, pending: false, failed: true, entitlement: null })
    } finally {
      if (pendingRequest.current === request) pendingRequest.current = null
    }
  }, [account])

  useEffect(() => {
    const timer = setTimeout(() => {
      if (account) void refresh()
      else setState({ account: '', pending: false, failed: false, entitlement: null })
    }, 0)
    return () => { clearTimeout(timer); const request = pendingRequest.current; pendingRequest.current = null; request?.abort() }
  }, [account, refresh])

  const matches = Boolean(account && state.account === account)
  const pending = Boolean(account && (!matches || state.pending))
  const failed = matches && state.failed
  const entitlement = matches && !pending && !failed ? state.entitlement : null
  return { pending, failed, entitlement, hasAccess: subscriptionActive(entitlement), refresh }
}
