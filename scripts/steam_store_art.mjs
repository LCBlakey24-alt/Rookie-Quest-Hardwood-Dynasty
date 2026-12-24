// Builds the store and library pictures at Valve's sizes from two files the game already uses, both unchanged:
// the approved wordmark and the title screen's arena picture. Nothing is drawn, recoloured or retyped.
//   node scripts/steam_store_art.mjs     needs Playwright with Chromium
import { mkdirSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE ?? 'playwright');
const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const out = path.join(root, 'packaging/steam/store');
const data = (file, type) => `data:${type};base64,${readFileSync(path.join(root, file)).toString('base64')}`;
const logo = data('public/branding/hardwood-champions/hardwood-champions-logo-dark.svg', 'image/svg+xml');
const arena = data('public/art/title-arena.webp', 'image/webp');
const across = 'linear-gradient(90deg, rgba(7,12,18,.86) 0%, rgba(7,12,18,.62) 48%, rgba(7,12,18,0) 78%)';
const down = 'linear-gradient(180deg, rgba(7,12,18,.9) 0%, rgba(7,12,18,.6) 38%, rgba(7,12,18,0) 62%)';
// name, width, height, picture size and position, shade, logo width and where its box sits
const pictures = [
  ['header-capsule', 920, 430, 'cover', '100% 78%', across, 'width:63%;left:4%;top:0;height:100%'],
  ['small-capsule', 462, 174, null, '', '', 'width:95%;left:2.5%;top:0;height:100%'],
  ['main-capsule', 1232, 706, 'cover', '100% 60%', across, 'width:60%;left:4.5%;top:0;height:92%'],
  ['vertical-capsule', 748, 896, 'auto 100%', '84% 50%', down, 'width:88%;left:6%;top:5%;height:30%'],
  ['library-capsule', 600, 900, 'auto 100%', '80% 50%', down, 'width:90%;left:5%;top:7%;height:27%'],
  ['page-background', 1438, 810, 'cover', '50% 50%', 'linear-gradient(rgba(7,12,18,.72), rgba(7,12,18,.72))', null],
];
mkdirSync(out, { recursive: true });
const browser = await chromium.launch();
for (const [name, width, height, size, position, shade, box] of pictures) {
  const page = await browser.newPage({ viewport: { width, height } });
  const background = size ? `${shade}, url(${arena}) ${position} / ${size} no-repeat #070c12` : 'radial-gradient(circle at 50% 40%, #0d2044, #040b1c)';
  await page.setContent(`<body style="margin:0;width:100vw;height:100vh;position:relative;overflow:hidden;background:${background}">
    ${box ? `<img src="${logo}" style="position:absolute;object-fit:contain;${box}">` : ''}</body>`);
  if (box) await page.locator('img').evaluate(image => image.decode());
  await page.screenshot({ path: path.join(out, `${name}-${width}x${height}.png`) });
  await page.close();
}
await browser.close();
