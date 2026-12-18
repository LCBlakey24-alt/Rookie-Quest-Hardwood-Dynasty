import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { createServer } from 'vite';

const server = await createServer({ configFile: false, appType: 'custom', optimizeDeps: { noDiscovery: true, include: [] },
  server: { middlewareMode: true, watch: null, ws: false } });
after(() => server.close());
const { soloForm } = await server.ssrLoadModule('/src/game/soloForm.ts');

const fixtures = Array.from({ length: 8 }, (_, i) => ({
  id: 'game' + i, homeTeamId: i % 2 ? 'us' : 'opp' + i, awayTeamId: i % 2 ? 'opp' + i : 'us',
}));
const games = fixtures.map(({ id }, i) => ({
  fixtureId: id, homeScore: 95, awayScore: 102, minutes: 10 + i, points: i * 2, rebounds: 8 - i, assists: 0,
}));

test('the form panel resets when signing and ignores the first half of a match in progress', () => {
  const nextSeason = { clubId: 'us', history: [{ games }], games: [], halftime: { fixtureId: 'game0' } };
  assert.equal(soloForm(nextSeason, fixtures, 'points'), null);
  const oneGame = { ...nextSeason, games: games.slice(0, 1), halftime: { fixtureId: 'game1' } };
  const form = soloForm(oneGame, fixtures, 'minutes');
  assert.equal(form.results.length, 1);
  assert.equal(form.recentAverage, 10);
  assert.equal(form.seasonAverage, 10);
  assert.equal(form.difference, null);
});

test('compare the most recent five in order against all games without changing the save', () => {
  const season = { clubId: 'us', games };
  const saved = JSON.stringify(season);
  const { results, recentAverage, seasonAverage, difference } = soloForm(season, fixtures, 'points');
  assert.deepEqual(results.map(r => r.opponentId), ['opp3', 'opp4', 'opp5', 'opp6', 'opp7']);
  assert.deepEqual(results.map(r => r.won), [false, true, false, true, false]);
  assert.deepEqual(results.map(r => r.ours), [95, 102, 95, 102, 95]);
  assert.equal(seasonAverage, 7);
  assert.equal(recentAverage, 10);
  assert.equal(difference, 3);
  assert.equal(soloForm(season, fixtures, 'rebounds').difference, -1.5);
  assert.equal(soloForm(season, fixtures, 'minutes').difference, 1.5);
  assert.equal(JSON.stringify(season), saved);
});

test('early-season comparisons and scoreless samples stay honest and chart scaling never divides by zero', () => {
  for (let i = 1; i <= 5; i++) {
    const form = soloForm({ clubId: 'us', games: games.slice(0, i) }, fixtures, 'points');
    assert.equal(form.results.length, i);
    assert.equal(form.difference, null);
    assert.equal(form.recentAverage, form.seasonAverage);
  }
  const zeros = soloForm({ clubId: 'us', games }, fixtures, 'assists');
  assert.equal(zeros.scale, 1);
  assert.equal(zeros.difference, 0);
});
