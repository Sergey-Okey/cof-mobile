import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { ESLint } from 'eslint';

const read = (file) => readFileSync(new URL('../' + file, import.meta.url), 'utf8');

test('project agent rules point to the pinned Open UI design workflow and six COF references', () => {
  const agents = read('AGENTS.md');
  const doc = read('docs/OPEN_UI_DESIGN.md');
  const pkg = JSON.parse(read('package.json'));
  assert.match(agents, /docs\/OPEN_UI_DESIGN.md/);
  assert.match(agents, /9cb21bdeb84792eefdb07a08a99145890113c048/);
  assert.match(doc, /9cb21bdeb84792eefdb07a08a99145890113c048/);
  for (const id of ['1369893032', '1898572494', '1926076783', '1947417929', '1931303281', '1090025629']) {
    assert.ok(doc.includes('/guides/references/' + id + '/DESIGN.md'));
  }
  for (const contract of ['glass.native.policy', 'timi-gradient.native', 'timi.orb', 'task-tools-morph.native', 'habit-daily-completion.native', 'analytics-direction.native', 'navigation-icon-motion', 'editor.native']) {
    assert.ok(pkg.scripts['design:check'].includes('tests/' + contract + '.test.mjs'));
  }
});

test('lint rejects direct glass/blur/gradient in screens but permits the shared material and blur target', async () => {
  const eslint = new ESLint();
  const check = async (text, filePath) => {
    const [result] = await eslint.lintText(text, { filePath });
    assert.equal(result.fatalErrorCount, 0);
    return result.messages.filter((message) => message.ruleId === 'no-restricted-imports');
  };
  for (const statement of [
    "import { GlassView } from 'expo-glass-effect'; export const C = GlassView;",
    "import { BlurView } from 'expo-blur'; export const C = BlurView;",
    "import * as Blur from 'expo-blur'; export const C = Blur.BlurView;",
    "import { LinearGradient } from 'expo-linear-gradient'; export const C = LinearGradient;",
    "import { BlurView } from 'expo-blur/build/BlurView'; export const C = BlurView;",
  ]) {
    assert.ok((await check(statement, 'app/open-ui-probe.tsx')).length > 0, statement);
    assert.ok((await check(statement, 'components/timi/OpenUiProbe.tsx')).length > 0, statement);
  }
  assert.equal((await check("import { BlurTargetView } from 'expo-blur'; export const C = BlurTargetView;", 'components/ui/Screen.tsx')).length, 0);
  assert.equal((await check("import { BlurView } from 'expo-blur'; export const C = BlurView;", 'components/ui/GlassSurface.tsx')).length, 0);
  assert.equal((await check("import { GlassView } from 'expo-glass-effect'; export const C = GlassView;", 'components/ui/AppleAuthGlass.ios.tsx')).length, 0);
});
