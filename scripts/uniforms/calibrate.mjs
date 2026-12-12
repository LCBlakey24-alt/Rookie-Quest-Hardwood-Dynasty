// A dark home print can change the apparent shirt colour. Measure the printed
// torso under the game's studio light before selecting a road shell.
import { createServer } from 'vite';
import { execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';

const output = path.resolve(process.argv[2] ?? '.', 'src/data');
const server = await createServer({
  configFile: false,
  appType: 'custom',
  server: { middlewareMode: true, ws: false },
  optimizeDeps: { noDiscovery: true },
});
const luminance = Array.from({ length: 256 }, (_, k) =>
  k / 255 <= 0.04045 ? k / 255 / 12.92 : ((k / 255 + 0.055) / 1.055) ** 2.4,
);
function torsoLight(data) {
  const values = [];
  for (let y = 100; y < 304; y += 3)
    for (let x = 52; x < 228; x += 3) {
      const i = (y * 280 + x) * 4;
      if (data[i + 3] > 128)
        values.push(
          0.2126 * luminance[data[i]] + 0.7152 * luminance[data[i + 1]] + 0.0722 * luminance[data[i + 2]],
        );
    }
  return values.sort((a, b) => a - b)[values.length >> 1];
}
try {
  const { allStockClubs } = await server.ssrLoadModule('/src/data/competitions.ts');
  const { uniformFabric, paintUniform } = await server.ssrLoadModule('/src/game/uniformFabric.ts');
  const { contrast } = await server.ssrLoadModule('/src/game/clubTheme.ts');
  const { defaultRoadColour } = await server.ssrLoadModule('/src/game/clubVisuals.ts');
  const views = ['front', 'back'];
  const maps = views.map((v) =>
    execFileSync('python3', [
      '-c',
      'from PIL import Image;import sys;sys.stdout.buffer.write(Image.open(sys.argv[1]).tobytes())',
      'public/assets/kit-materials/' + v + '.png',
    ]),
  );
  const changes = {};
  for (const team of allStockClubs) {
    const home = uniformFabric(team, 'home'),
      road = uniformFabric(team, 'away');
    const original = defaultRoadColour(home.body);
    const alternative = original === '#fafbfe' ? '#070b12' : '#fafbfe';
    const homeLight = views.map((v, i) => torsoLight(paintUniform(maps[i], home, v)));
    function score(body) {
      return Math.min(
        contrast(home.body, body),
        ...views.map((v, i) => {
          const r = torsoLight(paintUniform(maps[i], { ...road, body }, v)),
            h = homeLight[i];
          return (Math.max(r, h) + 0.05) / (Math.min(r, h) + 0.05);
        }),
      );
    }
    const initial = score(original);
    if (initial < 3.65 && score(alternative) > initial)
      changes[team.id] = [home.body.toLowerCase(), alternative];
  }
  mkdirSync(output, { recursive: true });
  writeFileSync(path.join(output, 'uniformRoad.json'), JSON.stringify(changes, null, 2) + '\n');
} finally {
  await server.close();
}
