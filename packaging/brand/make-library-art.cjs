// Re-makes the store library artwork from the official logo files.
// The logo is placed exactly as drawn: no recolouring, stretching or effects.
// Only the arena photograph behind it is cropped and darkened.
//
//   node packaging/brand/make-library-art.cjs
//
// Needs Playwright with Chromium (not a project dependency).
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright');

const here = __dirname;
const brand = path.join(here, '..', '..', 'public', 'branding', 'hardwood-dynasty');
const uri = (file, type) => `data:${type};base64,${fs.readFileSync(file).toString('base64')}`;
const logo = uri(path.join(brand, 'hardwood-dynasty-logo.svg'), 'image/svg+xml');
const arena = uri(path.join(here, 'library-hero-3840x1240.jpg'), 'image/jpeg');

// focus: which part of the arena photograph sits behind the logo (CSS object-position).
// shade: darkens the photograph only, so the logo stays readable at capsule size.
const pages = [
  { file: 'library-logo-1280x720.png', width: 1280, height: 720, transparent: true,
    logo: 'left: 50px; top: 179px; width: 1180px;' },
  { file: 'library-capsule-600x900.png', width: 600, height: 900, focus: '66% 50%',
    shade: 'linear-gradient(180deg, #02060dcc 0%, #02060d99 46%, #02060d00 72%)',
    logo: 'left: 30px; top: 250px; width: 540px;' },
  { file: 'library-square-1024.png', width: 1024, height: 1024, focus: '68% 50%',
    shade: 'linear-gradient(180deg, #02060dcc 0%, #02060d99 44%, #02060d00 70%)',
    logo: 'left: 72px; top: 270px; width: 880px;' },
];

const html = (page) => `<!doctype html><meta charset="utf-8"><style>
  html, body { margin: 0; width: ${page.width}px; height: ${page.height}px; overflow: hidden; background: transparent; }
  .arena, .shade { position: absolute; inset: 0; width: 100%; height: 100%; }
  .arena { object-fit: cover; object-position: ${page.focus || 'center'}; }
  .shade { background: ${page.shade || 'none'}; }
  .logo { position: absolute; height: auto; ${page.logo} }
</style>
${page.transparent ? '' : `<img class="arena" src="${arena}" alt=""><div class="shade"></div>`}
<img class="logo" src="${logo}" alt="Hardwood Dynasty">`;

(async () => {
  const browser = await chromium.launch();
  for (const page of pages) {
    const tab = await browser.newPage({ viewport: { width: page.width, height: page.height }, deviceScaleFactor: 1 });
    await tab.setContent(html(page));
    await tab.waitForFunction(() => [...document.images].every((image) => image.complete && image.naturalWidth > 0));
    await tab.screenshot({ path: path.join(here, page.file), omitBackground: Boolean(page.transparent) });
    await tab.close();
    console.log('wrote', page.file);
  }
  await browser.close();
})();
