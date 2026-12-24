import { ReactNode, useMemo } from 'react'
import { PanResponder, Platform, StyleSheet, View } from 'react-native'
import { useRouter } from 'expo-router'
import { shouldCaptureBackSwipe, shouldCompleteBackSwipe } from '@/lib/swipeBack'

type SwipeBackProps = {
  onBack?: () => void
  enabled?: boolean
  children: ReactNode
}

// A narrow directional fallback for in-place authentication steps and web.
// Native routes (including settings details) have the real stack gesture.
// Android's own system back gesture is handled by BackHandler in AuthPanel.
export function SwipeBack({ onBack, enabled = true, children }: SwipeBackProps) {
  const router = useRouter()
  const active = enabled && Platform.OS !== 'android' && (Boolean(onBack) || Platform.OS === 'web')
  const responder = useMemo(() => PanResponder.create({
    onMoveShouldSetPanResponderCapture: (_event, gesture) => active && shouldCaptureBackSwipe(gesture),
    onPanResponderRelease: (_event, gesture) => {
      if (!active || !shouldCompleteBackSwipe(gesture)) return
      if (onBack) onBack()
      else if (router.canGoBack()) router.back()
    },
  }), [active, onBack, router])

  return <View style={styles.fill} {...(active ? responder.panHandlers : {})}>{children}</View>
}

const styles = StyleSheet.create({ fill: { flex: 1 } })