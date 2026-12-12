import assert from 'node:assert/strict';
import { test, after } from 'node:test';
import { createServer } from 'vite';

const server = await createServer({ configFile: false, appType: 'custom',
  optimizeDeps: { noDiscovery: true, include: [] },
  server: { middlewareMode: true, watch: null, ws: false } });
after(() => server.close());
const { iberianPromotion } = await server.ssrLoadModule('/src/game/iberianPromotion.ts');
const { coversFixture } = await server.ssrLoadModule('/src/game/seasonProgress.ts');

function table(played = 34, count = 18) {
  return Array.from({ length: count }, (_, index) => {
    const name = `Club ${index + 1}`;
    return { teamId: `club-${index + 1}`, teamName: name, wins: played - index,
      losses: index, played, pointDiff: count - index, pointsFor: 100 * played, pointsAgainst: 90 * played, winPct: (played - index) / played };
  });
}
function result(fixture, winnerTeamId = fixture.homeTeamId) {
  return { fixtureId: fixture.id, homeTeamId: fixture.homeTeamId, awayTeamId: fixture.awayTeamId, winnerTeamId };
}

test('no promotion calculator progression before a complete unique 18-club 34-game table', () => {
  for (const invalid of [table(33), table(34, 17), table(34, 17).concat(table().at(-2))]) {
    const state = iberianPromotion(invalid, []);
    assert.deepEqual([state.next, state.series, state.promoted], [[], [], []]);
    assert.equal(state.champion, null);
    assert.equal(state.automaticPromotion, null);
  }
});

test('winner is promoted automatically while seeds 2–9 start four distinct best-of-five series', () => {
  const state = iberianPromotion(table(), []);
  assert.deepEqual(state.promoted, ['club-1']);
  assert.equal(state.automaticPromotion.seed, 1);
  assert.equal(state.champion, null);
  assert.equal(state.runnerUp, null);
  assert.deepEqual(state.series.map(({ home, away, bestOf }) => [home.seed, away.seed, bestOf]),
    [[2, 9, 5], [3, 8, 5], [4, 7, 5], [5, 6, 5]]);
  assert.deepEqual(state.next.map(({ id }) => id), ['a', 'b', 'c', 'd'].map((id) => `ib2-post-qf-${id}-1`));
  assert.ok(state.next.every((fixture) => !fixture.neutralVenue));
});

test('best-of-five uses 2-2-1 hosting, ignores unrelated/wrong records, and stops after the clincher', () => {
  const standings = table();
  const played = [];
  const playedA = [];
  for (let stage = 0; stage < 5; stage++) {
    const state = iberianPromotion(standings, played);
    const fixture = state.next.find(({ id }) => id.startsWith('ib2-post-qf-a-'));
    assert.ok(fixture);
    playedA.push(fixture);
    if (stage === 0) {
      const unrelated = { ...result(fixture), fixtureId: 'other-fixture' };
      const badSides = { ...result(fixture), homeTeamId: 'club-18' };
      assert.equal(coversFixture(unrelated, fixture), false);
      assert.deepEqual(iberianPromotion(standings, [unrelated, badSides]).next, state.next);
    }
    const winner = stage === 0 || stage === 3 ? 'club-2' : 'club-9';
    played.push(result(fixture, winner));
  }
  assert.deepEqual(playedA.map(({ round }) => round), [35, 36, 37, 38, 39]);
  assert.deepEqual(playedA.map(({ homeTeamId }) => homeTeamId), ['club-2', 'club-2', 'club-9', 'club-9', 'club-2']);
  const state = iberianPromotion(standings, played);
  assert.deepEqual(state.series[0].wins, [2, 3]);
  assert.equal(state.series[0].winner.seed, 9);
  assert.ok(state.next.every(({ id }) => !id.startsWith('ib2-post-qf-a-')));
  assert.equal(state.next.length, 3);
});

test('fixed Final Four crossover survives upsets and reload; only neutral final winner takes second promotion', () => {
  const standings = table();
  const played = [];
  for (let game = 1; game <= 3; game++) {
    for (const fixture of iberianPromotion(standings, played).next) {
      const winner = fixture.id.includes('qf-a') ? 'club-9' : fixture.id.includes('qf-d') ? 'club-6'
        : fixture.id.includes('qf-b') ? 'club-3' : 'club-4';
      played.push(result(fixture, winner));
    }
  }
  const semis = iberianPromotion(standings, JSON.parse(JSON.stringify(played)));
  assert.deepEqual(semis.promoted, ['club-1']);
  assert.ok(semis.next.every(({ round }) => round === 40));
  assert.deepEqual(semis.next.map(({ homeTeamId, awayTeamId, neutralVenue }) => [homeTeamId, awayTeamId, neutralVenue]),
    [['club-9', 'club-6', true], ['club-3', 'club-4', true]]);
  played.push(result(semis.next[0], 'club-6'));
  assert.deepEqual(iberianPromotion(standings, played).next, [semis.next[1]]);
  played.push(result(semis.next[1], 'club-3'));
  const final = iberianPromotion(standings, played);
  assert.equal(final.champion, null);
  assert.deepEqual(final.promoted, ['club-1']);
  assert.deepEqual(final.next, [{ id: 'ib2-post-final-1', round: 41, homeTeamId: 'club-6', awayTeamId: 'club-3', neutralVenue: true }]);
  played.push(result(final.next[0], 'club-6'));
  const done = iberianPromotion(standings, played);
  assert.deepEqual(done.next, []);
  assert.equal(done.champion.seed, 1);
  assert.equal(done.runnerUp.seed, 6);
  assert.equal(done.finalFourRunnerUp.seed, 3);
  assert.deepEqual(done.promoted, ['club-1', 'club-6']);
  assert.equal(new Set(played.map(({ fixtureId }) => fixtureId)).size, played.length);
});
