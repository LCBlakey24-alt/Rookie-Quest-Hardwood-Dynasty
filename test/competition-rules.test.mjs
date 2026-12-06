import assert from 'node:assert/strict';
import { test, after } from 'node:test';
import { createServer } from 'vite';
const vite = await createServer({ configFile: false, appType: 'custom', optimizeDeps: { noDiscovery: true, include: [] },
  server: { middlewareMode: true, watch: null, ws: false } });
after(() => vite.close());
const mod = (name) => vite.ssrLoadModule('/src/game/' + name + '.ts');
const { BSBL_RULES } = await mod('competitionRules');
const { calculateStandings } = await mod('calculateStandings');
const { startMatch, finishMatch, simulateGame } = await mod('simulateGame');
const { startLiveCoaching, tickLiveCoaching, liveTime } = await mod('liveCoaching');
const { getPlayoffSeeds } = await mod('playoffs');
const { createSeededRng } = await mod('rng');
const { teams } = await vite.ssrLoadModule('/src/data/teams.ts');
const game = (homeTeamId, awayTeamId, homeScore, awayScore) => ({
  homeTeamId, awayTeamId, homeScore, awayScore, winnerTeamId: homeScore > awayScore ? homeTeamId : awayTeamId });
const [a,b,c,d] = ['a','b','c','d'];
const group = [a,b,c,d].map((id) => ({ id, name: id.toUpperCase() }));
const classify = (games, source = group) => calculateStandings(source, games, { drawSeed: 'bsbl-1' }).map(({ teamId }) => teamId);

test('the final mini-table restarts from head-to-head when a larger tie is split', () => {
  const games = [game(a,b,120,90),game(a,c,110,90),game(a,d,100,95),
    game(b,c,80,65),game(d,b,100,95),game(c,d,90,80)];
  // B is first in the three-way mini-table on differential. C and D stay level on differential,
  // but C beats D on reapplying their direct game, despite D scoring more in the original mini-table.
  assert.deepEqual(classify(games), [a,b,c,d]);
  assert.deepEqual(classify(games, [...group].reverse()), [a,b,c,d]);
  const headWins = [game(a,b,70,69),game(a,c,71,70),game(d,a,100,70),game(b,c,90,60),game(b,d,91,60),game(c,d,75,74)];
  const normal = calculateStandings(group, headWins);
  assert.equal(normal[0].teamId, b);
  const final = calculateStandings(group, headWins, { drawSeed: 'year-1' });
  assert.equal(getPlayoffSeeds(final)[0].standing.teamId, a);
});

test('a completely tied final table has a reproducible draw irrespective of input order', () => {
  const games = [game(a,b,80,70),game(b,a,80,70),game(a,c,80,70),game(c,a,80,70),
    game(b,c,80,70),game(c,b,80,70)];
  assert.deepEqual(classify(games, group.slice(0,3)), classify([...games].reverse(), group.slice(0,3).reverse()));
  assert.equal(new Set(classify(games, group.slice(0,3))).size, 3);
});

test('two tied overtimes trigger a third full period, with all player points and minutes reconciled', () => {
  const rng = createSeededRng(6);
  const match = startMatch(teams[0], teams[1], { rng, competitionRulesId: BSBL_RULES.id });
  const result = finishMatch(JSON.parse(JSON.stringify(match)), rng);
  assert.equal(result.competitionRulesId, BSBL_RULES.id);
  assert.equal(result.firstHalf.homeScore + result.secondHalf.homeScore, result.firstHalf.awayScore + result.secondHalf.awayScore);
  assert.deepEqual(result.overtimePeriods, [{ homeScore: 15, awayScore: 15 }, { homeScore: 13, awayScore: 13 }, { homeScore: 12, awayScore: 16 }]);
  assert.equal(result.awayScore - result.homeScore, 4);
  for (const side of ['home', 'away']) {
    const box = result[side + 'BoxScore'];
    assert.equal(box.reduce((sum, p) => sum + p.minutes, 0), 275);
    assert.equal(box.reduce((sum, p) => sum + p.points, 0), result[side + 'Score']);
  }
  const legacy = simulateGame(teams[0], teams[1], { rng: createSeededRng(6) });
  assert.equal(legacy.overtimePeriods, undefined);
  assert.equal(legacy.homeBoxScore.reduce((sum, p) => sum + p.minutes, 0), 225);
});

test('Coach Live enters another five-minute overtime when the previous one ended level', () => {
  const match = startMatch(teams[0], teams[1], { tipOffOnly: true, competitionRulesId: BSBL_RULES.id });
  const saved = startLiveCoaching(match, 'home');
  saved.periods = [10,10,10,10,5].map((minutes) => ({ homeScore: 0, awayScore: 0, homeBoxScore: [], awayBoxScore: [], minutes }));
  assert.equal(liveTime(saved).finished, false);
  const next = tickLiveCoaching(match, JSON.parse(JSON.stringify(saved)), createSeededRng(23));
  assert.equal(liveTime(next).index, 5);
  assert.equal(liveTime(next).remaining, 4);
  assert.ok(next.lastMinute.events.every(({ line }) => line.startsWith('OT2 · 5:00')));
});
