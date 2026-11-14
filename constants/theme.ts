// Значения перенесены из веб-токенов carbon-core: assets/styles/tokens/_colors.scss и _motion.scss.
export const colors = {
  background: '#121212',
  surface: '#1e1e1e',
  surface2: '#252525',
  surface3: '#2c2c2c',
  border: '#2a2a2a',
  uiBorder: 'rgba(255,255,255,0.08)',
  text: '#d6d6d6',
  textSecondary: '#adadad',
  textMuted: '#9a9a9a',
  textInverse: '#121212',
  accent: '#d6d6d6',
  success: '#4caf7f',
  warning: '#f59e0b',
  danger: '#ff4d4d',
};

// Светлая палитра: .light-theme из _colors.scss.
export const lightColors = {
  background: '#f5f5f5',
  surface: '#ffffff',
  surface2: '#f0f0f0',
  surface3: '#e8e8e8',
  border: '#4d4d4d',
  uiBorder: 'rgba(0,0,0,0.12)',
  text: '#2b2b2b',
  textSecondary: '#4a4a4a',
  textMuted: '#5c5c5c',
  textInverse: '#f5f5f5',
  accent: '#2b2b2b',
  success: '#008844',
  warning: '#b87400',
  danger: '#cc0000',
};

export const radius = {
  sm: 8,
  md: 16,
  lg: 24,
  agent: 44,
  pill: 999,
};

export const space = {
  1: 4,
  2: 8,
  3: 12,
  4: 16,
  5: 20,
  6: 24,
  7: 28,
  8: 32,
  9: 36,
  10: 40,
  11: 44,
  12: 48,
};

export const type = {
  xs: 12,
  sm: 14,
  md: 16,
  lg: 18,
  xl: 20,
  '2xl': 24,
  '3xl': 32,
};

export const weight = {
  normal: '400' as const,
  medium: '500' as const,
  semibold: '600' as const,
  bold: '700' as const,
};

export const leading = {
  tight: 1.25,
  normal: 1.5,
};

export const ranks = {
  bronze: '#c08a52',
  silver: '#b0b0b0',
  gold: '#c9b06a',
  platinum: '#c8c6c2',
};

export const lightRanks = {
  bronze: '#9a6230',
  silver: '#8e8e8e',
  gold: '#b88700',
  platinum: '#9f9f9f',
};

// Стекло: --glass-surface/--glass-surface-strong/--glass-border/--glass-filter из _colors.scss.
export const glass = {
  surface: 'rgba(30,30,30,0.42)',
  surfaceStrong: 'rgba(30,30,30,0.78)',
  border: 'rgba(255,255,255,0.08)',
  blur: 20,
};

export const lightGlass = {
  surface: 'rgba(255,255,255,0.90)',
  surfaceStrong: 'rgba(255,255,255,0.92)',
  border: 'rgba(0,0,0,0.12)',
  blur: 20,
};

// Движение из _motion.scss: длительности в мс, кривые — точки cubic-bezier для Easing.bezier.
export const motion = {
  durationFast: 150,
  durationNormal: 300,
  durationSlow: 450,
  durationEmphasized: 550,
  easeStandard: [0.2, 0, 0, 1] as const,
  easeEmphasized: [0.16, 1, 0.3, 1] as const,
};
