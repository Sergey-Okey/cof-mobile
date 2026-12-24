import { radius } from '@/constants/theme'

export const ACTION_BUTTON_HEIGHT = 58
export const ACTION_BUTTON_RADIUS = radius.md

// Concentric inset: outer radius minus the shared button radius.
export const ACTION_BUTTON_PANEL_INSET = radius.outerPanel - ACTION_BUTTON_RADIUS
