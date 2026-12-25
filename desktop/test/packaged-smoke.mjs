// Smoke test of the PACKAGED game (the folder a player or Steam depot gets), with a
// disposable, fictional career. Build it first, then from desktop/:
//   node test/packaged-smoke.mjs                      (finds release/<platform>-unpacked)
//   node test/packaged-smoke.mjs "path/to/Hardwood Champions.exe"
// On Linux run it under xvfb-run, and as root add ELECTRON_EXTRA_ARGS=--no-sandbox.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const { _electron } = require(process.env.PLAYWRIGHT_MODULE ?? 'playwright-core');
const desktopDir = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const defaults = {
  win32: path.join(desktopDir, 'release', 'win-unpacked', 'Hardwood Champions.exe'),
  linux: path.join(desktopDir, 'release', 'linux-unpacked', 'hardwood-champions'),
};
const executable = path.resolve(process.argv[2] ?? defaults[process.platform] ?? '');
assert.ok(fs.existsSync(executable), `No packaged game at ${executable}. Build it with npm run pack:win or pack:linux.`);
// The packaged game must carry its own web build, not borrow the repository's.
assert.ok(fs.existsSync(path.join(path.dirname(executable), 'resources', 'web', 'index.html')), 'resources/web/index.html is missing');

// What Windows shows for the file in Explorer and Task Manager. A folder built without
// editing the .exe (the default, so it also builds on Linux) still says "Electron", so this
// is only required where the build asked for it: HARDWOOD_EXPECT_EXE_DETAILS=1.
let exeDetails = '';
if (process.platform === 'win32') {
  const details = JSON.parse(execFileSync('powershell', ['-NoProfile', '-NonInteractive', '-Command',
    '(Get-Item -LiteralPath $env:HARDWOOD_EXE).VersionInfo | Select-Object ProductName, FileDescription, ProductVersion, CompanyName | ConvertTo-Json'],
  { env: { ...process.env, HARDWOOD_EXE: executable }, encoding: 'utf8' }));
  exeDetails = ` File details: ${details.ProductName} ${details.ProductVersion}, ${details.CompanyName}.`;
  if (process.env.HARDWOOD_EXPECT_EXE_DETAILS === '1') {
    const pkg = JSON.parse(fs.readFileSync(path.join(desktopDir, 'package.json'), 'utf8'));
    assert.equal(details.ProductName, pkg.productName, 'the .exe carries the game name');
    assert.equal(details.FileDescription, pkg.productName);
    assert.ok(String(details.ProductVersion).startsWith(pkg.version), `the .exe carries version ${pkg.version}, not ${details.ProductVersion}`);
  }
}

// Non-ASCII on purpose: Windows profile folders often contain accented or CJK names.
const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'hardwood-packaged-Zoë-測試-'));
const careersDir = path.join(dataDir, 'Saves', 'careers');
const extraArgs = (process.env.ELECTRON_EXTRA_ARGS ?? '').split(' ').filter(Boolean);
const pageErrors = [];
const networkRequests = [];
const careerFiles = () => fs.existsSync(careersDir) ? fs.readdirSync(careersDir).filter(name => name.endsWith('.hdcareer')) : [];

async function launch() {
  const env = { ...process.env, HARDWOOD_DATA_DIR: dataDir };
  // Prove the package does not depend on a web build or shell elsewhere on this machine.
  delete env.HARDWOOD_WEB_ROOT;
  const app = await _electron.launch({ executablePath: executable, args: extraArgs, env, cwd: os.tmpdir() });
  const page = await app.firstWindow();
  page.setDefaultTimeout(30000);
  page.on('pageerror', error => pageErrors.push(error.message));
  // Offline play: everything must come from the bundled files, never the network.
  page.on('request', request => { if (/^(https?|wss?):/i.test(request.url())) networkRequests.push(request.url()); });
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
// The licences of everything inside travel with it: the game's own list, readable in Settings, and Electron's beside the program.
assert.match(await page.evaluate(() => fetch('app://hardwood/legal/open-source-licences.txt').then(file => file.text())), /react-dom \d[\s\S]*interface-fonts\/OFL-Inter\.txt/);
for (const file of ['LICENSE.electron.txt', 'LICENSES.chromium.html']) assert.ok(fs.existsSync(path.join(path.dirname(executable), file)), file);
assert.equal(await page.evaluate(() => location.origin + location.pathname), 'app://hardwood/index.html');
const shell = await app.evaluate(({ app: electronApp, BrowserWindow, Menu }) => {
  const win = BrowserWindow.getAllWindows()[0];
  return { name: electronApp.getName(), fullscreen: win.isFullScreen(), menu: Menu.getApplicationMenu() !== null,
    title: win.getTitle(), devTools: win.webContents.isDevToolsOpened() };
});
assert.equal(shell.name, 'Hardwood Champions');
assert.equal(shell.title, 'Hardwood Champions');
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
await page.getByRole('button', { name: 'Confirm manager profile' }).click();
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
// A disk revision can become visible before the renderer acknowledges its queued write.
// Closing in that interval correctly triggers the native unsaved-career warning, which
// a headless smoke runner cannot dismiss. Wait for the real UI's durable-save signal;
// a failed save remains a test failure, not permission to bypass the quit guard.
await page.locator('.saving-note').waitFor({ state: 'hidden', timeout: 30000 });
assert.equal(await page.locator('.save-status[role="alert"]').count(), 0, 'career save completed without an unsaved warning');
const played = JSON.parse(fs.readFileSync(file, 'utf8'));
console.log(`Packaged checkpoint ${played.revision} confirmed; closing for cold relaunch.`);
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
// The game can close before the click call returns; that is the success case, so a
// "target closed" error from the click itself is ignored and the close is what is checked.
await page.locator('#hd-title-quit').click().catch((error) => {
  if (!/closed/i.test(String(error?.message))) throw error;
});
await Promise.race([closed, new Promise((_, reject) => setTimeout(() => reject(new Error('Quit to Desktop did not close the game.')), 15000))]);

assert.deepEqual(pageErrors, []);
fs.rmSync(dataDir, { recursive: true, force: true });
assert.deepEqual(networkRequests, [], 'the packaged game made network requests');
console.log(`Packaged ${process.platform} build ${info.version}: fullscreen start, bundled art, no network requests, new career file, `
  + `checkpoint, cold-start Continue and Quit to Desktop passed.${exeDetails} (${executable})`);
