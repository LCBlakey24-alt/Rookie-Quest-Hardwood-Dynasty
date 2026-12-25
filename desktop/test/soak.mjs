// Long-career soak of the desktop build with a disposable, fictional career.
// Plays whole seasons through the game's own screens and records, per season:
// simulation and rollover time, career file size, memory, load time after a
// cold relaunch, and anything written to the problem log.
//
// Run from desktop/ after `npm run web`:
//   SOAK_SEASONS=25 xvfb-run -a npm run test:soak
// (root/containers also need ELECTRON_EXTRA_ARGS=--no-sandbox).
// Optional: SOAK_CLUB (default Bristol Breakers), SOAK_RELAUNCH (seasons after
// which to quit and cold-relaunch, default 1,5,10), SOAK_DATA_DIR, SOAK_REPORT.
// Not part of `npm test` or CI: 25 seasons take about 25 minutes. A board
// dismissal ends the run early; that is a result, not a failure.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const { _electron } = require(process.env.PLAYWRIGHT_MODULE ?? 'playwright-core');
const desktopDir = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const seasons = Number(process.env.SOAK_SEASONS ?? 10);
const club = process.env.SOAK_CLUB ?? 'Bristol Breakers';
const relaunchAfter = new Set((process.env.SOAK_RELAUNCH ?? '1,5,10').split(',').map(Number).concat(seasons));
const dataDir = process.env.SOAK_DATA_DIR ?? fs.mkdtempSync(path.join(os.tmpdir(), 'hardwood-soak-'));
const careersDir = path.join(dataDir, 'Saves', 'careers');
const problemLog = path.join(dataDir, 'Logs', 'problems.log');
const report = process.env.SOAK_REPORT ?? path.join(dataDir, 'soak-report.json');
const extraArgs = (process.env.ELECTRON_EXTRA_ARGS ?? '').split(' ').filter(Boolean);
const pageErrors = [];
const dialogs = [];
const rows = [];
const notes = [];

const button = (page, name) => page.getByRole('button', { name, exact: true });
const seconds = ms => Math.round(ms / 100) / 10;

async function titleScreen(page) {
  await page.waitForSelector('#hd-title-new, .hd-skip');
  await page.locator('.hd-skip').click({ timeout: 3000 }).catch(() => {});
  await page.locator('.hd-opening').waitFor({ state: 'detached' });
  await page.waitForSelector('#hd-title-new');
}

async function launch() {
  const started = Date.now();
  const app = await _electron.launch({
    args: [desktopDir, ...extraArgs], executablePath: require('electron'),
    env: { ...process.env, HARDWOOD_DATA_DIR: dataDir },
  });
  const page = await app.firstWindow();
  page.setDefaultTimeout(30000);
  page.on('pageerror', error => pageErrors.push(error.message));
  page.on('dialog', dialog => { dialogs.push(dialog.message()); dialog.accept().catch(() => {}); });
  await titleScreen(page);
  return { app, page, toTitle: Date.now() - started };
}

/** Wait until the game has finished writing the career, then measure what is on disk. */
async function saved(page) {
  await page.getByText('Saving career…', { exact: true }).waitFor({ state: 'detached', timeout: 120000 }).catch(() => {});
  await page.waitForTimeout(1500);
  const files = fs.readdirSync(careersDir).map(name => ({ name, bytes: fs.statSync(path.join(careersDir, name)).size }));
  return { careerBytes: Math.max(0, ...files.filter(f => f.name.endsWith('.hdcareer')).map(f => f.bytes)),
    folderBytes: files.reduce((sum, f) => sum + f.bytes, 0), files: files.length };
}

const memory = page => page.evaluate(() => ({
  heapMb: Math.round((performance.memory?.usedJSHeapSize ?? 0) / 1048576),
  domNodes: document.getElementsByTagName('*').length,
}));

async function openPage(page, name, ready) {
  const started = Date.now();
  await page.getByRole('navigation', { name: 'Main navigation' }).getByRole('button', { name, exact: true }).click();
  await ready.waitFor({ timeout: 60000 });
  return Date.now() - started;
}

const navTo = (page, name) => page.getByRole('navigation', { name: 'Main navigation' }).getByRole('button', { name, exact: true }).click();

/** Renew every expiring deal the club can afford, as a GM keeping a squad together would. */
async function renewDeals(page) {
  await navTo(page, 'Contracts');
  let renewed = 0;
  for (let attempt = 0; attempt < 20; attempt++) {
    const renew = page.getByRole('button', { name: 'Renew', exact: true }).and(page.locator(':enabled'));
    const before = await renew.count();
    if (!before) break;
    await renew.first().click();
    await page.waitForTimeout(250);
    if (await renew.count() >= before) break;
    renewed++;
  }
  return renewed;
}

/** Offer a free agent a deal through Contract Offers and sign him if he agrees. */
async function signFreeAgent(page, skip) {
  await navTo(page, 'Free Agents');
  const targets = page.getByRole('button', { name: /^Negotiate with / });
  const total = await targets.count();
  for (let index = skip; index < Math.min(total, skip + 12); index++) {
    await navTo(page, 'Free Agents');
    await targets.nth(index).click();
    await page.getByRole('heading', { name: 'Contract Offers' }).waitFor();
    const send = button(page, 'Send contract offer');
    await page.getByLabel(/^Annual salary/).fill('30000');
    if (!await send.isEnabled()) continue;
    await send.click();
    const status = page.getByRole('article', { name: 'Negotiation status' });
    await status.waitFor();
    for (let round = 0; round < 3; round++) {
      const sign = button(page, 'Sign agreed contract');
      if (await sign.count() && await sign.isEnabled()) {
        await sign.click();
        await status.getByText(/^Signed/).waitFor();
        return index + 1;
      }
      const counter = button(page, 'Load counteroffer');
      if (!await counter.count()) break;
      await counter.click();
      if (!await send.isEnabled()) break;
      await send.click();
      await page.waitForTimeout(250);
    }
    const withdraw = button(page, 'Withdraw offer');
    if (await withdraw.count()) await withdraw.click();
  }
  throw new Error('No free agent would sign in the offseason.');
}

/** Renew, then sign free agents until next season's squad is big enough to start. */
async function fillRoster(page, offseason) {
  const made = { renewed: await renewDeals(page), signed: 0 };
  let skip = 0;
  for (let attempt = 0; attempt < 12; attempt++) {
    await navTo(page, 'Summary');
    if (!/Renew or sign \d+ more/.test((await offseason.textContent()) ?? '')) return made;
    skip = await signFreeAgent(page, skip);
    made.signed++;
  }
  throw new Error('Could not reach the minimum roster in the offseason.');
}

async function playSeason(page, season) {
  const nav = page.getByRole('navigation', { name: 'Main navigation' });
  const row = { season };
  await nav.getByRole('button', { name: 'Dashboard', exact: true }).click();

  // Regular season.
  const shortcuts = page.getByText('Simulation shortcuts', { exact: true });
  await shortcuts.waitFor();
  if (!await button(page, 'Finish Regular Season').isVisible()) await shortcuts.click();
  let started = Date.now();
  await button(page, 'Finish Regular Season').click();
  const seasonEnd = button(page, 'Simulate To Season End');
  const summary = button(page, 'Open Season Summary');
  const leftover = button(page, 'Finish Remaining League Games');
  await seasonEnd.or(summary).or(leftover).first().waitFor({ timeout: 300000 });
  if (await leftover.isVisible()) {
    await leftover.click();
    await seasonEnd.or(summary).first().waitFor({ timeout: 300000 });
  }
  row.regularSeasonS = seconds(Date.now() - started);

  // Playoffs.
  started = Date.now();
  const offseason = page.getByRole('article', { name: 'Offseason' });
  if (await seasonEnd.isVisible()) {
    // The game opens the season summary itself once the final is played.
    await seasonEnd.click();
    await summary.or(offseason).first().waitFor({ timeout: 300000 });
  }
  row.playoffsS = seconds(Date.now() - started);
  if (!await offseason.isVisible()) {
    await nav.getByRole('button', { name: 'Summary', exact: true }).click();
    await offseason.waitFor({ timeout: 60000 });
  }
  Object.assign(row, await saved(page), await memory(page));
  row.record = (await page.getByText(/^\d{1,2}[-–]\d{1,2}$/).first().textContent({ timeout: 2000 }).catch(() => null)) ?? undefined;

  if (season >= seasons) return row;
  const next = button(page, `Start Season ${season + 1}`);
  const archive = button(page, 'Archive season & open job centre');
  if (await archive.count()) {
    notes.push(`Season ${season}: the board ended the contract; the soak stops at the job centre.`);
    row.dismissed = true;
    return row;
  }
  Object.assign(row, await fillRoster(page, offseason));
  started = Date.now();
  await next.click();
  await page.getByRole('region', { name: 'Club calendar' }).filter({ hasText: `Season ${season + 1}` }).waitFor({ timeout: 300000 });
  row.rolloverS = seconds(Date.now() - started);
  return row;
}

async function coldLoad(season) {
  const { app, page, toTitle } = await launch();
  const started = Date.now();
  await button(page, 'Continue').click();
  await page.getByRole('heading', { name: club, exact: true }).waitFor({ timeout: 120000 });
  const load = { season, launchToTitleS: seconds(toTitle), continueToCareerS: seconds(Date.now() - started) };
  // The file on disk must hold the point the career had reached, not an earlier one.
  const expected = season >= seasons ? `Season ${season} · Offseason` : `Season ${season + 1}`;
  await page.getByRole('region', { name: 'Club calendar' }).filter({ hasText: expected }).waitFor({ timeout: 30000 });
  load.reopenedAt = expected;
  return { app, page, load };
}

const loads = [];
let { app, page } = await launch();
try {
  await button(page, 'New GM Career').click();
  await button(page, 'Confirm manager profile').click();
  await button(page, `View club offer: ${club}`).click();
  await page.getByLabel('Career name').fill('Soak Test Career');
  await button(page, 'Accept job').click();
  await page.getByRole('heading', { name: club, exact: true }).waitFor();

  for (let season = 1; season <= seasons; season++) {
    const row = await playSeason(page, season);
    rows.push(row);
    console.log(JSON.stringify(row));
    if (row.dismissed) break;
    if (relaunchAfter.has(season)) {
      await saved(page);
      await app.close();
      const again = await coldLoad(season);
      ({ app, page } = again);
      loads.push(again.load);
      console.log(JSON.stringify(again.load));
      // Page-open times on the grown career.
      const nav = page.getByRole('navigation', { name: 'Main navigation' });
      const timings = { season };
      for (const name of ['Roster', 'Summary', 'Analytics', 'Board & Finance', 'Dashboard']) {
        const begin = Date.now();
        await nav.getByRole('button', { name, exact: true }).click();
        await nav.getByRole('button', { name, exact: true }).and(page.locator('[aria-current="page"]')).waitFor();
        await page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))));
        timings[name] = Date.now() - begin;
      }
      loads.push({ pageOpenMs: timings });
      console.log(JSON.stringify({ pageOpenMs: timings }));
    }
  }
} catch (error) {
  notes.push(`Stopped early: ${error.message.split('\n')[0]}`);
  await page.screenshot({ path: path.join(dataDir, 'soak-stopped.png') }).catch(() => {});
  fs.writeFileSync(path.join(dataDir, 'soak-stopped.txt'), await page.locator('body').ariaSnapshot().catch(() => String(error)));
  process.exitCode = 1;
} finally {
  await app.close().catch(() => {});
}

const problems = fs.existsSync(problemLog) ? fs.readFileSync(problemLog, 'utf8') : '';
const result = { club, seasonsAsked: seasons, seasonsPlayed: rows.length, rows, loads, notes,
  pageErrors, problemLogBytes: problems.length, confirmations: dialogs.length, dataDir };
fs.writeFileSync(report, JSON.stringify(result, null, 2));
console.log(`Soak: ${rows.length}/${seasons} seasons. Page errors: ${pageErrors.length}. Problem log: ${problems.length} bytes. Report: ${report}`);
if (notes.length) console.log(notes.join('\n'));
if (pageErrors.length || problems.length) process.exitCode = 1;
