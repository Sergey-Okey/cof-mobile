import { createContext, ReactNode, useContext, useMemo, useState } from 'react';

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
  // Режим хранится только в памяти: персист выбора — отдельная задача.
  const [mode, setThemeMode] = useState<ThemeMode>('system');

  // Временно фиксируем dark: экраны и хром ещё на статичной тёмной палитре,
  // светлая тема вернётся в T10 после миграции экранов на useTheme.
  const resolved = 'dark' as ResolvedTheme;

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
