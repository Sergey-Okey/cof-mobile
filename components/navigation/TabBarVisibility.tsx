import { createContext, type ReactNode, useContext, useEffect, useMemo, useState } from 'react'

import { ReduceMotion, type SharedValue, useSharedValue, withSpring } from 'react-native-reanimated'
import { useSettings } from '@/lib/settings'

type Visibility = { hidden: boolean; setHidden: (hidden: boolean) => void; progress: SharedValue<number> }
const TabBarVisibility = createContext<Visibility | null>(null)

export function TabBarVisibilityProvider({ children }: { children: ReactNode }) {
  const [hidden, setHidden] = useState(false)
  const { settings } = useSettings()
  const progress = useSharedValue(0)
  useEffect(() => {
    progress.set(settings.animationsEnabled ? withSpring(hidden ? 1 : 0, { damping: 24, stiffness: 340, overshootClamping: true, reduceMotion: ReduceMotion.System }) : hidden ? 1 : 0)
  }, [hidden, progress, settings.animationsEnabled])
  const value = useMemo(() => ({ hidden, setHidden, progress }), [hidden, progress])
  return <TabBarVisibility.Provider value={value}>{children}</TabBarVisibility.Provider>
}

export function useTabBarVisibility() {
  const visibility = useContext(TabBarVisibility)
  if (!visibility) throw new Error('TabBarVisibilityProvider is missing')
  return visibility
}
