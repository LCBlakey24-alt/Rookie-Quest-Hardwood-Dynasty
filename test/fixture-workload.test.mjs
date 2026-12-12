import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { createServer } from 'vite';

const vite = await createServer({ configFile: false, appType: 'custom', optimizeDeps: { noDiscovery: true, include: [] },
  server: { middlewareMode: true, watch: null, ws: false } });
after(() => vite.close());
const mod = (path) => vite.ssrLoadModule('/src/' + path + '.ts');
const { nablTeams } = await mod('data/nabl');
const { teams } = await mod('data/teams');
const { restorePendingMatch } = await mod('game/managedMatch');
const { defaultRoutine } = await mod('game/managerRoutine');
const { BSBL_RULES, NABL_RULES } = await mod('game/competitionRules');
const { startMatch, finishMatch, simulateGame } = await mod('game/simulateGame');
const { createSeededRng } = await mod('game/rng');
const { startLiveCoaching, selectLiveFive, liveTime, finishLiveCoaching, validLiveCoaching,
  setLiveFive, setLiveWorkload, tickLiveCoaching } = await mod('game/liveCoaching');
const { workloadCapacity, recentWorkload } = await mod('game/fixtureWorkload');
const { newKneeCase } = await mod('game/medicalRoom');

const [base, rival] = nablTeams;
const [rested, capped, rehabbing] = base.roster;
const home = { ...base, roster: base.roster.map((p) => p.id === rehabbing.id ? { ...p, injury: newKneeCase(.05) } : p) };
const workload = { [rested.id]: 0, [capped.id]: 12 };
const minutes = (result, p) => result.homeBoxScore?.find((row) => row.playerId === p.id)?.minutes ?? 0;
const opts = { competitionRulesId: NABL_RULES.id, homeWorkload: workload, onCourtFatigue: true };

test('same clock enforces per-fixture rest/caps and rehab in Quick Sim and live matches', () => {
  const qrng = createSeededRng(39), lrng = createSeededRng(39);
  const quick = finishMatch(startMatch(home, rival, {...opts, rng: qrng}), qrng);
  const match = startMatch(home, rival, {...opts, tipOffOnly: true});
  let live = startLiveCoaching(match, 'home');
  while (!liveTime(live).finished && liveTime(live).total < 80) {
    live = tickLiveCoaching(match, live, lrng);
  }
  const watched = finishLiveCoaching(match, live);
  for (const result of [quick, watched]) {
    assert.equal(minutes(result, rested), 0);
    assert.equal(result.homeBoxScore.some((r) => r.playerId === rested.id), false);
    assert.ok(minutes(result, capped) <= 12);
    assert.ok(minutes(result, rehabbing) <= 8);
    assert.equal(result.workloadExceptions, undefined);
  }
  assert.deepEqual(quick.homeBoxScore, watched.homeBoxScore);
});

test('fixture snapshots and live cap edits do not leak to other matches; save resumes and expired manual selection auto-adjusts', () => {
  assert.equal(startMatch(home, rival, { competitionRulesId: NABL_RULES.id, tipOffOnly: true }).home.workload, undefined);
  const match = startMatch(home, rival, { ...opts, tipOffOnly: true });
  let live = startLiveCoaching(match, 'home');
  const start = selectLiveFive(match, live, 'home');
  assert.equal(setLiveFive(match, live, [...start.slice(0, 4), rested.id]), live);
  const changed = {...workload, [rested.id]: 1};
  live = setLiveWorkload(match, live, changed);
  assert.equal(match.home.workload[rested.id], 0);
  const updated = selectLiveFive(match, live, 'home');
  live = setLiveFive(match, live, updated.includes(rested.id) ? updated : [...updated.slice(0, 4), rested.id]);
  assert.ok(live.manualFive.includes(rested.id));
  live = tickLiveCoaching(match, live, createSeededRng(14));
  const snapshot = JSON.parse(JSON.stringify(live));
  assert.ok(validLiveCoaching(snapshot, match, home.id));
  assert.equal(snapshot.manualFive, null);
  assert.ok(!selectLiveFive(match, snapshot, 'home').includes(rested.id));
  assert.equal(setLiveWorkload(match, snapshot, {...workload, [rested.id]: 0}), snapshot);
});

test('shortage and overtime record cap breaches instead of giving silent or duplicate minutes', () => {
  const insufficient = Object.fromEntries(home.roster.slice(4).map((p) => [p.id, 0]));
  const allHealthy = { ...home, roster: base.roster };
  assert.equal(workloadCapacity(allHealthy, insufficient, 48), 192);
  const result = simulateGame(allHealthy, rival, { ...opts, homeWorkload: insufficient, rng: createSeededRng(25) });
  assert.ok(result.workloadExceptions.some((row) => row.cause === 'Emergency' && row.cap === 0 && row.minutes > 0));
  assert.ok(result.homeBoxScore.reduce((total, row) => total + row.minutes, 0) >= 240);
  const allCapped = Object.fromEntries(allHealthy.roster.map((p,i) => [p.id, i < 5 ? 48 : 0]));
  const match = startMatch(allHealthy, rival, { ...opts, homeWorkload: allCapped, tipOffOnly: true });
  const syntheticPeriod = () => ({minutes: 12, homeScore: 0, awayScore: 0, awayBoxScore: [],
    homeBoxScore: allHealthy.roster.slice(0,5).map((p) => ({playerId:p.id, minutes:12, points:0}))});
  const tied = { ...startLiveCoaching(match, 'home'), periods: Array.from({length:4}, syntheticPeriod) };
  const live = tickLiveCoaching(match, tied, createSeededRng(23));
  assert.equal(liveTime(live).total, 49);
  assert.equal(live.workloadExceptions.length, 5);
  assert.ok(live.workloadExceptions.every((row) => row.cause === 'Overtime' && row.cap === 48));
});

test('recent workload uses the managed side and only the last three games', () => {
  const make = (i) => ({ homeTeamId: i % 2 ? rival.id : home.id, awayTeamId: i % 2 ? home.id : rival.id,
    homeBoxScore: [{playerId: rested.id, minutes: i % 2 ? 90 : i}],
    awayBoxScore: [{playerId: rested.id, minutes: i % 2 ? i : 90}] });
  const past = recentWorkload(home, [1,2,3,4,5].map(make));
  assert.equal(past.games, 3);
  assert.equal(past.totals.get(rested.id), 12);
  assert.equal(BSBL_RULES.quarterMinutes * BSBL_RULES.regulationQuarters, 40);
});

test('adding workload without an explicit rules id uses the BSBL clock and restores a saved half', () => {
  const [team, opponent] = teams;
  const match = startMatch(team, opponent, { homeWorkload: { [team.roster[0].id]: 0 }, rng: createSeededRng(32) });
  assert.equal(match.competitionRulesId, BSBL_RULES.id);
  assert.equal(liveTime(match.quickClock).total, 20);
  const pending = { fixtureId: 'fixture-a', playoff: false, match, preparedRoutine: defaultRoutine };
  const decoded = restorePendingMatch(JSON.parse(JSON.stringify(pending)), team.id, []);
  assert.ok(decoded);
  const result = finishMatch(decoded.match, createSeededRng(33));
  assert.ok(!result.homeBoxScore.some((row) => row.playerId === team.roster[0].id));
});
