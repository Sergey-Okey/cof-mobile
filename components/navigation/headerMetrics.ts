import { createContext, useContext, type ComponentRef, type RefObject } from 'react'
import type { View } from 'react-native'
import { space } from '@/constants/theme'

export const TAB_HEADER_PANEL_HEIGHT = 50
export const TAB_HEADER_HEIGHT = TAB_HEADER_PANEL_HEIGHT + 2 * space[2]


// The overlay height includes the real header and any active notification toast.
// Every tab pads content without clipping its full scroll viewport.
export const HeaderOverlayInsetContext = createContext(0)
export const useHeaderOverlayInset = () => useContext(HeaderOverlayInsetContext)

// These are the two actual island views, not the transparent header wrapper.
export type HeaderObstacleRef = RefObject<ComponentRef<typeof View> | null>
export const HeaderObstacleRefsContext = createContext<readonly HeaderObstacleRef[]>([])
export const useHeaderObstacleRefs = () => useContext(HeaderObstacleRefsContext)
