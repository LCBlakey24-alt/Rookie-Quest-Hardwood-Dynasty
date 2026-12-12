import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { createServer } from 'vite';
const vite = await createServer({ configFile: false, appType: 'custom', optimizeDeps: { noDiscovery: true, include: [] },
  server: { middlewareMode: true, watch: null, ws: false } });
after(() => vite.close());
const mod = (name) => vite.ssrLoadModule('/src/game/' + name + '.ts');
const { allStockClubs, competitions, fixturesForLeague, leagueForClub, leagueForRules } = await vite.ssrLoadModule('/src/data/competitions.ts');
const { isPlayInGame } = await mod('competitionRules');
const { calculateStandings } = await mod('calculateStandings');
const { europePostseason } = await mod('europePostseason');
const { createSeededRng } = await mod('rng');
const { defaultTactics } = await mod('tactics');
const { restorePendingMatch } = await mod('managedMatch');
const { remainingFixtures } = await mod('seasonProgress');
const { finishMatch, startMatch } = await mod('simulateGame');
const { finishLiveCoaching, foulOutAt, liveTime, startLiveCoaching, tickLiveCoaching } = await mod('liveCoaching');
const { startNextSeason } = await mod('seasonTransition');
const { calculateWinProbability } = await mod('winProbability');
const { defaultRoutine } = await mod('managerRoutine');
const { createEmptyCareerHistory } = await vite.ssrLoadModule('/src/types/careerSave.ts');
const score = (g, winnerTeamId = g.homeTeamId) => ({ fixtureId: g.id, homeTeamId: g.homeTeamId,
  awayTeamId: g.awayTeamId, neutralVenue: g.neutralVenue, winnerTeamId, homeScore: g.homeTeamId === winnerTeamId ? 82 : 76,
  awayScore: g.awayTeamId === winnerTeamId ? 82 : 76, topPerformers: [] });
const formats = [['IBL', 18, 34, 306], ['ECL', 20, 38, 380]];

test('both European leagues have full balanced double round robins, unique club IDs and stable season-specific fixtures', () => {
  const original = ['BSBL','NABL','IBL','ECL'].flatMap((key) => competitions[key].teams);
  assert.equal(original.length, 80);
  assert.equal(new Set(original.map((t) => t.id)).size, 80);
  const players = allStockClubs.flatMap((t) => t.roster.map((p) => p.id));
  assert.equal(new Set(players).size, players.length);
  for (const [key, count, games, total] of formats) {
    const descriptor = competitions[key];
    assert.equal(leagueForRules(descriptor.id), key);
    assert.equal(descriptor.teams.length, count);
    const base = fixturesForLeague(key, 1);
    assert.equal(base.length, total);
    assert.deepEqual(base, fixturesForLeague(key, 1));
    assert.notEqual(base[0].awayTeamId, fixturesForLeague(key, 2)[0].awayTeamId);
    for (const season of [1, 2, 5]) {
      const fixtures = fixturesForLeague(key, season);
      const all = new Set(fixtures.map((g) => g.id));
      assert.equal(all.size, total);
      const appearances = new Set();
      for (const game of fixtures) for (const id of [game.homeTeamId, game.awayTeamId]) {
        assert.equal(leagueForClub(id), key);
        const value = game.round + ':' + id;
        assert.ok(!appearances.has(value));
        appearances.add(value);
      }
      for (const { id } of descriptor.teams) {
        const hosts = fixtures.filter((g) => g.homeTeamId === id);
        const away = fixtures.filter((g) => g.awayTeamId === id);
        assert.equal(hosts.length, games / 2);
        assert.equal(away.length, games / 2);
        assert.equal(new Set(hosts.map((g) => g.awayTeamId)).size, count - 1);
        assert.equal(new Set(away.map((g) => g.homeTeamId)).size, count - 1);
      }
    }
  }
});

for (const [key, , , total] of formats) test(key + ' crowns a champion with correct bracket, venue order and season rollover', () => {
  const { id, teams } = competitions[key];
  const fixtures = fixturesForLeague(key, 1);
  const regular = fixtures.map((g) => score(g, [g.homeTeamId, g.awayTeamId].sort()[0]));
  assert.equal(regular.length, total);
  const standings = calculateStandings(teams, regular, { drawSeed: 'europe-fixtures' });
  const results = [];
  let post = europePostseason(id, standings, results);
  assert.equal(post.next.length, key === 'ECL' ? 2 : 4);
  if (key === 'ECL') assert.deepEqual(post.next.map((g) => [g.homeTeamId, g.awayTeamId]), [
    [standings[6].teamId, standings[7].teamId], [standings[8].teamId, standings[9].teamId],
  ]);
  while (post.next.length) {
    for (const fixture of post.next) {
      const row = post.series.find((s) => fixture.id.startsWith(`${key.toLowerCase()}-post-${s.id}-`));
      const game = Number(fixture.id.split('-').at(-1));
      const expectedHost = row.bestOf === 5 ? [true, true, false, false, true][game - 1] : game !== 2;
      assert.equal(fixture.homeTeamId, (expectedHost ? row.home : row.away).standing.teamId);
      assert.equal(Boolean(fixture.neutralVenue), key === 'ECL' && row.label.startsWith('Final Four'));
      const win = row.id === '78' || (row.bestOf > 1 && game % 2 === 0) ? row.away : row.home;
      results.push(score(fixture, win.standing.teamId));
    }
    assert.ok(results.length <= 29);
    post = europePostseason(id, standings, JSON.parse(JSON.stringify(results)));
  }
  assert.ok(post.champion && post.runnerUp);
  assert.equal(results.length, key === 'ECL' ? 26 : 27);
  assert.deepEqual(post.series.filter((s) => s.label === 'Quarterfinals').map((s) => s.wins), Array.from({length:4}, () => key === 'ECL' ? [3,2] : [2,1]));
  assert.equal(results.filter(isPlayInGame).length, key === 'ECL' ? 3 : 0);
  if (key === 'ECL') {
    const eighth = post.series.find((s) => s.id === 'qf-0').away;
    const seventh = post.series.find((s) => s.id === 'qf-2').away;
    assert.deepEqual([seventh.seed, seventh.standing.teamId], [7, standings[7].teamId]);
    assert.deepEqual([eighth.seed, eighth.standing.teamId], [8, standings[6].teamId]);
    assert.equal(post.series.filter((s) => s.neutral).length, 3);
  }
  const team = { ...teams[0], roster: teams[0].roster.map((p) => ({ ...p, age: Math.min(p.age, 28),
    contract: { annualWage: 90000, yearsRemaining: 3, promisedMinutes: 15 } })) };
  const transition = startNextSeason({ season: 1, history: { ...createEmptyCareerHistory(), competitionRulesId: id },
    team, routine: defaultRoutine, standings, regularResults: regular, playoffResults: results,
    remainingRegularGames: 0, matchInProgress: false, clubs: teams });
  assert.equal(transition?.season, 2);
  assert.equal(transition.history.competitionRulesId, id);
  assert.equal(transition.history.champions[0].championTeamId, post.champion.standing.teamId);
  assert.equal(transition.history.resultArchive[0].playInResults?.length ?? 0, key === 'ECL' ? 3 : 0);
  assert.equal(transition.history.resultArchive[0].playoffResults.filter((game) => game.neutralVenue).length, key === 'ECL' ? 3 : 0);
});

test('every new club plays under the 40-minute five-foul clock and neutral matches remove home advantage', () => {
  for (const [league] of formats) {
    const { teams, id } = competitions[league];
    for (const [i, home] of teams.entries()) {
      const away = teams[(i + 3) % teams.length];
      const options = { competitionRulesId: id, ...(league === 'ECL' ? { neutralVenue: true } : {}) };
      const a = createSeededRng(i + 410), b = createSeededRng(i + 410);
      const match = startMatch(home, away, { ...options, rng: a });
      const liveMatch = startMatch(home, away, { ...options, tipOffOnly: true });
      let live = startLiveCoaching(liveMatch, 'home');
      assert.equal(liveTime(live).remaining, 10);
      assert.equal(foulOutAt(live), 5);
      assert.equal(liveTime(match.quickClock).total, 20);
      while (!liveTime(live).finished && liveTime(live).total < 100) live = tickLiveCoaching(liveMatch, live, b);
      const liveResult = finishLiveCoaching(liveMatch, live);
      const result = finishMatch(match, a);
      for (const field of ['homeScore', 'awayScore', 'quarterScores', 'homeBoxScore', 'teamFouls'])
        assert.deepEqual(result[field], liveResult[field], home.id);
      assert.equal(result.homeBoxScore.reduce((sum, p) => sum + p.minutes, 0), 5 * liveTime(live).total);
      assert.equal(Boolean(result.neutralVenue), league === 'ECL');
    }
  }
  const [home, away] = competitions.ECL.teams;
  const a = calculateWinProbability(home, away, { neutralVenue: true }).homeWinProbability;
  const b = calculateWinProbability(away, home, { neutralVenue: true }).homeWinProbability;
  assert.ok(Math.abs(a + b - 1) < 1e-9);
  assert.ok(calculateWinProbability(home, away).homeWinProbability > a);
});

test('an earlier series meeting never hides a later fixture after save reload', () => {
  const { teams: [home, away], id } = competitions.IBL;
  const games = [1, 3].map((n) => ({ id: `ibl-post-qf-0-${n}`, homeTeamId: home.id, awayTeamId: away.id, round: 3 }));
  const completed = [score(games[0])];
  const match = startMatch(home, away, { competitionRulesId: id, rng: createSeededRng(71), homeTactics: defaultTactics });
  assert.deepEqual(remainingFixtures(games, completed), [games[1]]);
  assert.ok(restorePendingMatch(JSON.parse(JSON.stringify({
    fixtureId: games[1].id, playoff: true, match, preparedRoutine: defaultRoutine,
  })), home.id, completed));
});
