const KEYBOARD_GAP = 6

// iOS reports the keyboard top in screen coordinates. Android's root resizes.
export function timiDockBottom(platform: string, windowHeight: number, keyboardTop: number | null, tabOffset: number) {
  if (keyboardTop === null) return tabOffset
  if (platform === 'android') return KEYBOARD_GAP
  if (platform !== 'ios' || keyboardTop <= 0 || keyboardTop >= windowHeight) return tabOffset
  return windowHeight - keyboardTop + KEYBOARD_GAP
}
