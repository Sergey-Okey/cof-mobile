import { ReactNode } from 'react';
import { ViewStyle } from 'react-native';

import { GlassCard } from '@/components/ui/GlassCard';

export function Card({ children, style }: { children: ReactNode; style?: ViewStyle }) {
  return <GlassCard style={style}>{children}</GlassCard>;
}
