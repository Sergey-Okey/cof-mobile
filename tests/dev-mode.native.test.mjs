import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { parseBackupPayload } from '../lib/backupPayload.ts';

const read = file => readFileSync(new URL('../' + file, import.meta.url), 'utf8');

test('Dev auth entry is development-only and local mode cannot make network calls', () => {
  const dev = read('lib/devMode.ts');
  const session = read('lib/session.tsx');
  const api = read('lib/api.ts');
  const auth = read('components/auth/AuthPanel.tsx');
  assert.match(dev, /export const LOCAL_DEV_ENABLED = __DEV__/);
  assert.doesNotMatch(dev, /ENABLE_LOCAL_DEMO|EXPO_PUBLIC_ENABLE_LOCAL_DEV/);
  assert.match(session, /if \(!LOCAL_DEV_ENABLED \|\| user \|\| status === 'loading' \|\| devModeActive.current\) return false/);
  assert.match(session, /setLocalDevActive\(true\)/);
  const json = api.slice(api.indexOf('export async function apiRequest'))
  assert.equal((json.match(/if \(localDevActive\) throw new ApiError/g) ?? []).length, 2);
  assert.ok(json.indexOf('if (localDevActive)') < json.indexOf('const token = await getToken()'));
  const media = api.slice(api.indexOf('export async function attachmentUploadHeaders'), api.indexOf('export function clearToken'))
  assert.match(media, /if \(localDevActive\) throw new ApiError[\s\S]*?const token = await getToken\(\)[\s\S]*?if \(localDevActive \|\| !token\) throw new ApiError/)
  assert.match(auth, /LOCAL_DEV_ENABLED && !loading/);
  assert.match(auth, /testID="cof-dev-entry"/);
  assert.doesNotMatch(auth, /Попробовать демо/);
  assert.match(read('lib/subscription.ts'), /NATIVE_SUBSCRIPTIONS_VISIBLE: boolean = false/);
});

test('Dev backup parser accepts COF JSON locally and rejects invalid workspace slices', () => {
  const workspace = {tasks:{tasks:[{id:'dev-test',title:'Проверка'}]},branches:{boards:[]},user:{profile:{name:'Dev'}}};
  assert.deepEqual(parseBackupPayload(JSON.stringify({version:1, exportedAt:'2026-12-24',workspace})),{workspace,exportedAt:'2026-12-24'});
  assert.deepEqual(parseBackupPayload(JSON.stringify(workspace)).workspace,workspace);
  for(const payload of [null, [], {}, {workspace:{tasks:'broken'}},{workspace:{tags:{tags:[null]}}},{workspace:{branches:{boards:'broken'}}}]) assert.throws(()=>parseBackupPayload(JSON.stringify(payload)));
  const settings=read('components/settings/SettingsPanel.tsx');
  assert.match(settings,/if \(devMode\) \{[\s\S]*?selectBackupPayload\(\)[\s\S]*?applyPatch\(\(\) => local.workspace\)[\s\S]*?return/);
});

test('public holiday lookup is local-only in Dev as well', () => {
  const holidays=read('components/calendar/CalendarHolidays.tsx');
  assert.match(holidays,/if \(devMode\) return/);
  assert.match(holidays,/local: true/);
  assert.match(holidays,/Локальные тестовые даты/);
});
