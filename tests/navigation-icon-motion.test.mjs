import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { shouldPlayTabIcon, tabIconPose, TAB_ICON_ANIMATION_MS } from '../components/navigation/tabIconMotion.ts';

const tabs = ['board', 'index', 'calendar', 'friends', 'analytics', 'more'];
const rest = { translateY: 0, rotate: 0, scaleX: 1, scaleY: 1 };

test('icon motion starts only on a newly committed selected route and respects reduced motion', () => {
  for (const previous of [false, true]) for (const focused of [false, true]) for (const enabled of [false, true]) {
    assert.equal(shouldPlayTabIcon(previous, focused, enabled), !previous && focused && enabled);
  }
  const source = readFileSync(new URL('../components/navigation/AppTabBar.tsx', import.meta.url), 'utf8');
  assert.match(source, /useRef\(focused\)/);
  assert.match(source, /<TabIconMotion name=\{route.name\} focused=\{focused\}>/);
  assert.match(source, /const focused = activeIndex === index/);
  assert.match(source, /const shown = fluid.previewIndex \?\? activeIndex/);
  assert.match(source, /pointerEvents="none" accessible=\{false\}/);
  assert.match(source, /reduceMotion: ReduceMotion.System/);
});

test('all six glyphs have distinct, bounded micro-interactions and return to the exact neutral pose', () => {
  const distinct = new Set(tabs.map(tab => JSON.stringify([.25, .4, .75].map(t => tabIconPose(tab, t)))));
  assert.equal(distinct.size, tabs.length);
  assert.ok(TAB_ICON_ANIMATION_MS >= 150 && TAB_ICON_ANIMATION_MS <= 320);
  for (const tab of tabs) {
    for (const t of [-1, 0, 1, 2, NaN, Infinity]) assert.deepEqual(tabIconPose(tab, t), rest, tab);
    for (let frame = 0; frame <= 100; frame++) {
      const p = tabIconPose(tab, frame / 100);
      assert.ok(Math.abs(p.translateY) <= 3 && Math.abs(p.rotate) <= 8, tab);
      assert.ok(p.scaleX >= .85 && p.scaleX <= 1.15 && p.scaleY >= .85 && p.scaleY <= 1.15, tab);
    }
  }
  assert.deepEqual(tabIconPose('unknown', .4), rest);
});
