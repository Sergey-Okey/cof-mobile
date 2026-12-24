import { StyleSheet, View } from 'react-native'
import Svg, { Path } from 'react-native-svg'
import Animated, {
  cancelAnimation, Easing, ReduceMotion, type SharedValue, useAnimatedProps, useAnimatedReaction,
  useReducedMotion, useSharedValue, withTiming,
} from 'react-native-reanimated'

import { useSettings } from '@/lib/settings'
import { useTheme } from '@/lib/theme'
import { colorMix } from './timiTheme'
import {
  interpolateRecordingLevels, recordingLevels, recordingWavePath, RECORDING_HEIGHT, RECORDING_WIDTH,
} from './timiRecordingGeometry'

const AnimatedPath = Animated.createAnimatedComponent(Path)
const MID = RECORDING_HEIGHT / 2

// Open UI 1791171226 and 1369893032: keep the measured recording indicator
// at the input anchor. Smooth between real meter readings, never a fake loop.
export function TimiRecordingWave({ samples, active = true }: { samples: SharedValue<number[]>; active?: boolean }) {
  const { palette, accent } = useTheme()
  const { settings } = useSettings()
  const systemReduced = useReducedMotion()
  const quiet = systemReduced || !settings.animationsEnabled
  const from = useSharedValue(recordingLevels([]))
  const to = useSharedValue(recordingLevels([]))
  const blend = useSharedValue(1)

  useAnimatedReaction(
    () => active ? samples.get() : [],
    incoming => {
      const next = recordingLevels(incoming)
      if (quiet || (active && incoming.length === 0)) {
        cancelAnimation(blend)
        from.set(next)
        to.set(next)
        blend.set(1)
        return
      }
      // Rapid meter updates can interrupt a transition. Resume from what is
      // actually visible rather than jumping back to the last target.
      const current = interpolateRecordingLevels(from.get(), to.get(), blend.get())
      cancelAnimation(blend)
      from.set(current)
      to.set(next)
      blend.set(0)
      blend.set(withTiming(1, { duration: active ? 50 : 150, easing: Easing.linear, reduceMotion: ReduceMotion.System }))
    },
    [quiet, active],
  )
  const meter = useAnimatedProps(() => ({
    d: recordingWavePath(quiet ? recordingLevels(active ? samples.get() : [])
      : interpolateRecordingLevels(from.get(), to.get(), blend.get()), quiet),
  }))
  return (
    <View pointerEvents="none" style={styles.root} testID="timi-recording-wave"
      accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Svg width="100%" height={RECORDING_HEIGHT} viewBox={'0 0 ' + RECORDING_WIDTH + ' ' + RECORDING_HEIGHT}
        preserveAspectRatio="none">
        <Path d={'M0 ' + MID + ' H' + RECORDING_WIDTH} stroke={palette.textSecondary}
          strokeWidth={0.75} opacity={0.24} />
        <AnimatedPath animatedProps={meter} fill="none" stroke={colorMix(palette.text, accent, 78)}
          strokeWidth={quiet ? 2 : 2.7} strokeLinecap="round" />
      </Svg>
    </View>
  )
}

const styles = StyleSheet.create({
  root: { flex: 1, minWidth: 0, height: RECORDING_HEIGHT, justifyContent: 'center' },
})
