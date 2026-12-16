// Smoke test of the PACKAGED game (the folder a player or Steam depot gets), with a
// disposable, fictional career. Build it first, then from desktop/:
//   node test/packaged-smoke.mjs                      (finds release/<platform>-unpacked)
//   node test/packaged-smoke.mjs "path/to/Hardwood Dynasty.exe"
// On Linux run it under xvfb-run, and as root add ELECTRON_EXTRA_ARGS=--no-sandbox.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const { _electron } = require(process.env.PLAYWRIGHT_MODULE ?? 'playwright-core');
const desktopDir = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const defaults = {
  win32: path.join(desktopDir, 'release', 'win-unpacked', 'Hardwood Dynasty.exe'),
  linux: path.join(desktopDir, 'release', 'linux-unpacked', 'hardwood-dynasty'),
};
const executable = path.resolve(process.argv[2] ?? defaults[process.platform] ?? '');
assert.ok(fs.existsSync(executable), `No packaged game at ${executable}. Build it with npm run pack:win or pack:linux.`);
// The packaged game must carry its own web build, not borrow the repository's.
assert.ok(fs.existsSync(path.join(path.dirname(executable), 'resources', 'web', 'index.html')), 'resources/web/index.html is missing');

// Non-ASCII on purpose: Windows profile folders often contain accented or CJK names.
const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'hardwood-packaged-Zoë-測試-'));
const careersDir = path.join(dataDir, 'Saves', 'careers');
const extraArgs = (process.env.ELECTRON_EXTRA_ARGS ?? '').split(' ').filter(Boolean);
const pageErrors = [];
const careerFiles = () => fs.existsSync(careersDir) ? fs.readdirSync(careersDir).filter(name => name.endsWith('.hdcareer')) : [];

async function launch() {
  const env = { ...process.env, HARDWOOD_DATA_DIR: dataDir };
  // Prove the package does not depend on a web build or shell elsewhere on this machine.
  delete env.HARDWOOD_WEB_ROOT;
  const app = await _electron.launch({ executablePath: executable, args: extraArgs, env, cwd: os.tmpdir() });
  const page = await app.firstWindow();
  page.setDefaultTimeout(30000);
  page.on('pageerror', error => pageErrors.push(error.message));
  await page.waitForSelector('#hd-title-new, .hd-skip');
  await page.locator('.hd-skip').click({ timeout: 3000 }).catch(() => {});
  await page.locator('.hd-opening').waitFor({ state: 'detached' });
  await page.waitForSelector('#hd-title-new');
  return { app, page };
}

async function waitFor(check, message, timeout = 30000) {
  const end = Date.now() + timeout;
  while (!check()) {
    if (Date.now() > end) throw new Error(message);
    await new Promise(resolve => setTimeout(resolve, 200));
  }
}

// 1. It starts as a packaged, fullscreen, offline game with its menu bar and dev tools off.
let { app, page } = await launch();
const info = await page.evaluate(() => window.hardwoodDesktop.info());
assert.equal(info.packaged, true, 'this is the packaged build');
assert.equal(info.platform, process.platform);
assert.equal(info.savesPath, path.join(dataDir, 'Saves'));
assert.match(info.version, /^\d+\.\d+\.\d+/);
assert.equal(await page.evaluate(() => location.origin + location.pathname), 'app://hardwood/index.html');
const shell = await app.evaluate(({ app: electronApp, BrowserWindow, Menu }) => {
  const win = BrowserWindow.getAllWindows()[0];
  return { name: electronApp.getName(), fullscreen: win.isFullScreen(), menu: Menu.getApplicationMenu() !== null,
    title: win.getTitle(), devTools: win.webContents.isDevToolsOpened() };
});
assert.equal(shell.name, 'Hardwood Dynasty');
assert.equal(shell.title, 'Hardwood Dynasty');
assert.equal(shell.fullscreen, true, 'a first start of the packaged game is fullscreen');
assert.equal(shell.menu, false, 'no application menu bar');
assert.equal(shell.devTools, false);
assert.equal(await page.locator('#hd-title-quit').textContent(), 'Quit to Desktop');
// Bundled art really loads from the package (a missing file would leave a broken image).
await page.waitForFunction(() => [...document.images].some(image => image.complete && image.naturalWidth > 0));
const broken = await page.evaluate(() => [...document.images].filter(image => image.complete && image.naturalWidth === 0).map(image => image.src));
assert.deepEqual(broken, [], 'every title-screen image loaded from the package');

// 2. A new career is written to a file and a played game is checkpointed.
await page.getByRole('button', { name: 'New GM Career' }).click();
await page.getByRole('button', { name: 'View club offer: Bristol Breakers' }).click();
await page.getByLabel('Career name').fill('Packaged Smoke Career');
await page.getByRole('button', { name: 'Accept job', exact: true }).click();
await page.getByRole('heading', { name: 'Bristol Breakers', exact: true }).waitFor();
await waitFor(() => careerFiles().length === 1, 'No career file was written.');
const file = path.join(careersDir, careerFiles()[0]);
const first = JSON.parse(fs.readFileSync(file, 'utf8'));
assert.equal(first.name, 'Packaged Smoke Career');
await page.getByRole('button', { name: 'Quick Sim My Next Game', exact: true }).click();
await waitFor(() => JSON.parse(fs.readFileSync(file, 'utf8')).revision > first.revision, 'The played game was not checkpointed to disk.');
const played = JSON.parse(fs.readFileSync(file, 'utf8'));
if (process.env.SCREENSHOT_DIR) await page.screenshot({ path: path.join(process.env.SCREENSHOT_DIR, `packaged-${process.platform}-dashboard.png`) });
await app.close();

// 3. A cold start offers Continue and opens the same career at the same checkpoint.
({ app, page } = await launch());
await page.getByRole('button', { name: 'Continue', exact: true }).click();
await page.getByRole('heading', { name: 'Bristol Breakers', exact: true }).waitFor();
assert.equal(JSON.parse(fs.readFileSync(file, 'utf8')).revision, played.revision, 'opening a career does not rewrite it');

// 4. Quit to Desktop from the title screen ends the process.
await page.getByRole('button', { name: 'Main menu', exact: true }).click();
const closed = new Promise(resolve => app.once('close', resolve));
await page.locator('#hd-title-quit').click();
await Promise.race([closed, new Promise((_, reject) => setTimeout(() => reject(new Error('Quit to Desktop did not close the game.')), 15000))]);

assert.deepEqual(pageErrors, []);
fs.rmSync(dataDir, { recursive: true, force: true });
console.log(`Packaged ${process.platform} build ${info.version}: fullscreen start, bundled art, new career file, checkpoint, `
  + `cold-start Continue and Quit to Desktop passed. (${executable})`);
