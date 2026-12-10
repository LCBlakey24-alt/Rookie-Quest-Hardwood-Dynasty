import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { createServer } from 'vite';

// Run with npm run test:ui. Set CHROMIUM_PATH to use a system browser.
const server = await createServer({ server: { host: '127.0.0.1', port: 4174, strictPort: true } });
await server.listen();
let browser;
try {
  browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined });
  const errors = [];
  let screens = 0;
  for (const viewport of [{ width: 1920, height: 1080 }, { width: 1366, height: 768 }, { width: 390, height: 844 }]) {
    const context = await browser.newContext({ viewport, reducedMotion: 'reduce' });
    const page = await context.newPage();
    page.setDefaultTimeout(10000);
    page.on('pageerror', error => errors.push(error.message));
    await page.goto('http://127.0.0.1:4174');
    await page.getByRole('button', { name: 'New GM Career', exact: true }).click();
    await page.getByRole('button', { name: 'View club offer: Bristol Breakers', exact: true }).click();
    await page.getByRole('button', { name: 'Accept job', exact: true }).click();
    const labels = await page.locator('.sidebar-nav button:not(:disabled)').evaluateAll(nodes => nodes.map(node => node.getAttribute('aria-label')).filter(label => label !== 'Main menu'));
    for (const name of labels) {
      await page.getByRole('navigation').getByRole('button', { name, exact: true }).click();
      const dimensions = await page.evaluate(() => ({ width: innerWidth, height: innerHeight, scrollWidth: document.documentElement.scrollWidth, scrollHeight: document.documentElement.scrollHeight }));
      assert(dimensions.scrollWidth <= dimensions.width + 1, `${name}: horizontal page overflow at ${viewport.width}`);
      assert(dimensions.scrollHeight <= dimensions.height + 1, `${name}: vertical page overflow at ${viewport.width}`);
      await page.locator('.content-area').evaluate(node => { node.scrollTop = node.scrollHeight; });
      assert(await page.locator('.content-area').evaluate(node => node.scrollHeight <= node.clientHeight || node.scrollTop > 0), `${name}: workspace cannot scroll`);
      screens++;
    }
    await page.getByRole('navigation').getByRole('button', { name: 'Roster', exact: true }).click();
    const player = page.locator('[data-profile-player]').last();
    await player.scrollIntoViewIfNeeded();
    const rosterTop = await page.locator('.content-area').evaluate(node => node.scrollTop);
    await player.click();
    assert(await page.locator('.content-area').evaluate(node => node.scrollTop < 100), 'Profile must open at its top');
    await page.getByRole('button', { name: /back to (squad|roster)/i }).click();
    const restoredTop = await page.locator('.content-area').evaluate(node => node.scrollTop);
    assert(Math.abs(restoredTop - rosterTop) < 3, 'Returning to roster must restore its scroll position');
    await page.getByRole('navigation').getByRole('button', { name: 'Dashboard', exact: true }).click();
    await page.getByRole('button', { name: 'Play My Next Game', exact: true }).click();
    await page.getByRole('button', { name: 'Keep Plan', exact: true }).click();
    await page.reload();
    await page.getByRole('button', { name: 'Continue career', exact: true }).click();
    assert(await page.locator('.app-shell').isVisible(), 'Career resumes after match and reload');
    if (viewport.width === 1366) {
      await page.getByRole('button', { name: 'Main menu', exact: true }).click();
      await page.getByRole('button', { name: 'Settings', exact: true }).click();
      await page.getByLabel('Display layout').selectOption('TV');
      await page.getByRole('button', { name: 'Back to main menu', exact: true }).click();
      await page.getByRole('button', { name: 'Load Game', exact: true }).click();
      assert(await page.getByRole('heading', { name: 'Load Game', exact: true }).isVisible());
      await page.getByRole('button', { name: 'Back to main menu', exact: true }).click();
      await page.getByRole('button', { name: 'Continue career', exact: true }).click();
      const toggle = page.getByRole('button', { name: 'Toggle sidebar navigation', exact: true });
      await toggle.click();
      assert.equal(await toggle.getAttribute('aria-expanded'), 'false');
      await page.getByRole('navigation').getByRole('button', { name: 'Training', exact: true }).click();
    }
    await context.close();
  }
  const { teams } = await server.ssrLoadModule('/src/data/teams.ts');
  const { clubBrands } = await server.ssrLoadModule('/src/data/clubBrands.ts');
  const palettes = new Set();
  for (const team of teams) {
    const context = await browser.newContext({ viewport: { width: 1366, height: 768 }, reducedMotion: 'reduce' });
    const page = await context.newPage();
    page.setDefaultTimeout(10000);
    page.on('pageerror', error => errors.push(error.message));
    await page.goto('http://127.0.0.1:4174');
    await page.getByRole('button', { name: 'New GM Career', exact: true }).click();
    const offerButton = page.getByRole('button', { name: `View club offer: ${team.name}`, exact: true });
    const card = offerButton.locator('xpath=ancestor::article[1]');
    assert((await card.locator('h3').evaluate(node => getComputedStyle(node).fontFamily)).includes(clubBrands[team.id].font));
    assert(await card.locator('img').first().evaluate(node => node.complete && node.naturalWidth > 0));
    await offerButton.click();
    await page.getByRole('button', { name: 'Accept job', exact: true }).click();
    const font = clubBrands[team.id];
    const loaded = await page.evaluate(async ({ font, weight }) => (await document.fonts.load(`${weight} 24px "HD ${font}"`)).length, font);
    assert(loaded > 0, `${team.name} font must load from local assets`);
    const appearance = await page.locator('.app-shell').evaluate(node => ({
      primary: getComputedStyle(node).getPropertyValue('--club-primary').trim(),
      background: getComputedStyle(node).backgroundColor,
      font: getComputedStyle(node.querySelector('.hero-card h2')).fontFamily,
    }));
    assert.equal(appearance.primary, team.primaryColor);
    const actionBackground = await page.getByRole('button', { name: 'Coach Live', exact: true }).evaluate(node => getComputedStyle(node).backgroundColor);
    const expectedRGB = `rgb(${[1,3,5].map(index => parseInt(team.primaryColor.slice(index,index + 2),16)).join(', ')})`;
    assert.equal(actionBackground, expectedRGB, `${team.name} match action must use the club palette`);
    assert(appearance.font.includes(font.font));
    palettes.add(appearance.background);
    await page.reload();
    await page.getByRole('button', { name: 'Continue career', exact: true }).click();
    assert.equal(await page.locator('.app-shell').getAttribute('data-club'), team.id);
    assert.equal(await page.locator('.app-shell').evaluate(node => getComputedStyle(node).getPropertyValue('--club-primary').trim()),team.primaryColor);
    await page.getByRole('button', { name: 'Main menu', exact: true }).click();
    assert.equal(await page.locator('.gm-title-screen').evaluate(node => getComputedStyle(node).getPropertyValue('--club-font')), '', 'Team theme must not leak into the title screen');
    await context.close();
  }
  assert.equal(palettes.size, teams.length, 'Every club has a distinct home background');
  assert.deepEqual(errors, []);
  console.log(`Passed ${screens} screen/viewport checks, roster return navigation, and match/save/reload flows at all three sizes; all 12 club fonts, crests, palettes and saved identities.`);
} finally {
  await browser?.close();
  await server.close();
}
