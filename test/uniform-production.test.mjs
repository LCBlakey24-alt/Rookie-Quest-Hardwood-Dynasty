import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { createServer } from 'vite';
const server = await createServer({
  configFile: false,
  appType: 'custom',
  server: { middlewareMode: true, ws: false },
  optimizeDeps: { noDiscovery: true },
});
after(() => server.close());
const { uniformFabric, paintUniform, uniformHeight, uniformWidth } = await server.ssrLoadModule(
  '/src/game/uniformFabric.ts',
);
const { teams } = await server.ssrLoadModule('/src/data/teams.ts');
const { fixtureKits } = await server.ssrLoadModule('/src/game/fixtureUniforms.ts');
const { normalizeClubKit, clubStrip } = await server.ssrLoadModule('/src/game/clubVisuals.ts');
const { encodeLocalSeasonSave, decodeLocalSeasonSave } = await server.ssrLoadModule('/src/game/localSave.ts');
test('cloth reproduction ignores every overlay, accepts new club IDs and responds to edits', () => {
  const team = { ...teams[0], id: 'user-franchise-42' };
  const stock = uniformFabric(team, 'home');
  const kit = normalizeClubKit(undefined, team.id, team.primaryColor);
  const branded = {
    ...team,
    miniLogoUrl: 'data:custom',
    kit: {
      ...kit,
      sponsor: 'bankshot',
      maker: 'none',
      strips: { ...kit.strips, home: { wordmark: 'NEW', number: '#abcd34' } },
    },
  };
  assert.deepEqual(uniformFabric(branded, 'home'), stock);
  const mat = new Uint8ClampedArray(uniformWidth * uniformHeight * 4);
  for (let y = 20; y < 610; y++)
    for (let x = 36; x < 246; x++) {
      const i = (y * uniformWidth + x) * 4;
      mat[i] = 120;
      mat[i + 3] = 255;
    }
  const pixels = paintUniform(mat, stock, 'front');
  assert.deepEqual(paintUniform(mat, uniformFabric(branded, 'home'), 'front'), pixels);
  branded.kit.strips.home.base = '#2c416a';
  const modified = paintUniform(mat, uniformFabric(branded, 'home'), 'front');
  for (const row of [170, 475]) {
    const i = (row * uniformWidth + 145) * 4;
    assert.notDeepEqual(pixels.slice(i, i + 3), modified.slice(i, i + 3));
  }
});
test('old career patterns, edited overlays and the current fixture choice survive saves', () => {
  const [home, away] = teams;
  const pair = {
    season: 2,
    fixtureId: 'new',
    homeId: home.id,
    awayId: away.id,
    home: 'alternate',
    away: 'home',
  };
  const kit = {
    pattern: 'crown',
    away: '#112233',
    maker: 'none',
    sponsor: 'travel-dept',
    awayText: 'CUSTOM',
  };
  const save = decodeLocalSeasonSave(
    JSON.stringify({
      version: 1, // Historical partial saves can be migrated; modern saves require careerHistory.
      results: [],
      tactics: {},
      selectedTeamId: home.id,
      selectedTeamState: { ...home, kit },
    }),
  );
  save.careerHistory.fixtureUniforms = pair;
  const restored = decodeLocalSeasonSave(encodeLocalSeasonSave(save));
  assert.deepEqual(restored.selectedTeamState.kit, kit);
  assert.equal(clubStrip(restored.selectedTeamState, 'alternate').pattern, 'crown');
  assert.deepEqual(fixtureKits(home, away, 2, 'new', restored.careerHistory.fixtureUniforms), {
    home: 'alternate',
    away: 'home',
  });
  assert.deepEqual(fixtureKits(home, away, 3, 'new', pair), fixtureKits(home, away, 3, 'new'));
});
