import { createContext, ReactNode, useContext, useMemo, useState } from 'react';
import { useColorScheme } from 'react-native';

import { colors, glass, lightColors, lightGlass, lightRanks, ranks } from '@/constants/theme';

export type ThemeMode = 'system' | 'dark' | 'light';
export type ResolvedTheme = 'dark' | 'light';

type ThemeValue = {
  mode: ThemeMode;
  resolved: ResolvedTheme;
  palette: typeof colors;
  glass: typeof glass;
  ranks: typeof ranks;
  setThemeMode: (mode: ThemeMode) => void;
};

const ThemeContext = createContext<ThemeValue | null>(null);

export function ThemeProvider({ children }: { children: ReactNode }) {
  const systemScheme = useColorScheme();
  // Режим хранится только в памяти: персист выбора — отдельная задача.
  const [mode, setThemeMode] = useState<ThemeMode>('system');

  // Веб по умолчанию тёмный: null от useColorScheme тоже трактуем как dark.
  const resolved: ResolvedTheme = mode === 'system' ? (systemScheme === 'light' ? 'light' : 'dark') : mode;

  const value = useMemo<ThemeValue>(() => {
    const light = resolved === 'light';
    return {
      mode,
      resolved,
      palette: light ? lightColors : colors,
      glass: light ? lightGlass : glass,
      ranks: light ? lightRanks : ranks,
      setThemeMode,
    };
  }, [mode, resolved]);

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme(): ThemeValue {
  const value = useContext(ThemeContext);
  if (!value) throw new Error('ThemeProvider is missing');
  return value;
}