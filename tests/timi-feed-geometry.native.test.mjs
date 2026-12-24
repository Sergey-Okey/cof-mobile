import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { timiFeedPadding, timiAnswerScrollOffset, timiIsNearEnd } from '../components/timi/timiFeedGeometry.ts';
import { timiNavigationSwipe, timiNavigationSwipeProgress } from '../components/timi/timiNavigationSwipe.ts';

const read = file => readFileSync(new URL('../' + file, import.meta.url), 'utf8');

test('measured header and composer reserve content padding instead of clipping the transparent feed', () => {
  for (const [header, composer] of [[66,132],[170,132],[66,260],[66,400]]) {
    const padding = timiFeedPadding(header, composer, 8, 12);
    assert.equal(padding.paddingTop, header + 8);
    assert.equal(padding.paddingBottom, composer + 12);
  }
  const workspace = read('components/timi/TimiWorkspace.tsx');
  assert.match(workspace, /feedViewport: \{ position: 'absolute', top: 0, bottom: 0, left: 0, right: 0 \}/);
  assert.match(workspace, /contentContainerStyle=\{\[styles.messages, timiFeedPadding\(headerInset, composerHeight, space\[2\], space\[3\]\)\]\}/);
  assert.doesNotMatch(workspace, /styles.feedClip/);
  assert.match(workspace, /contentInsetAdjustmentBehavior="never" automaticallyAdjustContentInsets=\{false\}/);
});

test('answer anchoring leaves its first line below chrome and never exceeds the viewport scroll range', () => {
  assert.equal(timiAnswerScrollOffset(600, 74, 1600, 800), 526);
  assert.equal(timiAnswerScrollOffset(600, 174, 1600, 800), 426);
  assert.equal(timiAnswerScrollOffset(80, 74, 300, 800), 0);
  assert.equal(timiAnswerScrollOffset(1550, 74, 1600, 800), 800);
  assert.equal(timiAnswerScrollOffset(20, 74, 1600, 800), 0);
});

test('header and toast are topmost bounded siblings on every tab, without an opaque layout strip', () => {
  const header = read('components/navigation/AppHeader.tsx');
  assert.doesNotMatch(header, /marginTop: chromeHeight|timiOverlay/);
  assert.match(header, /HeaderOverlayInsetContext.Provider value=\{chromeHeight\}/);
  const insets = read('components/ui/tabInset.ts');
  assert.match(insets, /paddingTop: header \+ space\[3\]/);
  assert.match(insets, /paddingBottom: bottom/);
  for (const screen of ['app/(tabs)/index.tsx','app/(tabs)/calendar.tsx','app/(tabs)/friends.tsx','app/(tabs)/more.tsx','components/analytics/AnalyticsPanel.tsx']) {
    assert.match(read(screen), /useTabInset\(\)/);
    assert.match(read(screen), /contentContainerStyle=\{\[[^\n]+tabInset\]\}/);
  }
  assert.ok(header.indexOf('testID="cof-tab-scene"') < header.indexOf('testID="cof-header-overlay"'));
  assert.match(header, /testID="cof-header-overlay" collapsable=\{false\} pointerEvents="box-none"/);
  assert.match(header, /chrome: \{ position: 'absolute', top: 0, left: 0, right: 0, zIndex: 29, backgroundColor: 'transparent'/);
  assert.match(header, /<TouchableOpacity[\s\S]*?testID="cof-header-notifications-button"/);
  assert.match(header, /<TouchableOpacity[\s\S]*?testID="cof-header-profile-button"/);
});

test('near-end detection preserves the final reply on composer changes while respecting manual reading', () => {
  assert.equal(timiIsNearEnd(1300, 776, 524), true);
  assert.equal(timiIsNearEnd(1300, 776, 510), true);
  assert.equal(timiIsNearEnd(1300, 776, 200), false);
  assert.equal(timiIsNearEnd(500, 776, 0), true);
  const workspace = read('components/timi/TimiWorkspace.tsx');
  assert.match(workspace, /if \(next !== composerHeight && nearEnd.current\) preserveBottom.current = true/);
  assert.match(workspace, /preserveBottom.current \|\| nearEnd.current/);
  assert.match(workspace, /anchor.current && !manual.current/);
  assert.match(workspace, /bottomFrame.current = requestAnimationFrame\(/);
  assert.match(workspace, /syncFeedGeometry\(\) \}, \[composerHeight, contentHeight, headerInset, syncFeedGeometry\]/);
});

test('composer swipe tracks continuously and commits only an intentional vertical gesture', () => {
  assert.equal(timiNavigationSwipeProgress(0, 0), 0);
  assert.equal(timiNavigationSwipeProgress(0, 48), .5);
  assert.equal(timiNavigationSwipeProgress(1, -48), .5);
  assert.equal(timiNavigationSwipeProgress(.2, 200), 1);
  assert.equal(timiNavigationSwipeProgress(.8, -200), 0);
  assert.equal(timiNavigationSwipe(3, 12), null);
  assert.equal(timiNavigationSwipe(40, 35), null);
  assert.equal(timiNavigationSwipe(3, 45), true);
  assert.equal(timiNavigationSwipe(3, -45), false);
  const panel = read('components/timi/TimiPanel.tsx');
  assert.match(panel, /onPointerDown: webGripDown, onPointerMove: webGripMove/);
  assert.match(panel, /node.setPointerCapture\?\.\(nativeEvent.pointerId\)/);
  assert.match(panel, /Platform.OS === 'web' \? \{\} : navigationSwipe.panHandlers/);
});

test('pushed profile and board headers overlay scrolling content without obscuring its resting start',()=>{
  const header = read('components/ui/BackHeader.tsx');
  assert.match(header, /BACK_HEADER_HEIGHT = space\[2\] \+ space\[11\] \+ space\[3\]/);
  assert.match(header, /floating: \{ position: 'absolute', top: 0, zIndex: 25/);
  assert.match(header, /style=\{styles.foreground\}><ChevronLeft/);
  assert.match(header, /foreground: \{ position: 'relative', zIndex: 1 \}/);
  for(const p of ['app/profile.tsx','app/board/[id].tsx','app/subscription.tsx']){
    const screen=read(p);
    assert.match(screen, /paddingTop: BACK_HEADER_HEIGHT/);
    assert.ok(screen.lastIndexOf('</ScrollView>')<screen.indexOf('<BackHeader floating'));
  }
  assert.match(read('components/navigation/AppTabBar.tsx'), /<GlassSurface variant="chrome" clearMaterial nativeLiquid preserveLiquid testID="cof-bottom-navigation"/);
});
