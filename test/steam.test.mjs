import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import os from 'node:os';
import path from 'node:path';
import { after, afterEach, test } from 'node:test';
import { createServer } from 'vite';
import { appBuild, folderProblems, prepare } from '../scripts/steam_build.mjs';

const require = createRequire(import.meta.url);
const { connectSteam } = require('../desktop/steam.cjs');
const vite = await createServer({ configFile: false, appType: 'custom', server: { middlewareMode: true, watch: null, ws: false }, logLevel: 'error' });
const folders = [];
const folder = () => { const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'hc-steam-')); folders.push(dir); return dir; };
afterEach(() => { for (const dir of folders.splice(0)) fs.rmSync(dir, { recursive: true, force: true }); });
after(() => vite.close());

function fakeSteam(held = [], broken = false) {
  const has = new Set(held), calls = [];
  const check = () => { if (broken) throw new Error('Steam went away'); };
  return { calls, has,
    init: id => { calls.push(['init', id]); return { achievement: {
      activate: name => { check(); calls.push(['activate', name]); has.add(name); return true; },
      isActivated: name => { check(); return has.has(name); },
    } }; },
    electronEnableSteamOverlay: () => calls.push(['overlay']) };
}
const launched = { SteamClientLaunch: '1' };

test('without an App ID nothing of Steam is even loaded', () => {
  for (const appId of [0, undefined, '480', -1, 1.5]) {
    const steam = connectSteam({ appId, env: launched, load: () => assert.fail('loaded') });
    assert.deepEqual([steam.connected, steam.problem, steam.sync(['FIRST_WIN'], ['FIRST_WIN'])], [false, undefined, null]);
  }
  // As committed, the game has no App ID.
  assert.equal(JSON.parse(fs.readFileSync(new URL('../desktop/steam.json', import.meta.url), 'utf8')).appId, 0);
});

test('a missing library or a Steam that is not running never stops the game', () => {
  const notRunning = { init() { throw new Error('Steam is not running'); }, electronEnableSteamOverlay: () => assert.fail('overlay') };
  for (const load of [() => { throw new Error("Cannot find module 'steamworks.js'"); }, () => notRunning]) {
    assert.equal(connectSteam({ appId: 5, env: {}, load }).problem, undefined, 'normal when not started from Steam');
    const steam = connectSteam({ appId: 5, env: launched, load });
    assert.equal(steam.connected, false);
    assert.match(steam.problem, /achievements stay on this device/);
    assert.equal(steam.sync([], []), null);
  }
});

test('the overlay is set up only for Windows games started by Steam, and its failure does not cost the achievements', () => {
  const overlay = (env, platform) => { const fake = fakeSteam(); connectSteam({ appId: 5, env, platform, load: () => fake }); return fake.calls.some(([name]) => name === 'overlay'); };
  assert.deepEqual([overlay(launched, 'win32'), overlay({}, 'win32'), overlay(launched, 'linux')], [true, false, false]);
  const fake = { ...fakeSteam(['FIRST_WIN']), electronEnableSteamOverlay() { throw new Error('no'); } };
  assert.deepEqual(connectSteam({ appId: 5, env: launched, platform: 'win32', load: () => fake }).sync(['FIRST_WIN'], []), ['FIRST_WIN']);
});

test('each achievement is unlocked once, and odd requests are refused whole', () => {
  const fake = fakeSteam(['CHAMPIONS', 'SOMETHING_ELSE']);
  const steam = connectSteam({ appId: 5, env: {}, load: () => fake });
  const all = ['FIRST_WIN', 'BIG_WIN', 'CHAMPIONS'];
  assert.deepEqual(steam.sync(all, ['FIRST_WIN']), ['FIRST_WIN', 'CHAMPIONS']);
  steam.sync(all, ['FIRST_WIN', 'CHAMPIONS']);
  assert.deepEqual(fake.calls, [['init', 5], ['activate', 'FIRST_WIN']]);
  for (const bad of [null, 'FIRST_WIN', [1], ['first win'], ['../x']]) assert.equal(steam.sync(all, bad), null);
  assert.equal(connectSteam({ appId: 5, env: {}, load: () => fakeSteam([], true) }).sync(all, ['FIRST_WIN']), null);
});

test('the game sends what it has earned and takes in what the account already had, without announcing it', async () => {
  const kept = new Map([['hardwood-achievements-v1', JSON.stringify({ version: 1, earned: { FIRST_WIN: '2026-12-01T00:00:00.000Z' } })]]);
  const sent = [];
  let answer = ids => [...ids, 'CHAMPIONS'];
  globalThis.window = { hardwoodDesktop: { version: 1,
    storage: { snapshot: () => ({ entries: Object.fromEntries(kept), problems: [] }), set: (key, value) => { kept.set(key, value); return { ok: true }; }, remove: () => ({ ok: true }) },
    achievements: { sync: async (all, earned) => { sent.push(earned); return answer(earned); } } } };
  const store = await vite.ssrLoadModule('/src/game/achievementStore.ts');
  const told = [];
  store.onAchievement(fresh => told.push(fresh.map(({ id }) => id)));
  await store.matchSteamAchievements();
  assert.deepEqual(Object.keys(store.earnedAchievements()).sort(), ['CHAMPIONS', 'FIRST_WIN']);
  assert.equal(store.earnedAchievements().FIRST_WIN, '2026-12-01T00:00:00.000Z');
  assert.deepEqual(told, []);
  store.awardAchievements(['BIG_WIN', 'CHAMPIONS']);
  assert.deepEqual(told, [['BIG_WIN']]);
  assert.deepEqual(sent, [['FIRST_WIN'], ['FIRST_WIN', 'BIG_WIN', 'CHAMPIONS']]);
  answer = () => { throw new Error('gone'); };
  await store.matchSteamAchievements();
  assert.deepEqual(Object.keys(JSON.parse(kept.get('hardwood-achievements-v1')).earned).sort(), ['BIG_WIN', 'CHAMPIONS', 'FIRST_WIN']);
  delete globalThis.window;
});

test('the upload script needs its IDs, a whole package and a clean commit, and rehearses unless told otherwise', () => {
  const root = folder();
  const write = (name, text = '') => { fs.mkdirSync(path.dirname(path.join(root, name)), { recursive: true }); fs.writeFileSync(path.join(root, name), text); };
  const config = (appId, windows, linux) => write('desktop/steam.json', JSON.stringify({ appId, depots: { windows, linux } }));
  write('desktop/package.json', '{"version":"0.1.0"}');
  config(0, 0, 0);
  assert.equal(prepare({ root }).problems.length, 2);
  config(1000, 1001, 0);
  assert.match(prepare({ root }).problems.join(), /Hardwood Champions\.exe is missing/);
  write('desktop/release/win-unpacked/Hardwood Champions.exe');
  write('desktop/release/win-unpacked/resources/web/index.html');
  assert.match(prepare({ root, upload: true, dirty: true }).problems.join(), /uncommitted/);
  const rehearsal = prepare({ root, dirty: true, commit: 'abc1234' });
  assert.deepEqual(rehearsal.problems, []);
  assert.match(rehearsal.script, /"Preview" "1"/);
  assert.match(rehearsal.script, /"Desc" "0\.1\.0 abc1234"/);
  assert.match(rehearsal.script, /"1001"\n\t\t\{\n\t\t\t"FileMapping"\n\t\t\t\{\n\t\t\t\t"LocalPath" "win-unpacked\/\*"/);
  const real = prepare({ root, upload: true, dirty: false, commit: 'abc1234' });
  assert.match(real.script, /"Preview" "0"/);
  assert.doesNotMatch(real.script, /SetLive/i);
  assert.equal(path.basename(real.file), 'app_build_1000.vdf');
  for (const name of ['steam_appid.txt', 'resources/web/debug.pdb', 'Saves/careers/a.hdcareer']) {
    write('desktop/release/win-unpacked/' + name);
    assert.match(folderProblems(path.join(root, 'desktop/release/win-unpacked'), 'Hardwood Champions.exe').join(), new RegExp(path.basename(name)));
  }
  // Windows paths are escaped the way Valve's format needs.
  assert.match(appBuild({ appId: 1, depots: [], release: 'C:\\game', description: 'a "b"' }), /"ContentRoot" "C:\\\\game"/);
});

test('the Steamworks table and pictures match the game’s own list', async () => {
  const { achievements } = await vite.ssrLoadModule('/src/game/achievements.ts');
  const kit = new URL('../packaging/steam/', import.meta.url);
  const rows = fs.readFileSync(new URL('ACHIEVEMENTS.md', kit), 'utf8').split('\n').filter(line => line.startsWith('| `'));
  assert.deepEqual(rows, achievements.map(({ id, name, goal }) => `| \`${id}\` | ${name} | ${goal} |`));
  assert.deepEqual(fs.readdirSync(new URL('achievements/', kit)).sort(), achievements.flatMap(({ id }) => [`${id}.png`, `${id}_locked.png`]).sort());
});
