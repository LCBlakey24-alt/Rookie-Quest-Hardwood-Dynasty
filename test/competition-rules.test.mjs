import assert from 'node:assert/strict';
import { test, after } from 'node:test';
import { createServer } from 'vite';
const vite = await createServer({ configFile: false, appType: 'custom', optimizeDeps: { noDiscovery: true, include: [] },
  server: { middlewareMode: true, watch: null, ws: false } });
after(() => vite.close());
const mod = (name) => vite.ssrLoadModule('/src/game/' + name + '.ts');
const { BSBL_RULES } = await mod('competitionRules');
const { callDefensiveFoul, teamFoulBucket } = await mod('liveTeamFouls');
const { calculateStandings } = await mod('calculateStandings');
const { startMatch, finishMatch, simulateGame } = await mod('simulateGame');
const { startLiveCoaching, tickLiveCoaching, liveTime, finishLiveCoaching, validLiveCoaching, eligibleLivePlayers, selectLiveFive, setLiveFive } = await mod('liveCoaching');
const { profileGameLog, profileSeasonLine } = await mod('playerProfile');
const { playerImpact } = await mod('playerImpact');
const { restorePendingMatch } = await mod('managedMatch');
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
  const rng = createSeededRng(1986);
  // Emulate the previously released draft's saved BSBL half before the shared Quick Sim clock. It finishes on its own engine.
  const match = { ...startMatch(teams[0], teams[1], { rng, engineVersion: 6 }), competitionRulesId: BSBL_RULES.id };
  const result = finishMatch(JSON.parse(JSON.stringify(match)), rng);
  assert.equal(result.competitionRulesId, BSBL_RULES.id);
  assert.equal(result.firstHalf.homeScore + result.secondHalf.homeScore, result.firstHalf.awayScore + result.secondHalf.awayScore);
  assert.deepEqual(result.overtimePeriods, [{ homeScore: 14, awayScore: 14 }, { homeScore: 15, awayScore: 15 }, { homeScore: 7, awayScore: 16 }]);
  assert.equal(result.awayScore - result.homeScore, 9);
  for (const side of ['home', 'away']) {
    const box = result[side + 'BoxScore'];
    assert.equal(box.reduce((sum, p) => sum + p.minutes, 0), 275);
    assert.equal(box.reduce((sum, p) => sum + p.points, 0), result[side + 'Score']);
  }
  // Level at the end of normal time on the present engine.
  const legacy = simulateGame(teams[0], teams[1], { rng: createSeededRng(2000) });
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


test('the fourth defensive team foul puts the opponent in the bonus, not on the line yet', () => {
  assert.deepEqual(callDefensiveFoul(3, null), { teamFouls: 4, penalty: 'throw-in', attempts: 0 });
  assert.deepEqual(callDefensiveFoul(4, null), { teamFouls: 5, penalty: 'bonus', attempts: 2 });
  assert.deepEqual(callDefensiveFoul(0, 2), { teamFouls: 1, penalty: 'shooting', attempts: 2 });
  assert.deepEqual(callDefensiveFoul(5, 3), { teamFouls: 6, penalty: 'shooting', attempts: 3 });
  assert.deepEqual([0, 1, 2, 3, 4, 5].map(teamFoulBucket), [0, 1, 2, 3, 3, 3]);
});

test('a BSBL coached game records foul and bonus events, reconciles free throws and survives save/reload', () => {
  // A game in which a side reaches the bonus and somebody is fouled on a three.
  const rng = createSeededRng(2);
  const match = startMatch(teams[0], teams[1], { tipOffOnly: true, competitionRulesId: BSBL_RULES.id });
  let state = startLiveCoaching(match, 'home');
  for (let i = 0; i < 120 && !liveTime(state).finished; i++) {
    const before = JSON.stringify(state.teamFouls);
    const next = tickLiveCoaching(match, state, rng);
    assert.equal(JSON.stringify(state.teamFouls), before);
    state = JSON.parse(JSON.stringify(next));
    assert.ok(validLiveCoaching(state, match, teams[0].id));
    const { index } = liveTime(state);
    assert.ok(state.teamFouls.home.slice(index + 1).every((count) => count === 0));
  }
  assert.ok(state.feed.some((line) => /team foul 4\. Throw-in/.test(line)));
  assert.ok(state.feed.some((line) => /team foul [5-9]\d*\. Bonus/.test(line)));
  assert.ok(state.feed.some((line) => /Shooting foul: 3 free throws/.test(line)));
  const result = finishLiveCoaching(match, state);
  assert.ok(result);
  const foulCount = Object.values(state.teamFouls).flat().reduce((a,b) => a+b, 0);
  assert.equal(state.feed.filter((line) => /defensive foul · team foul|offensive foul\. Team foul/.test(line)).length, foulCount);
  const boxes = [...result.homeBoxScore, ...result.awayBoxScore];
  for (const row of boxes) {
    const z = row.shooting.zones;
    const twos = z.rim[0] + z.paint[0] + z.mid[0];
    const threes = z.corner[0] + z.above[0];
    assert.equal(row.points, twos * 2 + threes * 3 + row.shooting.ft[0]);
  }
  const foulTripPoints = state.feed.flatMap((line) => {
    const trip = / makes (\d)\/(\d) free throws\./.exec(line);
    return trip ? [Number(trip[1])] : [];
  }).reduce((a,b) => a+b, 0);
  assert.equal(foulTripPoints, boxes.reduce((total, row) => total + row.shooting.ft[0], 0));
});

test('existing paused games retain legacy behaviour and overtime adds to the Q4 counters', () => {
  const match = startMatch(teams[0], teams[1], { tipOffOnly: true, competitionRulesId: BSBL_RULES.id });
  const state = startLiveCoaching(match, 'home');
  const legacy = { ...state };
  delete legacy.teamFouls;
  delete legacy.personalFouls;
  const old = tickLiveCoaching(match, legacy, createSeededRng(1));
  const teamOnly = { ...state };
  delete teamOnly.personalFouls;
  const compatible = tickLiveCoaching(match, teamOnly, createSeededRng(1));
  assert.equal(compatible.personalFouls, undefined);
  assert.ok(compatible.teamFouls);
  assert.ok(validLiveCoaching(compatible, match, teams[0].id));
  assert.equal(old.teamFouls, undefined);
  assert.ok(validLiveCoaching(old, match, teams[0].id));
  state.periods = [10,10,10,10,5].map((minutes) => ({ homeScore: 0, awayScore: 0, homeBoxScore: [], awayBoxScore: [], minutes }));
  state.teamFouls = { home: [1,2,3,4], away: [2,3,4,5] };
  const next = tickLiveCoaching(match, state, createSeededRng(23));
  assert.equal(liveTime(next).index, 5);
  for (const side of ['home','away']) {
    assert.deepEqual(next.teamFouls[side].slice(0, 3), state.teamFouls[side].slice(0, 3));
    assert.ok(next.teamFouls[side][3] >= state.teamFouls[side][3]);
  }
  assert.equal(validLiveCoaching({ ...next, teamFouls: { home: [0,0,0,-1], away: [0,0,0,0] } }, match, teams[0].id), false);
});


test('the fifth personal foul replaces the player in the same minute without changing the other manual slots', () => {
  // Engine 5 keeps this seed's foul sequence exact; the foul-out path itself is version-independent.
  const match = startMatch(teams[0], teams[1], { tipOffOnly: true, engineVersion: 5, competitionRulesId: BSBL_RULES.id });
  let live = startLiveCoaching(match, 'home');
  const five = selectLiveFive(match, live, 'home');
  live = setLiveFive(match, live, five);
  live.personalFouls.home[five[0]] = 4;
  live.teamFouls.home[0] = 4;
  const next = tickLiveCoaching(match, live, createSeededRng(6));
  const out = five[0];
  const replacement = next.manualFive[0];
  assert.equal(live.personalFouls.home[out], 4);
  assert.equal(next.personalFouls.home[out], 5);
  assert.equal(next.teamFouls.home[0], 5);
  assert.notEqual(replacement, out);
  assert.deepEqual(next.manualFive.slice(1), five.slice(1));
  assert.ok(next.feed.some((line) => line.includes('Kai Mercer fouls out. Archie Voss replaces them.')));
  const quarter = next.periods[0].homeBoxScore;
  assert.equal(quarter.find((row) => row.playerId === out).personalFouls, 1);
  assert.ok(quarter.some((row) => row.playerId === replacement), 'substitution was recorded inside this minute');
  assert.equal(quarter.reduce((total, row) => total + row.minutes, 0), 5);
  const restored = JSON.parse(JSON.stringify(next));
  assert.ok(validLiveCoaching(restored, match, teams[0].id));
  assert.ok(!eligibleLivePlayers(match, restored).some((p) => p.id === out));
  assert.equal(setLiveFive(match, restored, five), restored);
  const auto = setLiveFive(match, restored, null);
  assert.ok(!selectLiveFive(match, auto, 'home').includes(out));
  const resumed = tickLiveCoaching(match, restored, createSeededRng(4));
  assert.deepEqual(resumed.periods[0].homeBoxScore.find((row) => row.playerId === out), quarter.find((row) => row.playerId === out));
  assert.equal(resumed.personalFouls.home[out], 5);
  assert.equal(validLiveCoaching({ ...restored, personalFouls: { home: { [out]: 6 }, away: {} } }, match, teams[0].id), false);
  assert.equal(validLiveCoaching({ ...restored, manualFive: five }, match, teams[0].id), false);
});

test('live foul totals reach the final box score without carrying into another fixture or legacy Quick Sim', () => {
  const match = startMatch(teams[0], teams[1], { tipOffOnly: true, competitionRulesId: BSBL_RULES.id });
  const rng = createSeededRng(1);
  let live = startLiveCoaching(match, 'home');
  while (!liveTime(live).finished && liveTime(live).total < 100) live = tickLiveCoaching(match, live, rng);
  const result = finishLiveCoaching(match, live);
  assert.ok(result);
  for (const side of ['home', 'away']) {
    const rows = result[side + 'BoxScore'];
    for (const row of rows) assert.equal(row.personalFouls, live.personalFouls[side][row.playerId] ?? 0);
    assert.equal(rows.reduce((sum, row) => sum + row.personalFouls, 0), live.teamFouls[side].reduce((sum, n) => sum + n, 0));
  }
  const next = startLiveCoaching(match, 'home');
  assert.deepEqual(next.personalFouls, { home: {}, away: {} });
  const quick = simulateGame(teams[0], teams[1], { rng: createSeededRng(1) });
  assert.ok(quick.homeBoxScore.every((row) => row.personalFouls === undefined));
});

test('a last-minute reserve keeps their appearance and rebound even with zero whole minutes', () => {
  // Engine 5 keeps this seed's rebound and foul-out sequence exact; the accounting is version-independent.
  const match = startMatch(teams[0], teams[1], { tipOffOnly: true, engineVersion: 5, competitionRulesId: BSBL_RULES.id });
  let live = startLiveCoaching(match, 'home');
  const five = selectLiveFive(match, live, 'home');
  live = setLiveFive(match, live, five);
  live.periods = [10, 10, 10, 9].map((minutes) => ({ minutes, homeScore: 0, awayScore: 0, homeBoxScore: [], awayBoxScore: [] }));
  live.periods[0].homeScore = 10;
  live.periods[0].homeBoxScore = [{ playerId: five[0], playerName: 'Kai Mercer', teamId: teams[0].id, teamName: teams[0].name,
    points: 10, rebounds: 0, assists: 0, minutes: 10, personalFouls: 4 }];
  live.starters = { home: five, away: selectLiveFive(match, live, 'away') };
  live.personalFouls.home[five[0]] = 4;
  live.teamFouls.home[0] = 4;

  const end = tickLiveCoaching(match, live, createSeededRng(91));
  assert.ok(end.lastMinute.events.some(({ line }) => /Kai Mercer fouls out\. Archie Voss replaces/.test(line)));
  const result = JSON.parse(JSON.stringify(finishLiveCoaching(match, end)));
  const row = result.homeBoxScore.find((p) => p.playerName === 'Archie Voss');
  assert.equal(row.appeared, true);
  assert.equal(row.minutes, 0);
  assert.equal(row.rebounds, 1);
  assert.equal(row.shooting.zones.above[1], 1);
  assert.equal(result.homeBoxScore.reduce((sum, p) => sum + p.minutes, 0), 15);
  assert.equal(profileGameLog([result], teams[0], row.playerId, new Map())[0].line.rebounds, 1);
  const season = profileSeasonLine(row.playerId, teams[0].id, 1, 1, 'league', [result], []);
  assert.deepEqual([season.games, season.minutes, season.rebounds, season.trackedGames], [1, 0, 1, 1]);
  assert.equal(playerImpact([result], teams[0].id, row.playerId).appearances, 1);
});

test('unchanged Quick Sim and Coach Live use the same rotations, fouls and game outcome', () => {
  const options = { competitionRulesId: BSBL_RULES.id, collectImpact: true, collectSpots: true, enablePlaybook: true, collectPlaybook: true };
  for (const seed of [1, 77, 231]) {
    const quick = simulateGame(teams[0], teams[1], { ...options, rng: createSeededRng(seed) });
    const liveRng = createSeededRng(seed);
    const match = startMatch(teams[0], teams[1], { ...options, tipOffOnly: true });
    let state = startLiveCoaching(match, 'away');
    while (!liveTime(state).finished && liveTime(state).total < 100) state = tickLiveCoaching(match, state, liveRng);
    const live = finishLiveCoaching(match, state);
    assert.ok(live);
    for (const key of ['homeScore','awayScore','homeBoxScore','awayBoxScore','quarterScores','teamFouls','overtimePeriods','playerImpact','playbookReport']) {
      assert.deepEqual(quick[key], live[key], key);
    }
    assert.equal(quick.liveReplay, undefined);
    for (const side of ['home', 'away']) {
      const rows = quick[side + 'BoxScore'];
      assert.equal(rows.reduce((sum, row) => sum + row.personalFouls, 0), quick.teamFouls[side].reduce((a,b) => a+b,0));
      assert.equal(rows.reduce((sum, row) => sum + row.points, 0), quick[side + 'Score']);
      assert.equal(rows.reduce((sum, row) => sum + row.minutes, 0), 200 + 25 * (quick.overtimePeriods?.length ?? 0));
    }
  }
});

test('Quick Sim restores a saved half with fouls, and a pace change leaves the first-half evidence intact', () => {
  const rng = createSeededRng(1);
  const match = startMatch(teams[0], teams[1], { rng, competitionRulesId: BSBL_RULES.id });
  assert.equal(liveTime(match.quickClock).total, 20);
  assert.deepEqual(match.quickClock.feed, []);
  assert.equal(match.quickClock.lastMinute, undefined);
  assert.ok(Object.keys(match.quickClock.personalFouls.home).length > 0);
  const snapshot = { fixtureId: 'opener', playoff: false, match, preparedRoutine: { completed: [] } };
  const copy = JSON.parse(JSON.stringify(snapshot));
  assert.ok(restorePendingMatch(copy, teams[0].id, []));
  assert.equal(restorePendingMatch({ ...copy, match: { ...copy.match, quickClock: { ...copy.match.quickClock, periods: [] } } }, teams[0].id, []), null);
  const resumed = finishMatch(copy.match, rng, { side: 'away', pace: 'Slow' });
  assert.equal(resumed.secondHalfPace.away, 'Slow');
  assert.deepEqual(resumed.firstHalf, match.firstHalf);
  assert.deepEqual(resumed.teamFouls.home.slice(0, 2), match.quickClock.teamFouls.home.slice(0, 2));
  assert.deepEqual(resumed.teamFouls.away.slice(0, 2), match.quickClock.teamFouls.away.slice(0, 2));
});

test('new BSBL Quick Sim uses real overtime even when the injected RNG is pathological', () => {
  const result = simulateGame(teams[0], teams[1], { rng: () => .99, competitionRulesId: BSBL_RULES.id, collectShotQuality: false });
  assert.ok(result.overtimePeriods.length > 8);
  assert.equal(result.quarterScores.length, 4);
  assert.notEqual(result.homeScore, result.awayScore);
  assert.equal(result.awayBoxScore.reduce((a,r) => a+r.points, 0), result.awayScore);
});
