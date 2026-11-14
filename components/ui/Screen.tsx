import { ComponentRef, createContext, ReactNode, RefObject, useContext, useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { BlurTargetView } from 'expo-blur';

import { space } from '@/constants/theme';
import { useTheme } from '@/lib/theme';

type BlurTarget = RefObject<ComponentRef<typeof View> | null>;

const BlurTargetContext = createContext<BlurTarget | null>(null);

// GlassCard берёт target отсюда: на Android blur размывает содержимое экрана.
export function useBlurTarget(): BlurTarget | null {
  return useContext(BlurTargetContext);
}

export function Screen({ children }: { children: ReactNode }) {
  const { palette } = useTheme();
  const [targetNode, setTargetNode] = useState<ComponentRef<typeof View> | null>(null);
  // Ref родителя прикрепляется после componentDidMount дочернего BlurView,
  // а пакет ловит смену target только по новой ссылке ref-объекта.
  // Поэтому узел хранится в state и объект пересоздаётся при прикреплении.
  const blurTarget = useMemo<BlurTarget>(() => ({ current: targetNode }), [targetNode]);

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: palette.background }]} edges={['top', 'left', 'right']}>
      <BlurTargetView ref={setTargetNode} style={styles.inner}>
        <BlurTargetContext.Provider value={blurTarget}>{children}</BlurTargetContext.Provider>
      </BlurTargetView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
  },
  inner: {
    flex: 1,
    paddingHorizontal: space[5],
  },
});
