import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { createServer } from 'vite';

const vite = await createServer({ configFile: false, appType: 'custom', optimizeDeps: { noDiscovery: true, include: [] },
  server: { middlewareMode: true, watch: null, ws: false } });
after(() => vite.close());
const mod = (path) => vite.ssrLoadModule('/src/' + path + '.ts');
const { allStockClubs, competitions, fixturesForLeague, leagueForRules, leagueForClub, leagueGroups } = await mod('data/competitions');
const { ib2Teams } = await mod('data/iberianSecond');
const { IB2_RULES, isIB2Rules, isEuropeRules, isVersionedFixture, quarterLength, regulationPeriods, usesCompetitionClock } = await mod('game/competitionRules');
const { fixtureIsoDate, scheduledRoundDay } = await mod('game/fixtureCalendar');
const { simulateGame, startMatch, finishMatch } = await mod('game/simulateGame');
const { liveTime } = await mod('game/liveCoaching');
const { createSeededRng } = await mod('game/rng');
const { calculateStandings } = await mod('game/calculateStandings');
const { restorePendingMatch } = await mod('game/managedMatch');
const { defaultRoutine } = await mod('game/managerRoutine');

test('IB2 is selectable and has 18 original clubs with globally unique IDs and full match rosters', () => {
  assert.equal(leagueForRules(IB2_RULES.id), 'IB2');
  assert.deepEqual(competitions.IB2.teams, ib2Teams);
  assert.ok(leagueGroups.find(({zone}) => zone === 'Europe').keys.includes('IB2'));
  assert.equal(ib2Teams.length, 18);
  const otherClubs = allStockClubs.filter(({ id }) => !id.startsWith('ib2-'));
  for (const club of ib2Teams) {
    assert.equal(leagueForClub(club.id), 'IB2');
    assert.equal(club.nation, 'Spain');
    assert.ok(club.logoUrl.startsWith('data:image/svg+xml'));
    assert.equal(club.roster.length, 12);
    assert.ok(!otherClubs.some(({ id, name }) => id === club.id || name === club.name));
  }
  const players = ib2Teams.flatMap((club) => club.roster);
  assert.equal(new Set(players.map(({ id }) => id)).size, 216);
  assert.equal(new Set(players.map(({ name }) => name)).size, 216);
});

test('IB2 stages a valid asymmetric double round-robin over successive seasons', () => {
  for (let season = 1; season <= 18; season++) {
    const fixtures = fixturesForLeague('IB2', season);
    assert.equal(fixtures.length, 306);
    assert.equal(new Set(fixtures.map((g) => g.id)).size, 306);
    assert.ok(fixtures.every((g) => isVersionedFixture(g.id) && g.id.startsWith(`ib2-s${season}-`)));
    const pair = (g) => [g.homeTeamId, g.awayTeamId].sort().join('|');
    assert.notDeepEqual(fixtures.slice(0,9).map(pair), fixtures.slice(153,162).map(pair));
    const scheduledByRound = new Set();
    const matchups = new Map();
    for (const g of fixtures) {
      for (const id of [g.homeTeamId, g.awayTeamId]) {
        const key = `${g.round}:${id}`;
        assert.ok(!scheduledByRound.has(key));
        scheduledByRound.add(key);
      }
      assert.notEqual(g.homeTeamId,g.awayTeamId);
      const key = pair(g);
      const group = matchups.get(key) ?? [];
      group.push(g); matchups.set(key, group);
    }
    for (const [a,b] of matchups.values()) {
      assert.ok(a.round <= 17 && b.round > 17);
      assert.notEqual(b.round - a.round, 1);
      assert.equal(a.homeTeamId,b.awayTeamId);
      assert.equal(a.awayTeamId,b.homeTeamId);
    }
    assert.equal(matchups.size, 153);
    for (const { id } of ib2Teams) {
      assert.equal(fixtures.filter((g) => g.homeTeamId === id).length, 17);
      assert.equal(fixtures.filter((g) => g.awayTeamId === id).length, 17);
    }
  }
});

test('both divisions schedule explicit memberships while preserving stock IDs and optional prior-table argument', () => {
  const top = competitions.IBL.teams.map((team) => team.id);
  const lower = ib2Teams.map((team) => team.id);
  const movement = [lower[0], lower[1], ...top.slice(2)];
  const lowerMovement = [top[0], top[1], ...lower.slice(2)];
  const collect = (fixtures) => new Set(fixtures.flatMap((g) => [g.homeTeamId, g.awayTeamId]));
  const topFixtures = fixturesForLeague('IBL', 2, top, movement);
  const lowerFixtures = fixturesForLeague('IB2', 2, lower, lowerMovement);
  assert.deepEqual(collect(topFixtures), new Set(movement));
  assert.deepEqual(collect(lowerFixtures), new Set(lowerMovement));
  assert.equal(new Set([...collect(topFixtures), ...collect(lowerFixtures)]).size, 36);
  assert.deepEqual(fixturesForLeague('IB2', 2, lower, lower), fixturesForLeague('IB2', 2));
  assert.deepEqual(fixturesForLeague('IB2', 2, undefined, lower.slice(1)), []);
  assert.deepEqual(fixturesForLeague('IB2', 2, undefined, [...lower.slice(1), lower[1]]), []);
  assert.deepEqual(fixturesForLeague('IB2', 2, undefined, [...lower.slice(1), 'unrelated-club']), []);
});

test('Primera FEB date cadence and FIBA clock apply to IB2, including a saved first half', () => {
  const date = (round) => fixtureIsoDate(scheduledRoundDay('IB2',1,round));
  assert.equal(date(1), '2026-09-25');
  assert.equal(date(10), '2026-12-04');
  assert.equal(date(17), '2027-01-17');
  assert.equal(date(34), '2027-05-07');
  assert.equal(date(35), '2027-05-14');
  assert.equal(date(41), '2027-06-06');
  assert.equal(scheduledRoundDay('IB2',1,23)-scheduledRoundDay('IB2',1,22), 14);
  assert.equal(isIB2Rules(IB2_RULES.id), true);
  assert.equal(isEuropeRules(IB2_RULES.id), false);
  assert.equal(usesCompetitionClock(IB2_RULES.id), true);
  assert.equal(quarterLength(IB2_RULES.id) * regulationPeriods(IB2_RULES.id), 40);
  const [home, away] = ib2Teams;
  const opts = { competitionRulesId: IB2_RULES.id, rng: createSeededRng(78) };
  const match = startMatch(home, away, opts);
  assert.equal(liveTime(match.quickClock).total, 20);
  const fixtureId = fixturesForLeague('IB2', 1).find((row) => [row.homeTeamId, row.awayTeamId].includes(home.id)).id;
  const restored = restorePendingMatch(JSON.parse(JSON.stringify({ match, fixtureId, playoff: false, preparedRoutine: defaultRoutine })), home.id, []);
  assert.ok(restored);
  const liveResult = finishMatch(restored.match, opts.rng);
  const quick = simulateGame(home, away, { ...opts, rng: createSeededRng(78) });
  assert.deepEqual(liveResult, quick);
  assert.equal(liveResult.quarterScores.length >= 4, true);
  assert.equal(calculateStandings([home, away],[{...liveResult,fixtureId}]).reduce((sum,row) => sum + row.played, 0),2);
});
