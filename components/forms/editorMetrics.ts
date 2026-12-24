import { radius, space } from '@/constants/theme'

/** One concentric geometry for all creation, edit and management sheets. */
export const EDITOR_INSET = space[5]
export const EDITOR_CONTROL_RADIUS = Math.max(0, radius.outerPanel - EDITOR_INSET)
export function editorInnerRadius(padding: number) {
  return Math.max(0, EDITOR_CONTROL_RADIUS - padding)
}
