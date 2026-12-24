import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { createServer } from 'vite';

const serve = define => createServer({ configFile: false, appType: 'custom', define, optimizeDeps: { noDiscovery: true, include: [] },
  server: { middlewareMode: true, watch: null, ws: false }, logLevel: 'error' });
const vite = await serve({});
const { demoBatch, demoGames, demoProgress, isDemo, storePage } = await vite.ssrLoadModule('/src/game/edition.ts');
const { competitions, fixturesForLeague, leagueKeys } = await vite.ssrLoadModule('/src/data/competitions.ts');
after(() => vite.close());

test('nothing is a demo unless it was built as one', async () => {
  assert.deepEqual([isDemo, storePage], [false, null]);
  const demo = await serve({ __HARDWOOD_EDITION__: '"demo"', __HARDWOOD_STEAM_APP__: '1234560' });
  try {
    const built = await demo.ssrLoadModule('/src/game/edition.ts');
    assert.deepEqual([built.isDemo, built.storePage], [true, 'https://store.steampowered.com/app/1234560/']);
  } finally { await demo.close(); }
});

test('the demo ends after the club’s eighth game, in every league', () => {
  for (const league of leagueKeys) {
    const club = competitions[league].teams[0].id, fixtures = fixturesForLeague(league, 1);
    const batch = demoBatch(fixtures, club, demoGames);
    const mine = batch.filter(game => game.homeTeamId === club || game.awayTeamId === club);
    assert.equal(mine.length, demoGames, league);
    assert.equal(batch.at(-1), mine.at(-1), `${league}: no game is played after the last one`);
    assert.deepEqual(demoProgress(1, club, batch), { played: demoGames, left: 0, over: true });
    // Played in two parts, it stops in the same place.
    const first = demoBatch(fixtures, club, 3), rest = demoBatch(fixtures.slice(first.length), club, demoProgress(1, club, first).left);
    assert.deepEqual([...first, ...rest], batch, league);
  }
});

test('a finished demo plays nothing more, and a career from the full game is only opened', () => {
  const games = Array.from({ length: 12 }, () => ({ homeTeamId: 'a', awayTeamId: 'b' }));
  assert.deepEqual(demoBatch(games, 'a', 0), []);
  assert.deepEqual(demoProgress(1, 'a', games), { played: 12, left: 0, over: true });
  assert.deepEqual(demoProgress(2, 'a', []), { played: 0, left: 0, over: true });
  assert.deepEqual(demoProgress(1, 'c', games), { played: 0, left: demoGames, over: false });
  assert.equal(demoBatch(games, 'c', demoGames).length, 12);
});
