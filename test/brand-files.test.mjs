import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const official = [
  ...['logo-dark.svg', 'logo-light.svg', 'tagline-dark.svg', 'tagline-light.svg', 'logo-dark.webp']
    .map(file => 'public/branding/hardwood-champions/hardwood-champions-' + file),
  'public/branding/hardwood-dynasty/hardwood-dynasty-logo.svg',
  'public/branding/hardwood-dynasty/hardwood-dynasty-logo-light.svg',
  'public/branding/hardwood-dynasty/hardwood-dynasty-icon.svg',
  'public/branding/hardwood-dynasty/hardwood-dynasty-mark.svg',
  'public/branding/hardwood-dynasty/rookie-quest-games-symbol.svg',
  'public/branding/hardwood-dynasty/rookie-quest-games-symbol.webp',
  'public/art/hardwood-dynasty-mini.webp',
  'public/art/hardwood-dynasty-192.png',
  'public/art/hardwood-dynasty-icon.png',
  'public/art/hardwood-dynasty.ico',
  'packaging/brand/hardwood-dynasty.icns',
];
// docs/BRAND.md: older logos kept only so old links do not break.
const retired = [
  'hardwood-dynasty/primary.svg', 'hardwood-dynasty/wordmark.svg', 'hardwood-dynasty/emblem.svg',
  'hardwood-dynasty/monochrome.svg', 'hardwood-dynasty/crown.png', 'art/hardwood-dynasty-logo.webp',
];

function files(dir) {
  return readdirSync(join(root, dir)).flatMap((name) => {
    const path = join(dir, name);
    return statSync(join(root, path)).isDirectory() ? files(path) : [path];
  });
}

test('every official logo and icon file in the brand note is present', () => {
  for (const file of official) assert.ok(existsSync(join(root, file)), `${file} is missing`);
});

test('the game, its page and the desktop shell use no retired logo file', () => {
  const sources = [
    ...files('src').filter((file) => /\.(tsx?|css)$/.test(file)),
    'index.html', 'public/site.webmanifest', 'desktop/main.cjs', 'desktop/package.json',
  ];
  for (const file of sources) {
    const text = readFileSync(join(root, file), 'utf8');
    for (const name of retired) assert.ok(!text.includes(name), `${file} still uses the retired ${name}`);
  }
});

test('the publisher credit and the recovery screen show the official files, not typed or redrawn stand-ins', () => {
  const landing = readFileSync(join(root, 'src/components/LandingScreen.tsx'), 'utf8');
  assert.match(landing, /branding\/hardwood-dynasty\/rookie-quest-games-symbol\.svg/);
  assert.match(landing, /hardwood-champions-tagline-dark\.svg/);
  assert.match(landing, /<GameWordmark tagline \/>/);
  assert.match(landing, /hardwood-champions-logo-dark\.svg/);
  const crash = readFileSync(join(root, 'src/components/CrashScreen.tsx'), 'utf8');
  assert.match(crash, /branding\/hardwood-champions\/hardwood-champions-logo-dark\.svg/);
});

test('the installed program carries the game’s name while its technical identity stays the same', () => {
  const desktop = JSON.parse(readFileSync(join(root,'desktop/package.json'),'utf8'));
  assert.equal(desktop.productName, 'Hardwood Champions');
  assert.equal(desktop.build.productName, 'Hardwood Champions');
  assert.equal(desktop.build.appId, 'games.rookiequest.hardwooddynasty');
  const manifest = JSON.parse(readFileSync(join(root,'public/site.webmanifest'),'utf8'));
  assert.equal(manifest.name,'Hardwood Champions');
  assert.equal(manifest.start_url,'./');
  assert.equal(manifest.id, undefined);
});
