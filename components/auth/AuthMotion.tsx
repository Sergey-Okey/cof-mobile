import { createContext, type ReactNode, useContext, useEffect, useMemo, useState } from 'react';
import { AccessibilityInfo, AppState, StyleSheet, View } from 'react-native';
import { type SharedValue, useFrameCallback, useSharedValue } from 'react-native-reanimated';

import { useSettings } from '@/lib/settings';
import { useTheme } from '@/lib/theme';

import { WAVE_STOPS } from './dot-wave';

type AuthMotionState = { width: number; height: number; phase: SharedValue<number>; running: boolean };
const Motion = createContext<AuthMotionState | null>(null);

export function useAuthMotion() {
  const value = useContext(Motion);
  if (!value) throw new Error('AuthMotion provider missing');
  return value;
}

export function AuthMotion({ children, visible }: { children: ReactNode; visible: boolean }) {
  const [size, setSize] = useState({ width: 0, height: 0 });
  const [reduce, setReduce] = useState(true);
  const [active, setActive] = useState(AppState.currentState !== 'background');
  const { settings } = useSettings();
  const { palette } = useTheme();
  const phase = useSharedValue(0);
  const running = visible && active && !reduce && settings.animationsEnabled;
  const clock = useFrameCallback(({ timeSincePreviousFrame }) => {
    'worklet';
    if (timeSincePreviousFrame === null) return;
    const step = Math.min(timeSincePreviousFrame, 50) * WAVE_STOPS / 15000;
    phase.set((phase.get() + step) % WAVE_STOPS);
  }, false);

  useEffect(() => {
    let alive = true;
    const motion = AccessibilityInfo.addEventListener('reduceMotionChanged', setReduce);
    const app = AppState.addEventListener('change', (state) => setActive(state === 'active'));
    AccessibilityInfo.isReduceMotionEnabled().then((enabled) => {
      if (alive) setReduce(enabled);
    }).catch(() => undefined);
    return () => { alive = false; motion?.remove(); app.remove(); };
  }, []);

  useEffect(() => {
    clock.setActive(running);
    return () => clock.setActive(false);
  }, [clock, running]);

  const value = useMemo(() => ({ ...size, phase, running }), [size, phase, running]);
  return (
    <Motion.Provider value={value}>
      <View
        style={[styles.root, { backgroundColor: palette.background }]}
        onLayout={({ nativeEvent: { layout } }) => {
          const width = Math.round(layout.width);
          const height = Math.round(layout.height);
          setSize((previous) => previous.width === width && previous.height === height
            ? previous : { width, height });
        }}
      >
        {children}
      </View>
    </Motion.Provider>
  );
}

const styles = StyleSheet.create({ root: { flex: 1 } });
