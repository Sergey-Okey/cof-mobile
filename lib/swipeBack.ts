// Only for in-place auth stages (which are not independent routes) and web.
// Real iOS pushed routes must use native-stack's UIKit interactive pop gesture.
export type SwipeBackGesture = { x0: number; dx: number; dy: number; vx: number }
const EDGE = 26
const CAPTURE = 12
const DOMINANCE = 1.6

export function shouldCaptureBackSwipe(gesture: SwipeBackGesture) {
  return gesture.x0 >= 0 && gesture.x0 <= EDGE &&
    gesture.dx >= CAPTURE && gesture.dx > Math.abs(gesture.dy) * DOMINANCE
}

export function shouldCompleteBackSwipe(gesture: SwipeBackGesture) {
  return shouldCaptureBackSwipe(gesture) &&
    (gesture.dx >= 64 || (gesture.dx >= 24 && gesture.vx >= 0.5))
}