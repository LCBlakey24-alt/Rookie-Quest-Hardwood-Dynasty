// Writes public/legal/open-source-licences.txt: the licence of every npm package and font that ships inside the game.
// Run `node scripts/licence-notices.mjs` after changing a runtime dependency or a font. test/licence-notices.test.mjs
// fails when the file is out of date. Electron and Chromium add their own notices to the desktop folder.
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const root = fileURLToPath(new URL('..', import.meta.url));
export const noticesPath = path.join(root, 'public/legal/open-source-licences.txt');
const rule = '='.repeat(78);
const text = file => readFileSync(file, 'utf8').replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n').trim();
const byName = (a, b) => (a < b ? -1 : a > b ? 1 : 0);

function sourceFiles(folder) {
  return readdirSync(folder, { withFileTypes: true }).flatMap(entry => {
    const file = path.join(folder, entry.name);
    return entry.isDirectory() ? sourceFiles(file) : /\.tsx?$/.test(entry.name) ? [file] : [];
  });
}

/** Packages the game's source imports, and what those need to run. Vite is included for the small loader it adds to every build. */
export function shippedPackages() {
  const found = new Set(['vite']);
  const add = name => {
    if (found.has(name)) return;
    found.add(name);
    const { dependencies = {} } = JSON.parse(text(path.join(root, 'node_modules', name, 'package.json')));
    Object.keys(dependencies).forEach(add);
  };
  for (const file of sourceFiles(path.join(root, 'src'))) {
    for (const [, id] of text(file).matchAll(/(?:\bfrom|\bimport)\s*\(?\s*['"]([^'"\n]+)['"]/g)) {
      if (!/^(?:@[a-z0-9-]+\/)?[a-z0-9][\w.-]*(?:\/|$)/i.test(id)) continue;
      add(id.split('/').slice(0, id.startsWith('@') ? 2 : 1).join('/'));
    }
  }
  return [...found].sort(byName);
}

function packageNotice(name) {
  const folder = path.join(root, 'node_modules', name);
  const { version, license, homepage } = JSON.parse(text(path.join(folder, 'package.json')));
  const file = readdirSync(folder).find(entry => /^licen[cs]e(\.(md|txt))?$/i.test(entry));
  if (!file) throw new Error(`${name} has no licence file`);
  // Vite's file goes on to list what its own tools bundle. None of that is in the game.
  const body = name === 'vite' ? text(path.join(folder, file)).split('\n# Licenses of bundled dependencies')[0].trim() : text(path.join(folder, file));
  return `${rule}\n${name} ${version} (${license})\n${homepage ?? ''}\n${rule}\n\n${body}\n`;
}

/** Every font file in public/, with the licence text kept beside it. */
export function shippedFonts() {
  const walk = folder => readdirSync(folder, { withFileTypes: true }).flatMap(entry =>
    entry.isDirectory() ? walk(path.join(folder, entry.name)) : [path.join(folder, entry.name)]);
  return walk(path.join(root, 'public')).filter(file => /\.(woff2?|ttf|otf)$/i.test(file)).map(file => {
    const folder = path.dirname(file), stem = path.basename(file).replace(/\.[^.]+$/, ''), family = stem.split('-')[0];
    const names = [`${stem}-OFL.txt`, `${stem}.LICENSE.txt`, `${family}-LICENSE.txt`, `${family}-LICENSE.pdf`,
      ...(stem.startsWith('inter-') ? ['OFL-Inter.txt'] : [])];
    const licence = names.map(name => path.join(folder, name)).find(existsSync);
    return { font: path.relative(path.join(root, 'public'), file), licence: licence && path.relative(path.join(root, 'public'), licence) };
  }).sort((a, b) => byName(a.font, b.font));
}

function fontNotice({ font, licence }) {
  if (!licence) throw new Error(`${font} has no licence beside it`);
  const line = licence.endsWith('.txt')
    ? text(path.join(root, 'public', licence)).split('\n').find(row => /copyright/i.test(row) && !/^\s*(TERMS|2\.)/.test(row))?.trim() : undefined;
  return `${font}\n  ${line?.startsWith('Copyright') ? `${line}\n  ` : ''}Licence: ${licence}`;
}

export function notices() {
  return [
    'Open-source software and fonts in Hardwood Champions',
    '',
    'Hardwood Champions is made by Rookie Quest Games. It includes the software and fonts below, each under its own licence.',
    'The desktop version also includes Electron and Chromium. Their notices are in LICENSE.electron.txt and',
    'LICENSES.chromium.html in the game folder.',
    '',
    'SOFTWARE',
    '',
    ...shippedPackages().map(packageNotice),
    rule,
    'FONTS',
    'Each licence is a file in the game\'s web folder, beside the font it covers.',
    rule,
    '',
    shippedFonts().map(fontNotice).join('\n\n'),
    '',
  ].join('\n');
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  writeFileSync(noticesPath, notices());
  console.log(`Wrote ${path.relative(root, noticesPath)}`);
}
