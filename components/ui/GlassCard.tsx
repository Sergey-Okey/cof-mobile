import { ReactNode } from 'react';
import { StyleSheet, StyleProp, ViewStyle } from 'react-native';

import { GlassSurface } from '@/components/ui/GlassSurface';
import { radius, space } from '@/constants/theme';
import { PageBlock } from './WorkspaceMotion';

type GlassCardProps = {
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
  noPadding?: boolean;
  inner?: boolean;
  order?: number;
  highlight?: boolean;
  testID?: string;
};

export function GlassCard({ children, style, order, testID, highlight, noPadding = false, inner = false }: GlassCardProps) {
  const flat = StyleSheet.flatten(style);
  // Honor the caller's explicit inset; do not stack an extra padding layer.
  const base = noPadding ? 0 : highlight ? space[5] : space[4];
  const inset = (value: unknown) => typeof value === 'number' ? value : base;
  const outerInsets = !inner && {
    paddingTop: inset(flat?.paddingTop ?? flat?.paddingVertical ?? flat?.padding),
    paddingBottom: inset(flat?.paddingBottom ?? flat?.paddingVertical ?? flat?.padding),
    paddingLeft: inset(flat?.paddingLeft ?? flat?.paddingHorizontal ?? flat?.padding),
    paddingRight: inset(flat?.paddingRight ?? flat?.paddingHorizontal ?? flat?.padding),
  };
  const card = (
    <GlassSurface variant={inner ? "surface" : "panel"} testID={testID} highlight={highlight}
      style={[styles.card, !noPadding && styles.padded, highlight && styles.primary, inner && styles.inner, style, !inner && styles.outer, outerInsets]}
    >
      {children}
    </GlassSurface>
  );
  return order === undefined ? card : <PageBlock order={order}>{card}</PageBlock>;
}

const styles = StyleSheet.create({
  card: {
    borderRadius: radius.card,
    overflow: 'visible',
  },
  outer: {
    borderRadius: radius.card,
    borderTopLeftRadius: radius.card,
    borderTopRightRadius: radius.card,
    borderBottomLeftRadius: radius.card,
    borderBottomRightRadius: radius.card,
    borderWidth: StyleSheet.hairlineWidth,
  },
  inner: { borderRadius: radius.md, borderWidth: 0 },
  primary: { padding: space[5] },
  padded: {
    padding: space[4],
  },
});
