import { createContext, ReactNode, useCallback, useContext, useMemo } from 'react';
import { useColorScheme } from 'react-native';

import { colors, glass, lightColors, lightGlass, lightRanks, ranks } from '@/constants/theme';
import { updateSettings, useSettings } from '@/lib/settings';

export type ThemeMode = 'system' | 'dark' | 'light';
export type ResolvedTheme = 'dark' | 'light';

type ThemeValue = {
  mode: ThemeMode;
  resolved: ResolvedTheme;
  palette: typeof colors;
  glass: typeof glass;
  ranks: typeof ranks;
  // Акцент из настроек: не подменяет colors.accent глобально,
  // экраны используют его постепенно (точки-индикаторы, чипы).
  accent: string;
  setThemeMode: (mode: ThemeMode) => void;
};

const ThemeContext = createContext<ThemeValue | null>(null);

export function ThemeProvider({ children }: { children: ReactNode }) {
  // Режим и акцент приходят из настроек (AsyncStorage, lib/settings).
  const { settings } = useSettings();
  const setThemeMode = useCallback((mode: ThemeMode) => { void updateSettings({ theme: mode }); }, []);
  const mode = settings.theme;
  // 'system' разрешается по системной схеме; без схемы — тёмная (дефолт приложения).
  const scheme = useColorScheme();
  const resolved: ResolvedTheme = mode === 'system' ? (scheme ?? 'dark') : mode;

  const value = useMemo<ThemeValue>(() => {
    const light = resolved === 'light';
    // Как в вебе: первый пресет адаптивный — графит в тёмной теме становится белым,
    // иначе активные элементы (иконки, точки) были бы невидимы.
    const adaptive = settings.accentColor === '#2b2b2b';
    const accent = adaptive ? (light ? '#2b2b2b' : '#ffffff') : settings.accentColor;
    return {
      mode,
      resolved,
      palette: light ? lightColors : colors,
      glass: light ? lightGlass : glass,
      ranks: light ? lightRanks : ranks,
      accent,
      setThemeMode,
    };
  }, [resolved, mode, settings.accentColor, setThemeMode]);

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme(): ThemeValue {
  const value = useContext(ThemeContext);
  if (!value) throw new Error('ThemeProvider is missing');
  return value;
}
