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

async function launch(env = {}, dir = dataDir) {
  const app = await _electron.launch({
    args: [desktopDir, ...extraArgs], executablePath: require('electron'),
    env: { ...process.env, HARDWOOD_DATA_DIR: dir, ...env },
  });
  const page = await app.firstWindow();
  page.setDefaultTimeout(20000);
  page.on('pageerror', error => pageErrors.push(error.message));
  await page.waitForSelector('#hd-title-new, .hd-skip');
  // The intro ends on its own too, so the skip button can leave the page
  // between the check and the click: try once, then wait for the intro to go.
  await page.locator('.hd-skip').click({ timeout: 3000 }).catch(() => {});
  await page.locator('.hd-opening').waitFor({ state: 'detached' });
  await page.waitForSelector('#hd-title-new');
  return { app, page };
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

// 1. New career saves to a file, not browser storage.
let { app, page } = await launch();
assert.equal(await page.locator('#hd-title-quit').textContent(), 'Quit to Desktop');
await page.getByRole('button', { name: 'New GM Career' }).click();
await page.getByRole('button', { name: 'View club offer: Bristol Breakers' }).click();
await page.getByLabel('Career name').fill('Desktop Test Career');
await page.getByRole('button', { name: 'Accept job', exact: true }).click();
await page.getByRole('heading', { name: 'Bristol Breakers', exact: true }).waitFor();
await waitFor(() => careerFiles().length === 1, 'No career file was written.');
const first = readRow();
assert.equal(first.name, 'Desktop Test Career');
assert.deepEqual(JSON.parse(fs.readFileSync(path.join(careersDir, 'selection.json'), 'utf8')), { current: first.id });
assert.equal(await page.evaluate(() => indexedDB.databases().then(list => list.length)), 0, 'nothing went to IndexedDB');

await page.getByRole('button', { name: 'Quick Sim My Next Game', exact: true }).click();
await waitFor(() => readRow().revision > first.revision, 'The played game was not checkpointed to disk.');
const played = readRow();
assert.ok(played.backup, 'the previous checkpoint is kept inside the career file');
assert.ok(fs.existsSync(path.join(careersDir, played.id + '.hdcareer.prev')), 'the previous file is kept beside it');
if (shots) await page.screenshot({ path: path.join(shots, 'desktop-dashboard.png') });

// 2. Display mode from Settings, remembered on the next launch.
await page.getByRole('button', { name: 'Main menu', exact: true }).click();
await page.locator('#hd-title-settings').click();
await page.getByText(path.join(dataDir, 'Saves')).waitFor();
await page.getByRole('button', { name: 'Fullscreen', exact: true }).click();
const fullscreenButton = page.getByRole('button', { name: 'Fullscreen', exact: true });
await page.waitForFunction(button => button.getAttribute('aria-pressed') === 'true', await fullscreenButton.elementHandle());
assert.equal(await isFullScreen(app), true);
if (shots) await page.screenshot({ path: path.join(shots, 'desktop-settings.png') });
await app.close();

// 3. Cold relaunch: Continue opens the same career, still fullscreen.
({ app, page } = await launch());
assert.equal(await isFullScreen(app), true, 'display mode was remembered');
// Native key events: Playwright's simulated keys never reach the shell's shortcut handler.
const pressNative = (keyCode, modifiers = []) => app.evaluate(({ BrowserWindow }, [code, mods]) =>
  BrowserWindow.getAllWindows()[0].webContents.sendInputEvent({ type: 'keyDown', keyCode: code, modifiers: mods }), [keyCode, modifiers]);
await pressNative('F11');
await page.waitForTimeout(800);
assert.equal(await isFullScreen(app), false, 'F11 toggles display mode');
await pressNative('Return', ['alt']);
await page.waitForTimeout(800);
assert.equal(await isFullScreen(app), true, 'Alt+Enter toggles display mode');
await pressNative('F11');
await page.waitForTimeout(800);
await page.getByRole('button', { name: /Continue/ }).first().click();
await page.getByRole('heading', { name: 'Bristol Breakers', exact: true }).waitFor();
assert.equal(readRow().revision, played.revision, 'reopening does not rewrite the career');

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
assert.ok(fs.existsSync(path.join(careersDir, played.id + '.hdcareer.prev')));
await app.close();

// 6. On a Steam Deck (or in Big Picture) a first start uses the TV layout.
const deckDir = fs.mkdtempSync(path.join(os.tmpdir(), 'hardwood-desktop-deck-'));
({ app, page } = await launch({ SteamDeck: '1' }, deckDir));
assert.ok(await page.evaluate(() => document.body.classList.contains('density-tv')), 'Steam Deck start should use the TV layout');
await app.close();
fs.rmSync(deckDir, { recursive: true, force: true });

assert.deepEqual(pageErrors, []);
console.log(`Desktop: new career file, checkpoint + previous copy, settings display mode, F11, cold relaunch Continue, `
  + `disk-full report without overwrite, damaged-file start-up, Steam Deck TV layout passed. Data folder: ${dataDir}`);
