import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { createServer } from 'vite';

const server = await createServer({ configFile: false, appType: 'custom', optimizeDeps: { noDiscovery: true, include: [] },
  server: { middlewareMode: true, watch: null, ws: false } });
after(() => server.close());
const { competitions, fixturesForLeague } = await server.ssrLoadModule('/src/data/competitions.ts');
const { iberianMembership, settleIberianPyramid } = await server.ssrLoadModule('/src/game/iberianPyramid.ts');
const { iberianPromotion } = await server.ssrLoadModule('/src/game/iberianPromotion.ts');
const { calculateStandings } = await server.ssrLoadModule('/src/game/calculateStandings.ts');

const stock = new Map([...competitions.IBL.teams, ...competitions.IB2.teams].map((c) => [c.id, c]));
const stable = (ids) => [...ids].sort();
const scoreGame = (g, winnerTeamId) => ({
  fixtureId: g.id, homeTeamId: g.homeTeamId, awayTeamId: g.awayTeamId, winnerTeamId,
  homeScore: winnerTeamId === g.homeTeamId ? 92 : 80, awayScore: winnerTeamId === g.awayTeamId ? 92 : 80,
  ...(g.neutralVenue ? { neutralVenue: true } : {}), matchupLabel: g.id, topPerformers: [], summary: '',
});
function actualTable(tier, membership, favourites = membership[tier]) {
  const ids = membership[tier], fixtures = fixturesForLeague(tier, membership.season, undefined, ids);
  const results = fixtures.map((g) => scoreGame(g, favourites.indexOf(g.homeTeamId) < favourites.indexOf(g.awayTeamId) ? g.homeTeamId : g.awayTeamId));
  return calculateStandings(ids.map((id) => stock.get(id)), results, { drawSeed: 'actual' });
}
function scriptedPromotion(table, shouldWin) {
  const results = [];
  let next = iberianPromotion(table, results);
  while (next.next.length) {
    assert.ok(results.length < 23);
    results.push(...next.next.map((g) => scoreGame(g, shouldWin.includes(g.homeTeamId) ? g.homeTeamId : g.awayTeamId)));
    next = iberianPromotion(table, results);
  }
  return { results, promoted: next.promoted };
}
function assertRegistered(state) {
  assert.equal(state.IBL.length, 18);
  assert.equal(state.IB2.length, 18);
  assert.deepEqual(stable([...state.IBL, ...state.IB2]), stable(stock.keys()));
}

test('managed upper consumes its actual bottom two; companion lower plays 306 distinct games and a real bracket', () => {
  const initial = iberianMembership(undefined, 1);
  const table = actualTable('IBL', initial, [...initial.IBL].reverse());
  const run = (seed) => settleIberianPyramid({ season: 1, seed, managedLeague: 'IBL', managedTable: table, managedPlayoffResults: [] });
  const next = run('first');
  assert.ok(next);
  assertRegistered(next.membership);
  assert.equal(next.membership.season, 2);
  assert.equal(next.companionLeague, 'IB2');
  assert.deepEqual(next.moves.filter((m) => m.to === 'IB2').map((m) => m.clubId), table.slice(-2).map((m) => m.teamId));
  assert.equal(next.companionResults.length, 306);
  const schedule = fixturesForLeague('IB2', 1, undefined, initial.IB2);
  assert.deepEqual(next.companionResults.map((g) => g.fixtureId), schedule.map((f) => f.id));
  assert.equal(new Set(next.companionResults.map((g) => g.fixtureId)).size, 306);
  for (const g of next.companionResults.concat(next.companionPlayoffResults)) {
    assert.notEqual(g.homeScore, g.awayScore);
    assert.ok([g.homeScore, g.awayScore].every((score) => score >= 55 && score <= 116));
  }
  assert.ok(next.companionStandings.every((entry) => entry.played === 34));
  const playedBracket = iberianPromotion(next.companionStandings, next.companionPlayoffResults);
  assert.equal(playedBracket.next.length, 0);
  assert.deepEqual(next.moves.filter((m) => m.to === 'IBL').map((m) => m.clubId), playedBracket.promoted);
  assert.deepEqual(next, run('first'));
  assert.notDeepEqual(next.companionResults, run('other').companionResults);
});

test('managed lower waits for actual valid promotion results and does not promote a guessed runner-up', () => {
  const initial = iberianMembership(undefined, 1);
  const table = actualTable('IB2', initial);
  const run = (managedPlayoffResults) => settleIberianPyramid({
    season: 1, seed: 63, managedLeague: 'IB2', managedTable: table, managedPlayoffResults,
  });
  assert.equal(run([]), null);
  const ninth = table[8].teamId;
  const script = scriptedPromotion(table, [ninth]);
  assert.deepEqual(script.promoted, [table[0].teamId, ninth]);
  assert.equal(run(script.results.slice(0, -1)), null);
  assert.equal(run(script.results.map((g, i) => i === script.results.length - 1
    ? { ...g, fixtureId: 'bad-final' } : g)), null);
  const transition = run(script.results);
  assert.ok(transition);
  assertRegistered(transition.membership);
  assert.equal(transition.companionLeague, 'IBL');
  assert.deepEqual(transition.moves.filter((m) => m.to === 'IBL').map((m) => m.clubId), [table[0].teamId, ninth]);
  assert.equal(transition.companionResults.length, 306);
  assert.deepEqual(transition.companionPlayoffResults, []);
});

test('repeated seasons use moved IDs, roster ratings alter companion scoring, invalid membership cannot shed clubs', () => {
  const initial = iberianMembership(undefined, 1);
  const sourceTable = actualTable('IBL', initial);
  const first = settleIberianPyramid({ season: 1, seed: 'career', managedLeague: 'IBL', managedTable: sourceTable, managedPlayoffResults: [] });
  assert.ok(first);
  const old = JSON.parse(JSON.stringify(first.membership));
  const membership = iberianMembership(first.membership, 2);
  assert.deepEqual(membership, old);
  const opts = { season: 2, seed: 'career', managedLeague: 'IB2', membership };
  const managedTable = actualTable('IB2', membership);
  const { results: managedPlayoffResults } = scriptedPromotion(managedTable, []);
  const second = settleIberianPyramid({ ...opts, managedTable, managedPlayoffResults });
  assert.ok(second);
  assertRegistered(second.membership);
  assert.ok(second.companionResults.every((g) => membership.IBL.includes(g.homeTeamId) && membership.IBL.includes(g.awayTeamId)));
  const stronger = stock.get(membership.IBL[0]);
  const withRoster = settleIberianPyramid({ ...opts, managedTable, managedPlayoffResults, clubsIndex: new Map([
    [stronger.id, { ...stronger, roster: stronger.roster.map((p) => ({ ...p, overall: 99 })) }],
  ]) });
  assert.notDeepEqual(second.companionResults, withRoster.companionResults);
  assert.deepEqual(first.membership, old);
  assert.equal(settleIberianPyramid({ ...opts, managedTable: managedTable.slice(1), managedPlayoffResults }), null);
  assert.equal(settleIberianPyramid({ ...opts, managedTable, managedPlayoffResults,
    membership: { ...membership, IBL: [...membership.IBL.slice(1), membership.IB2[0]] } }), null);
});
