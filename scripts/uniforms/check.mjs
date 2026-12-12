import assert from 'node:assert/strict';
import fs from 'node:fs';
import { execFileSync } from 'node:child_process';
import { createServer } from 'vite';

const server = await createServer({
  configFile: false,
  appType: 'custom',
  server: { middlewareMode: true, ws: false },
  optimizeDeps: { noDiscovery: true },
});
try {
  const { leagueKeys, competitions } = await server.ssrLoadModule('/src/data/competitions.ts');
  const { uniformFabric, assetName, fabricKey } = await server.ssrLoadModule('/src/game/uniformFabric.ts');
  const { kitSides } = await server.ssrLoadModule('/src/game/clubVisuals.ts');
  const { sponsorPlacement } = await server.ssrLoadModule('/src/game/kitPlacement.ts');
  const { clubs } = JSON.parse(fs.readFileSync('public/assets/kits/manifest.json'));
  const index = JSON.parse(fs.readFileSync('src/data/uniformStock.json'));
  const seen = new Set();
  for (const league of leagueKeys) {
    assert.ok(sponsorPlacement[league]);
    assert.ok(fs.existsSync('docs/uniforms/contact-sheets/' + league + '.webp'));
    for (const t of competitions[league].teams) {
      const stock = clubs[t.id];
      assert.ok(!seen.has(t.id), t.id);
      seen.add(t.id);
      assert.deepEqual(
        [stock.name, stock.league, stock.country, stock.primary, stock.secondary, stock.trim],
        [t.name, league, t.nation, t.primaryColor, t.secondaryColor, t.tertiaryColor],
      );
      assert.deepEqual(Object.keys(stock.designs), ['home', 'away', 'third']);
      assert.ok(stock.contrast >= 3, t.id);
      for (const [i, side] of kitSides.entries()) {
        const label = side === 'alternate' ? 'third' : side;
        const { files, sha256, id, ...fabric } = stock.designs[label];
        assert.equal(id, t.id + '/' + label);
        assert.deepEqual(fabric, uniformFabric(t, side));
        assert.equal(index[t.id][i], fabricKey(fabric));
        for (const view of ['front', 'back'])
          for (const small of [false, true]) {
            const key = view + (small ? 'Thumb' : '');
            assert.equal(files[key], 'assets/kits/' + t.id + '/' + assetName(side, view, small));
            assert.match(sha256[key], /^[a-f0-9]{64}$/);
          }
      }
    }
  }
  assert.deepEqual(new Set(Object.keys(clubs)), seen);
  assert.deepEqual(new Set(Object.keys(index)), seen);
  execFileSync('python3', ['scripts/uniforms/verify.py'], { stdio: 'inherit' });
} finally {
  await server.close();
}
