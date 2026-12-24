// Run from the repository root. Vite reads the same TypeScript as the offline game.
import { createServer } from 'vite';
import { readFileSync, mkdtempSync, mkdirSync, existsSync, renameSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const root = process.cwd();
const destination = path.resolve(process.argv[2] ?? root);
mkdirSync(destination, { recursive: true });
const lock = path.join(destination, '.uniform-production');
mkdirSync(lock);
const out = path.join(lock, 'next');
const raw = mkdtempSync(path.join(tmpdir(), 'hardwood-fabric-'));
let server;
try {
  execFileSync(process.execPath, ['scripts/uniforms/calibrate.mjs', out], { stdio: 'inherit' });
  const calibrated = JSON.parse(readFileSync(path.join(out, 'src/data/uniformRoad.json'), 'utf8'));
  server = await createServer({
    configFile: false,
    server: { middlewareMode: true, ws: false, watch: null },
    appType: 'custom',
    optimizeDeps: { noDiscovery: true },
  });
  const { competitions, leagueKeys } = await server.ssrLoadModule('/src/data/competitions.ts');
  const { uniformFabric, paintUniform, fabricKey, assetName, uniformWidth, uniformHeight } =
    await server.ssrLoadModule('/src/game/uniformFabric.ts');
  const { kitSides, defaultRoadColour } = await server.ssrLoadModule('/src/game/clubVisuals.ts');
  const { contrast } = await server.ssrLoadModule('/src/game/clubTheme.ts');
  const manifest = { version: 1, width: uniformWidth, height: uniformHeight, clubs: {} };
  const index = {};
  const views = ['front', 'back'];
  const maps = Object.fromEntries(
    views.map((view) => [
      view,
      new Uint8ClampedArray(
        execFileSync('python3', [
          '-c',
          "from PIL import Image;import sys;sys.stdout.buffer.write(Image.open(sys.argv[1]).convert('RGBA').tobytes())",
          'public/assets/kit-materials/' + view + '.png',
        ]),
      ),
    ]),
  );
  const kits = path.join(out, 'public/assets/kits');
  mkdirSync(kits, { recursive: true });
  for (const league of leagueKeys) {
    const comp = competitions[league];
    for (const team of comp.teams) {
      if (manifest.clubs[team.id] || !/^[a-z0-9-]+$/.test(team.id))
        throw Error('Invalid or duplicate team ID ' + team.id);
      const entry = {
        name: team.name,
        league,
        competition: comp.title,
        country: team.nation,
        primary: team.primaryColor,
        secondary: team.secondaryColor,
        trim: team.tertiaryColor,
        designs: {},
      };
      manifest.clubs[team.id] = entry;
      index[team.id] = [];
      mkdirSync(path.join(raw, team.id));
      for (const side of kitSides) {
        const fabric = uniformFabric(team, side);
        if (side === 'away' && !team.kit)
          fabric.body = calibrated[team.id]?.[1] ?? defaultRoadColour(team.primaryColor);
        const label = side === 'alternate' ? 'third' : side;
        const files = {};
        index[team.id].push(fabricKey(fabric));
        for (const view of views) {
          const filename = assetName(side, view, false);
          files[view] = 'assets/kits/' + team.id + '/' + filename;
          files[view + 'Thumb'] = 'assets/kits/' + team.id + '/' + assetName(side, view, true);
          writeFileSync(path.join(raw, team.id, filename + '.rgba'), paintUniform(maps[view], fabric, view));
        }
        entry.designs[label] = { id: team.id + '/' + label, ...fabric, files };
      }
      entry.contrast = Number(contrast(entry.designs.home.body, entry.designs.away.body).toFixed(2));
    }
    console.log(league, comp.teams.length);
  }
  writeFileSync(path.join(kits, 'manifest.json'), JSON.stringify(manifest, null, 2) + '\n');
  const data = path.join(out, 'src/data');
  mkdirSync(data, { recursive: true });
  writeFileSync(path.join(data, 'uniformStock.json'), JSON.stringify(index) + '\n');
  execFileSync('python3', ['scripts/uniforms/catalog.py', out, raw], { stdio: 'inherit' });
  execFileSync('python3', ['scripts/uniforms/pixels.py', out], { stdio: 'inherit' });
  execFileSync('python3', ['scripts/uniforms/verify.py', out], { stdio: 'inherit' });
  const installed = [];
  const backups = [];
  try {
    for (const relative of [
      'public/assets/kits',
      'docs/uniforms/contact-sheets',
      'docs/uniforms/inventory.csv',
      'src/data/uniformRoad.json',
      'src/data/uniformStock.json',
      'src/data/uniformLight.json',
    ]) {
      const target = path.join(destination, relative);
      mkdirSync(path.dirname(target), { recursive: true });
      if (existsSync(target)) {
        const backup = path.join(lock, 'previous-' + backups.length);
        renameSync(target, backup);
        backups.push([target, backup]);
      }
      renameSync(path.join(out, relative), target);
      installed.push(target);
    }
  } catch (error) {
    for (const target of installed.reverse()) rmSync(target, { recursive: true, force: true });
    for (const [target, backup] of backups.reverse()) renameSync(backup, target);
    throw error;
  }
} finally {
  await server?.close();
  rmSync(lock, { recursive: true, force: true });
  rmSync(raw, { recursive: true, force: true });
}
