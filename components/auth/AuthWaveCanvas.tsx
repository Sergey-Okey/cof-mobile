import type { ReactNode } from 'react';
import type { SharedValue } from 'react-native-reanimated';
import type { WaveTouch } from './AuthTouchRipple';

export type AuthWaveBlur = { top: SharedValue<number>; height: SharedValue<number>; scrollY: SharedValue<number>; radius: number; strength: number };

export type AuthWaveCanvasProps = {
  width: number; height: number; ink: string; surface: string; phase: SharedValue<number>;
  running: boolean; markCenterY?: number; touch?: WaveTouch; blur?: AuthWaveBlur; fallback: ReactNode;
};

export const usesNativeWaveCanvas = false;
export function AuthWaveCanvas({ fallback }: AuthWaveCanvasProps) { return fallback; }
