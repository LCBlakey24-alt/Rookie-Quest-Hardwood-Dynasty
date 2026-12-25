// End-to-end check of the desktop build with a disposable, fictional career.
// Run from desktop/ after `npm run web`:  xvfb-run -a node test/desktop-e2e.mjs
// (root/containers also need ELECTRON_EXTRA_ARGS=--no-sandbox).
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const { _electron } = require(process.env.PLAYWRIGHT_MODULE ?? 'playwright-core');
const desktopDir = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const shots = process.env.SCREENSHOT_DIR;
// Non-ASCII on purpose: Windows profile folders often contain accented or CJK names.
const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'hardwood-desktop-Zoë-測試-'));
const careersDir = path.join(dataDir, 'Saves', 'careers');
const extraArgs = (process.env.ELECTRON_EXTRA_ARGS ?? '').split(' ').filter(Boolean);
const pageErrors = [];

async function launch(env = {}, dir = dataDir, switches = []) {
  const app = await _electron.launch({
    args: [desktopDir, ...extraArgs, ...switches], executablePath: require('electron'),
    env: { ...process.env, HARDWOOD_DATA_DIR: dir, ...env },
  });
  const page = await app.firstWindow();
  page.setDefaultTimeout(20000);
  page.on('pageerror', error => pageErrors.push(error.message));
  await titleScreen(page);
  return { app, page };
}

async function titleScreen(page) {
  await page.waitForSelector('#hd-title-new, .hd-skip');
  // The intro ends on its own too, so the skip button can leave the page
  // between the check and the click: try once, then wait for the intro to go.
  await page.locator('.hd-skip').click({ timeout: 3000 }).catch(() => {});
  await page.locator('.hd-opening').waitFor({ state: 'detached' });
  await page.waitForSelector('#hd-title-new');
}

function careerFiles() {
  return fs.readdirSync(careersDir).filter(name => name.endsWith('.hdcareer'));
}

function readRow() {
  const [file] = careerFiles();
  return JSON.parse(fs.readFileSync(path.join(careersDir, file), 'utf8'));
}

async function waitFor(check, message, timeout = 20000) {
  const end = Date.now() + timeout;
  for (;;) {
    try { if (check()) return; } catch { /* Not written yet. */ }
    if (Date.now() > end) throw new Error(message);
    await new Promise(resolve => setTimeout(resolve, 200));
  }
}

const isFullScreen = app => app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].isFullScreen());

let stage = "initial launch";
try {
// 1. New career saves to a file, not browser storage.
let { app, page } = await launch();
assert.equal(await page.locator('#hd-title-quit').textContent(), 'Quit to Desktop');
await page.getByRole('button', { name: 'New GM Career' }).click();
await page.getByRole('button', { name: 'Confirm manager profile' }).click();
await page.getByRole('button', { name: 'View club offer: Bristol Breakers' }).click();
await page.getByLabel('Career name').fill('Desktop Test Career');
await page.getByRole('button', { name: 'Accept job', exact: true }).click();
await page.getByRole('heading', { name: 'Bristol Breakers', exact: true }).waitFor();
await waitFor(() => careerFiles().length === 1, 'No career file was written.');
const first = readRow();
assert.equal(first.name, 'Desktop Test Career');
assert.deepEqual(JSON.parse(fs.readFileSync(path.join(careersDir, 'selection.json'), 'utf8')), { current: first.id });
assert.equal(await page.evaluate(() => indexedDB.databases().then(list => list.length)), 0, 'nothing went to IndexedDB');

// Exercise the pending-write guard without opening a native modal in CI.
await page.evaluate(() => {
  const observer = new MutationObserver(() => {
    if (!document.body.textContent.includes('Saving career…')) return;
    window.checkpointBlockedClose = !window.dispatchEvent(new Event('beforeunload', { cancelable: true }));
    observer.disconnect();
  });
  observer.observe(document.body, { childList: true, subtree: true });
});
await page.getByRole('button', { name: 'Quick Sim My Next Game', exact: true }).click();
await waitFor(() => readRow().revision > first.revision, 'The played game was not checkpointed to disk.');
await page.getByText('Saving career…', { exact: true }).waitFor({ state: 'hidden' });
assert.equal(await page.evaluate(() => window.checkpointBlockedClose), true);
assert.equal(await page.evaluate(() => window.dispatchEvent(new Event('beforeunload', { cancelable: true }))), true);
const played = readRow();
assert.ok(played.backup, 'the previous checkpoint is kept inside the career file');
assert.ok(fs.existsSync(path.join(careersDir, played.id + '.hdcareer.prev')), 'the previous file is kept beside it');
if (shots) await page.screenshot({ path: path.join(shots, 'desktop-dashboard.png') });

// 2. Display mode from Settings, remembered on the next launch.
await page.getByRole('button', { name: 'Main menu', exact: true }).click();
await page.locator('#hd-title-settings').click();
await page.getByText(path.join(dataDir, 'Saves')).waitFor();
await page.getByRole('combobox', { name: 'Currency', exact: true }).selectOption('EUR');
await page.getByRole('button', { name: 'Fullscreen', exact: true }).click();
const fullscreenButton = page.getByRole('button', { name: 'Fullscreen', exact: true });
await page.waitForFunction(button => button.getAttribute('aria-pressed') === 'true', await fullscreenButton.elementHandle());
assert.equal(await isFullScreen(app), true);
if (shots) await page.screenshot({ path: path.join(shots, 'desktop-settings.png') });
await app.close();

// 3. Cold relaunch: Continue opens the same career, still fullscreen.
({ app, page } = await launch());
assert.equal(await isFullScreen(app), true, 'display mode was remembered');
// A returning player sees the whole title menu, Quit included, without scrolling.
const menuFits = () => page.evaluate(() => {
  // Try to scroll: at a fractional interface scale the reported heights round differently.
  scrollTo(0, 9999);
  const over = scrollY;
  scrollTo(0, 0);
  return {
    over, size: innerWidth + 'x' + innerHeight,
    cut: [...document.querySelectorAll('.gm-title-menu button')].filter(e => e.scrollWidth > e.clientWidth + 1).map(e => e.id),
  };
});
await page.locator('#hd-title-quit').waitFor();
let menu = await menuFits();
assert.ok(menu.over < 1 && !menu.cut.length, 'title menu fits full screen: ' + JSON.stringify(menu));
// Native key events: Playwright's simulated keys never reach the shell's shortcut handler.
const pressNative = (keyCode, modifiers = []) => app.evaluate(({ BrowserWindow }, [code, mods]) =>
  BrowserWindow.getAllWindows()[0].webContents.sendInputEvent({ type: 'keyDown', keyCode: code, modifiers: mods }), [keyCode, modifiers]);
await pressNative('F11');
await page.waitForTimeout(800);
assert.equal(await isFullScreen(app), false, 'F11 toggles display mode');
for (const [width, height] of [[1280, 720], [1280, 800], [1600, 900]]) {
  await app.evaluate(({ BrowserWindow }, size) => BrowserWindow.getAllWindows()[0].setContentSize(...size), [width, height]);
  await page.waitForTimeout(400);
  menu = await menuFits();
  assert.ok(menu.over < 1 && !menu.cut.length, `title menu fits a ${width}x${height} window: ` + JSON.stringify(menu));
}
await pressNative('Return', ['alt']);
await page.waitForTimeout(800);
assert.equal(await isFullScreen(app), true, 'Alt+Enter toggles display mode');
await pressNative('F11');
await page.waitForTimeout(800);
await page.getByRole('button', { name: /Continue/ }).first().click();
// Wait for an actual career and its navigation group before opening a destination.
async function careerNav(label, group) {
  const nav = page.getByRole('navigation', { name: 'Main navigation' });
  await nav.waitFor({ state: 'visible' });
  const toggle = nav.getByRole('button', { name: group, exact: true });
  await toggle.waitFor({ state: 'visible' });
  if ((await toggle.getAttribute('aria-expanded')) === 'false') await toggle.click();
  const target = nav.getByRole('button', { name: label, exact: true });
  await target.waitFor({ state: 'visible' });
  return target;
}
await page.getByRole('heading', { name: 'Bristol Breakers', exact: true }).waitFor();
await page.locator('.sidebar-nav [aria-current="page"][aria-label="Dashboard"]').waitFor();
await (await careerNav('Board & Finance', 'Club')).click();
await page.getByText(/Amounts in EUR/).waitFor();
await (await careerNav('Dashboard', 'Front office')).click();
assert.equal(readRow().revision, played.revision, 'currency changes and reopening do not rewrite the career');

// 4. A failed write (disk full) is reported and leaves the file untouched.
await app.evaluate(() => {
  const nodeFs = process.mainModule.require('node:fs');
  globalThis.realWrite = nodeFs.writeFileSync;
  nodeFs.writeFileSync = () => { throw Object.assign(new Error('Test disk full'), { code: 'ENOSPC' }); };
});
const before = fs.readFileSync(path.join(careersDir, played.id + '.hdcareer'), 'utf8');
await page.getByRole('button', { name: 'Quick Sim My Next Game', exact: true }).click();
await page.getByText(/disk is full/i).first().waitFor();
assert.equal(fs.readFileSync(path.join(careersDir, played.id + '.hdcareer'), 'utf8'), before);
assert.deepEqual(fs.readdirSync(careersDir).filter(name => name.endsWith('.tmp')), []);
if (shots) await page.screenshot({ path: path.join(shots, 'desktop-disk-full.png') });
await app.evaluate(() => { process.mainModule.require('node:fs').writeFileSync = globalThis.realWrite; });
await app.close();

// 5. A damaged career file does not stop the game starting, and its previous copy survives.
fs.writeFileSync(path.join(careersDir, played.id + '.hdcareer'), '{"damaged"');
({ app, page } = await launch());
await page.getByText(/damaged/i).first().waitFor();
const damagedFile = path.join(careersDir, played.id + '.hdcareer');
const previousFile = damagedFile + '.prev';
const savedCopy = fs.readFileSync(previousFile, 'utf8');
await page.getByRole('button', { name: 'Load Game', exact: true }).click();
const recover = page.locator('#hd-recover-' + played.id);
await recover.waitFor();
assert.equal(await page.locator('#hd-delete-' + played.id).count(), 0);
if (shots) await page.screenshot({ path: path.join(shots, 'desktop-recover.png') });
// A backup can change between listing and reading. Refuse it, then retry.
fs.writeFileSync(previousFile, '{"bad"');
await recover.click();
await page.getByText(/No readable previous checkpoint/).first().waitFor();
fs.writeFileSync(previousFile, savedCopy);
await recover.click();
await page.getByRole('button', { name: 'Recover as new career' }).click();
await page.getByRole('heading', { name: 'Bristol Breakers', exact: true }).waitFor();
assert.equal(careerFiles().length, 2);
const recoveredId = JSON.parse(fs.readFileSync(path.join(careersDir, 'selection.json'), 'utf8')).current;
assert.notEqual(recoveredId, played.id);
assert.equal(fs.readFileSync(damagedFile, 'utf8'), '{"damaged"');
assert.equal(fs.readFileSync(previousFile, 'utf8'), savedCopy);
await app.close();
({ app, page } = await launch());
await page.getByRole('button', { name: 'Continue', exact: true }).click();
await page.getByRole('heading', { name: 'Bristol Breakers', exact: true }).waitFor();
assert.equal(JSON.parse(fs.readFileSync(path.join(careersDir, 'selection.json'), 'utf8')).current, recoveredId);
await app.close();

// 6. On a Steam Deck (or in Big Picture) a first start uses the TV layout.
const deckDir = fs.mkdtempSync(path.join(os.tmpdir(), 'hardwood-desktop-deck-'));
({ app, page } = await launch({ SteamDeck: '1' }, deckDir));
assert.ok(await page.evaluate(() => document.body.classList.contains('density-tv')), 'Steam Deck start should use the TV layout');
await app.close();
fs.rmSync(deckDir, { recursive: true, force: true });

// 7. A screen that cannot be drawn shows the recovery screen instead of a blank window,
//    writes a problem report beside the saves and leaves the career file alone.
const faultDir = fs.mkdtempSync(path.join(os.tmpdir(), 'hardwood-desktop-fault-Zoë-'));
const faultCareers = path.join(faultDir, 'Saves', 'careers');
const problemsFile = path.join(faultDir, 'Logs', 'problems.log');
const faultCareerFile = () => path.join(faultCareers, fs.readdirSync(faultCareers).find(name => name.endsWith('.hdcareer')));
({ app, page } = await launch({}, faultDir));
await page.getByRole('button', { name: 'New GM Career' }).click();
await page.getByRole('button', { name: 'Confirm manager profile' }).click();
await page.getByRole('button', { name: 'View club offer: Bristol Breakers' }).click();
await page.getByLabel('Career name', { exact: true }).fill('Recovery Test Career');
await page.getByRole('button', { name: 'Accept job' }).click();
await page.getByRole('heading', { name: 'Bristol Breakers', exact: true }).waitFor();
await waitFor(() => faultCareerFile(), 'the career file was not written');
const untouched = fs.readFileSync(faultCareerFile(), 'utf8');
assert.ok(!fs.existsSync(problemsFile), 'a healthy session writes no problem log');

// A fault that does not blank the screen is only noted in the log.
await page.evaluate(() => { setTimeout(() => { throw new Error('Test fault: button handler'); }); });
await waitFor(() => /\| error\n[^]*Problem: Error: Test fault: button handler/.test(fs.readFileSync(problemsFile, 'utf8')), 'the fault was not logged');
assert.equal(await page.locator('main.hd-crash').count(), 0);

await page.locator('.sidebar-nav [aria-current="page"][aria-label="Dashboard"]').waitFor();
// Open the accordion before injecting the render fault; the actual Board & Finance click
// remains the trigger and all recovery/log/save assertions below still apply.
const faultTarget = await careerNav('Board & Finance', 'Club');
await page.evaluate(() => {
  const fail = function () { throw new Error('Test fault: number display'); };
  Number.prototype.toLocaleString = fail;
  Intl.NumberFormat.prototype.format = fail;
});
await faultTarget.click();
await page.locator('main.hd-crash').waitFor();
assert.deepEqual(await page.locator('.hd-crash-actions button').allTextContents(),
  ['Restart Game', 'Report', 'Copy Problem Report', 'Open Saves Folder', 'Quit to Desktop']);
await page.getByText('A problem report was saved to ' + problemsFile).waitFor();
assert.ok(await page.locator('#hd-crash-restart').evaluate(button => button === document.activeElement), 'Restart is focused');
const logged = fs.readFileSync(problemsFile, 'utf8');
assert.match(logged, /\| screen\nVersion: \d+\.\d+\.\d+\nBuild: development\nSystem: .+\nEngine: Electron \d+/);
assert.match(logged, /Problem: Error: Test fault: number display/);
assert.ok(!logged.includes('Recovery Test Career') && !logged.includes(faultDir), 'the report holds no career name or local path');
assert.equal(fs.readFileSync(faultCareerFile(), 'utf8'), untouched, 'the fault wrote nothing to the career');
if (shots) await page.screenshot({ path: path.join(shots, 'desktop-recovery-screen.png') });
await page.getByRole('button', { name: 'Report an issue', exact: true }).click();
await page.getByRole('dialog', { name: 'Report an issue', exact: true }).waitFor();
await page.getByRole('button', { name: 'Close report', exact: true }).click();
assert.equal(fs.readFileSync(faultCareerFile(), 'utf8'), untouched, 'opening the reporter after a crash did not rewrite the career');
await page.locator('#hd-crash-restart').click();
await titleScreen(page);
await page.getByRole('button', { name: /Continue/ }).first().click();
await page.getByRole('heading', { name: 'Bristol Breakers', exact: true }).waitFor();
assert.equal(fs.readFileSync(faultCareerFile(), 'utf8'), untouched, 'restarting and continuing does not rewrite the career');

// 8. If the game window's process dies, the game restarts at its menu and says so once.
//    A second failure straight away closes the game instead of looping. The test raises
//    Electron's own event: really killing the process also kills this test's connection.
const stopWindow = () => app.evaluate(({ BrowserWindow }) => {
  BrowserWindow.getAllWindows()[0].webContents.emit('render-process-gone', {}, { reason: 'crashed', exitCode: 133 });
});
await stopWindow();
await titleScreen(page);
await page.waitForURL('app://hardwood/index.html');
assert.match(await page.locator('.gm-menu-notice').textContent(), /stopped unexpectedly and has been restarted/);
assert.equal(await page.evaluate(() => location.search), '', 'the restart marker is cleared, so a later reload does not repeat the notice');
assert.match(fs.readFileSync(problemsFile, 'utf8'), /\| window stopped\n[^]*The game window stopped: crashed \(exit code 133\)/);
assert.equal(fs.readFileSync(faultCareerFile(), 'utf8'), untouched);
await page.getByRole('button', { name: /Continue/ }).first().click();
await page.getByRole('heading', { name: 'Bristol Breakers', exact: true }).waitFor();
await app.evaluate(({ dialog }) => { dialog.showErrorBox = () => {}; });
const closed = app.waitForEvent('close');
await stopWindow();
await closed;
assert.equal(fs.readFileSync(problemsFile, 'utf8').match(/\| window stopped/g).length, 2);
fs.rmSync(faultDir, { recursive: true, force: true, maxRetries: 5 });

// 9. Interface scale. Auto follows the window, so a 1440p or 4K screen shows the 1080p layout
//    larger instead of smaller text. A chosen scale applies at once and is remembered.
const { scaleState } = require('../uiScale.cjs');
const scaleDir = fs.mkdtempSync(path.join(os.tmpdir(), 'hardwood-desktop-scale-'));
({ app, page } = await launch({}, scaleDir));
const contentSize = () => app.evaluate(({ BrowserWindow }) => {
  const [width, height] = BrowserWindow.getAllWindows()[0].getContentSize();
  return { width, height };
});
const shownScale = () => page.evaluate(async () => ({ ...await window.hardwoodDesktop.display.scale(), innerWidth: window.innerWidth }));
async function scaleSettles(setting) {
  let seen, size, wanted;
  for (const end = Date.now() + 10000; Date.now() < end;) {
    [seen, size] = [await shownScale(), await contentSize()];
    wanted = scaleState(setting, size);
    // The page really is laid out at the scaled size, not just told about it.
    if (seen.setting === wanted.setting && seen.applied === wanted.applied && Math.abs(seen.innerWidth - size.width / wanted.applied) <= 2) return { ...seen, size };
    await new Promise(resolve => setTimeout(resolve, 150));
  }
  assert.fail(`interface scale did not settle: wanted ${JSON.stringify(wanted)} for ${JSON.stringify(size)}, saw ${JSON.stringify(seen)}`);
}
await scaleSettles('auto');
// Grow the window to 1440p where the screen allows it; the check adapts to the size it got.
await app.evaluate(({ BrowserWindow }) => {
  const win = BrowserWindow.getAllWindows()[0];
  win.setFullScreen(false);
  win.setContentSize(2560, 1440);
});
await page.waitForTimeout(400);
const grown = await scaleSettles('auto');
if (grown.size.width === 2560 && grown.size.height === 1440) assert.equal(grown.applied, 1.33, '1440p shows the 1080p layout at 133%');
await page.locator('#hd-title-settings').click();
const scaleSelect = page.locator('#hd-interface-scale');
assert.equal(await scaleSelect.locator('option:checked').textContent(), `Auto (${Math.round(grown.applied * 100)}%)`);
const largest = grown.choices.at(-1);
await scaleSelect.selectOption(String(largest));
const chosen = await scaleSettles(largest);
assert.equal(chosen.applied, largest);
assert.equal(JSON.parse(fs.readFileSync(path.join(scaleDir, 'window.json'), 'utf8')).uiScale, largest);
if (shots) await page.screenshot({ path: path.join(shots, 'desktop-interface-scale.png') });
await app.close();
({ app, page } = await launch({}, scaleDir));
const remembered = await scaleSettles(largest);
assert.equal(remembered.setting, largest, 'the chosen scale is remembered');
await page.locator('#hd-title-settings').click();
await page.locator('#hd-interface-scale').selectOption('auto');
await scaleSettles('auto');
await app.close();
fs.rmSync(scaleDir, { recursive: true, force: true, maxRetries: 5 });
const scaleNote = `interface scale (Auto ${Math.round(grown.applied * 100)}% at ${grown.size.width}x${grown.size.height}, chosen ${Math.round(largest * 100)}%)`;

stage = "3D court and installed player models";
console.log("Desktop check:", stage);
// 10. The 3D court and its player model open from the installed files, with no web server behind them.
//     Test machines have no graphics card, so Chromium is asked to draw in software.
const courtDir = fs.mkdtempSync(path.join(os.tmpdir(), 'hardwood-desktop-court-'));
({ app, page } = await launch({}, courtDir, ['--enable-unsafe-swiftshader']));
await page.getByRole('button', { name: 'New GM Career' }).click();
await page.getByRole('button', { name: 'Confirm manager profile' }).click();
await page.getByRole('button', { name: 'View club offer: Bristol Breakers' }).click();
await page.getByRole('button', { name: 'Accept job', exact: true }).click();
await page.getByRole('button', { name: 'Coach Live', exact: true }).click();
// The presentation controls now live in MatchView rather than the court
// renderer, so Box Score Only never needs to mount WebGL or a 2D court.
const views = page.locator('.match-view').getByRole('group', { name: 'View', exact: true });
await views.waitFor();
assert.equal(await views.getByRole('button').count(), 3);
await views.getByRole('button', { name: 'Box Score Only' }).click();
await page.getByRole('region', { name: 'Box Score Only', exact: true }).waitFor();
await page.locator('.court-stage').waitFor({ state: 'detached' });
await page.getByLabel('Live team statistics').waitFor();
await views.getByRole('button', { name: '2D Court' }).click();
await page.locator('.court-stage[data-dimension="flat"]').waitFor();
await page.getByLabel('Live team statistics').waitFor();
// Always select 3D from the genuine 2D presentation, and insist on a real
// installed-file canvas rather than accepting a flat fallback.
const solid = views.getByRole('button', { name: '3D Court' });
await solid.click();
await page.locator('.court-stage[data-dimension="3d"] .court-3d canvas').waitFor({ timeout: 90000 });
await page.getByLabel('Live team statistics').waitFor();
if (shots) await page.screenshot({ path: path.join(shots, 'desktop-3d-court.png') });
await app.close();
stage = "3D court temporary profile cleanup";
console.log("Desktop check:", stage);
fs.rmSync(courtDir, { recursive: true, force: true, maxRetries: 12, retryDelay: 250 });

stage = "earlier name migration";
console.log("Desktop check:", stage);
// The program's earlier name: its careers and settings come across once, and its folder is left alone.
const renameBase = fs.mkdtempSync(path.join(os.tmpdir(), 'hardwood-rename-'));
const earlierDir = path.join(renameBase, 'Hardwood Dynasty');
const renamedDir = path.join(renameBase, 'Hardwood Champions');
// Populate the disposable migration fixture with ordinary file copies, not the
// recursive native cp operation (which can fail under newer Windows Node runners).
function copyFixture(from, to) {
  fs.mkdirSync(to, { recursive: true });
  for (const entry of fs.readdirSync(from, { withFileTypes: true })) {
    const source = path.join(from, entry.name), destination = path.join(to, entry.name);
    if (entry.isDirectory()) copyFixture(source, destination);
    else if (entry.isFile()) fs.copyFileSync(source, destination);
    else throw new Error('Unexpected non-file in disposable migration fixture');
  }
}
copyFixture(path.join(dataDir, 'Saves'), path.join(earlierDir, 'Saves'));
console.log('Desktop check: migration fixture saves copied');
fs.copyFileSync(path.join(dataDir, 'settings.json'), path.join(earlierDir, 'settings.json'));
const listing = dir => {
  const files = [];
  function walk(base, relative = '') {
    for (const entry of fs.readdirSync(base, { withFileTypes: true })) {
      const name = path.join(relative, entry.name);
      files.push(name);
      if (entry.isDirectory()) walk(path.join(base, entry.name), name);
    }
  }
  walk(dir);
  return files.sort().join();
};
const earlierBefore = listing(earlierDir);
({ app, page } = await launch({}, renamedDir));
await page.getByRole('button', { name: 'Continue', exact: true }).waitFor();
assert.equal(await page.evaluate(() => window.hardwoodDesktop.info().savesPath), path.join(renamedDir, 'Saves'));
// Title music starts with the window, before anything is pressed. A machine without a sound card may stay silent.
let audible = false;
for (const end = Date.now() + 8000; !audible && Date.now() < end; await new Promise(resolve => setTimeout(resolve, 200))) {
  audible = await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].webContents.isCurrentlyAudible());
}
const soundNote = audible ? 'title music' : 'title music NOT HEARD (no sound device?)';
await app.close();
assert.equal(listing(earlierDir), earlierBefore, 'the earlier folder is only read');
fs.rmSync(renameBase, { recursive: true, force: true, maxRetries: 5 });

stage = "Steam achievements";
console.log("Desktop check:", stage);
// Achievements reach Steam once, and what the account already had arrives without a fuss. A stand-in plays Steam.
const steamDir = fs.mkdtempSync(path.join(os.tmpdir(), 'hardwood-steam-'));
const steamLibrary = path.join(steamDir, 'steam.cjs');
const steamLog = path.join(steamDir, 'log.json');
fs.writeFileSync(steamLibrary, `const fs = require('fs'), log = ${JSON.stringify(steamLog)}, has = new Set(['CHAMPIONS']), sent = [];
const save = () => fs.writeFileSync(log, JSON.stringify(sent));
exports.init = () => { save(); return { achievement: { isActivated: id => has.has(id), activate: id => { has.add(id); sent.push(id); save(); } } }; };`);
const steamStore = path.join(steamDir, 'data');
fs.mkdirSync(steamStore);
const achievementKey = 'hardwood-achievements-v1';
fs.writeFileSync(path.join(steamStore, 'settings.json'), JSON.stringify({ [achievementKey]: JSON.stringify({ version: 1, earned: { FIRST_WIN: '2026-12-01T12:00:00.000Z' } }) }));
({ app, page } = await launch({ HARDWOOD_STEAM_LIBRARY: steamLibrary }, steamStore));
await page.locator('#hd-title-achievements').click();
await page.getByText('2 of 23 earned', { exact: false }).waitFor();
assert.deepEqual(JSON.parse(fs.readFileSync(steamLog, 'utf8')), ['FIRST_WIN']);
assert.equal(await page.locator('.achievement-notice').count(), 0);
await app.close();
fs.rmSync(steamDir, { recursive: true, force: true, maxRetries: 5 });

assert.deepEqual(pageErrors.filter(message => !message.startsWith('Test fault: ')), []);
console.log(`Desktop: new career file, checkpoint + previous copy, settings display mode, F11, cold relaunch Continue, `
  + `disk-full report without overwrite, damaged-file start-up, Steam Deck TV layout, recovery screen + problem log, `
  + `window restart, ${scaleNote}, 3D court from installed files, careers brought across from the earlier program name, ${soundNote}, achievements exchanged with a stand-in for Steam passed. Data folder: ${dataDir}`);

} catch (error) {
  console.log("Desktop test failed at", stage, error?.stack ?? error);
  process.exitCode = 1;
  throw error;
}
