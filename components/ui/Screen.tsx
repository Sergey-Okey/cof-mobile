import { ComponentRef, createContext, ReactNode, RefObject, useContext, useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import { Platform, StyleSheet, View } from 'react-native';
import { useIsFocused } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { BlurTargetView } from 'expo-blur';

import { SwipeBack } from '@/components/ui/SwipeBack';
import { space } from '@/constants/theme';
import { useTheme } from '@/lib/theme';

type BlurTarget = RefObject<ComponentRef<typeof View> | null>;

const BlurTargetContext = createContext<BlurTarget | null>(null);

// On Android the screen supplies a shared blur target for cards and floating controls.
export function useBlurTarget(): BlurTarget | null {
  return useContext(BlurTargetContext);
}

// Глобальный реестр активного blurTarget: таб-бар живёт ВНЕ Screen,
// поэтому контекст ему недоступен. Экран при фокусе регистрирует свой
// target, при уходе — снимает; бар читает актуальное значение отсюда.
let activeBlurTarget: BlurTarget | null = null;
const listeners = new Set<() => void>();

function notify() {
  for (const listener of listeners) listener();
}

export function setActiveBlurTarget(target: BlurTarget) {
  activeBlurTarget = target;
  notify();
}

export function clearActiveBlurTarget(target: BlurTarget) {
  // Снимаем только свой target: при смене вкладок новый экран может
  // успеть зарегистрироваться до размонтирования старого.
  if (activeBlurTarget === target) {
    activeBlurTarget = null;
    notify();
  }
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function getActiveBlurTarget(): BlurTarget | null {
  return activeBlurTarget;
}

export function useActiveBlurTarget(): BlurTarget | null {
  return useSyncExternalStore(subscribe, getActiveBlurTarget, getActiveBlurTarget);
}

// safeTop={false}: экран живёт под общей шапкой таб-шелла, верхний инсет
// уже съеден SafeAreaView в app/(tabs)/_layout.
export function Screen({ children, safeTop = true, horizontalInset = space[3], swipeBack = false, transparent = false }: { children: ReactNode; safeTop?: boolean; horizontalInset?: number; swipeBack?: boolean; transparent?: boolean }) {
  const { palette } = useTheme();
  const [targetNode, setTargetNode] = useState<ComponentRef<typeof View> | null>(null);
  // Ref родителя прикрепляется после componentDidMount дочернего BlurView,
  // а пакет ловит смену target только по новой ссылке ref-объекта.
  // Поэтому узел хранится в state и объект пересоздаётся при прикреплении.
  const blurTarget = useMemo<BlurTarget>(() => ({ current: targetNode }), [targetNode]);
  // Привязка к фокусу: react-navigation держит неактивные вкладки смонтированными,
  // поэтому обычного mount/unmount мало — реестр должен следовать за фокусом.
  const focused = useIsFocused();

  // Регистрация target для стеклянных поверхностей вне Screen (таб-бар).
  useEffect(() => {
    if (!focused || Platform.OS !== 'android') return;
    setActiveBlurTarget(blurTarget);
    return () => clearActiveBlurTarget(blurTarget);
  }, [blurTarget, focused]);

  const content = swipeBack && Platform.OS === 'web' ? <SwipeBack>{children}</SwipeBack> : children;
  return (
    <SafeAreaView
      style={[styles.safe, { backgroundColor: transparent ? 'transparent' : palette.background }]}
      edges={safeTop ? ['top', 'left', 'right'] : []}
    >
      {Platform.OS === 'android' ? <BlurTargetView ref={setTargetNode} style={[styles.inner, { paddingHorizontal: horizontalInset }]}>
        <BlurTargetContext.Provider value={blurTarget}>
          {content}
        </BlurTargetContext.Provider>
      </BlurTargetView> : <View style={[styles.inner, { paddingHorizontal: horizontalInset }]}>{content}</View>}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
  },
  inner: {
    flex: 1,
  },
});
