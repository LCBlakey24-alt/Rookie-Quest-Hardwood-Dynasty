import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { createServer } from 'vite';

const vite = await createServer({ configFile: false, appType: 'custom', optimizeDeps: { noDiscovery: true, include: [] },
  server: { middlewareMode: true, watch: null, ws: false } });
after(() => vite.close());
const load = name => vite.ssrLoadModule('/src/game/' + name + '.ts');
const { teams } = await vite.ssrLoadModule('/src/data/teams.ts');
const { savedCourtGame } = await vite.ssrLoadModule('/src/components/savedCourtGame.ts');
const { createEmptyCareerHistory } = await vite.ssrLoadModule('/src/types/careerSave.ts');
const { BSBL_RULES, NABL_RULES } = await load('competitionRules');
const { createSeededRng } = await load('rng');
const { startMatch } = await load('simulateGame');
const { startLiveCoaching, liveTime, tickLiveCoaching, finishLiveCoaching, discardOlderLiveReplay } = await load('liveCoaching');
const { compactRecording, archiveRecordings, hasRecording, readRecording, REPLAY_ARCHIVE_LIMIT } = await load('replayArchive');
const { archiveCompletedSeason } = await load('careerRollover');
const { encodeLocalSeasonSave, decodeLocalSeasonSave } = await load('localSave');
const { packBrowserSave, compressText, decompressText } = await load('savePacking');

function play(seed, fixtureId, side = 'home') {
  const [home, away] = side === 'home' ? teams : [teams[1], teams[0]];
  const match = startMatch(home, away, { tipOffOnly: true, collectSpots: true,
    competitionRulesId: fixtureId ? NABL_RULES.id : BSBL_RULES.id, engineVersion: 6 });
  const rng = createSeededRng(seed);
  let live = startLiveCoaching(match, side);
  while (!liveTime(live).finished) live = tickLiveCoaching(match, live, rng);
  return JSON.parse(JSON.stringify({ ...finishLiveCoaching(match, live), fixtureId }));
}

const legacy = play(12);
const regular = play(33, 'nabl-0-11-3', 'away');
const playIn = play(65, 'nabl-post-0-78-1');
const final = play(9, 'nabl-post-0-final-1');
const save = { version: 12, currentSeason: 1, careerHistory: createEmptyCareerHistory(),
  selectedTeamId: teams[0].id, results: [legacy], playoffResults: [], tactics: {}, rngCalls: 1345 };
const restore = data => decodeLocalSeasonSave(packBrowserSave(encodeLocalSeasonSave(data)));

test('a version 12 latest replay survives a second live game, export/import and a packed checkpoint', () => {
  const old = restore(save);
  const original = old.results[0];
  assert.ok(hasRecording(original));
  assert.equal(readRecording(original), original);
  assert.equal(hasRecording(discardOlderLiveReplay(original)), false);
  const earlier = compactRecording(original, old.currentSeason);
  assert.ok(hasRecording(earlier));
  assert.equal(earlier.liveReplay, undefined);
  assert.equal(compactRecording(earlier, 1), earlier, 'pack each result only once');
  assert.ok(earlier.recording.data.length < JSON.stringify(original.liveReplay).length / 3);
  assert.deepEqual(original, legacy);
  const loaded = restore({ ...old, results: [earlier, regular], playoffResults: [playIn] });
  assert.equal(loaded.rngCalls, old.rngCalls);
  assert.deepEqual(loaded.results[1], regular);
  assert.deepEqual(readRecording(loaded.results[0]).liveReplay, legacy.liveReplay);
  assert.deepEqual(savedCourtGame(loaded.results[0], teams), savedCourtGame(legacy, teams));
  const hall = { baskets: 6, lighting: 3, seating: 4, cameras: 2 }, shown = savedCourtGame({ ...legacy, presentation: { version: 1, grade: 1, fittings: hall } }, teams);
  assert.deepEqual([shown.grade, shown.fittings], [1, hall], 'a replay is played in the hall as it was that night');
  assert.deepEqual(loaded.results[0].homeBoxScore, legacy.homeBoxScore);
});

test('rollover stores real film in reverse play order, without private or duplicate report state', () => {
  const input = { currentSeason: 1, selectedTeamId: teams[0].id, standings: [], championRecord: null,
    history: { ...save.careerHistory, competitionRulesId: NABL_RULES.id },
    regularSeasonResults: [discardOlderLiveReplay(legacy), compactRecording(regular, 1)],
    playoffResults: [compactRecording(playIn, 1), { ...final, managerPreparation: ['private'], arenaNight: { ticketRevenue: 814 } }] };
  const history = archiveCompletedSeason(input);
  assert.equal(archiveCompletedSeason({ ...input, history }), history, 'same season is not archived twice');
  assert.equal(history.resultArchive[0].regularSeasonResults.length, 2);
  assert.equal(JSON.stringify(history.resultArchive).includes('recording'), false);
  const loaded = restore({ ...save, results: [], currentSeason: 2, careerHistory: history });
  const archive = loaded.careerHistory.replayArchive;
  assert.deepEqual(archive.map(row => row.phase), ['Playoffs', 'Play-In', 'Regular season']);
  for (const [i, game] of [final, playIn, regular].entries()) {
    const row = archive[i];
    assert.equal(row.season, 1);
    assert.equal(row.game.fixtureId, game.fixtureId);
    assert.equal(row.game.homeBoxScore, undefined);
    assert.equal(row.game.managerPreparation, undefined);
    assert.equal(row.game.arenaNight, undefined);
    const report = readRecording(row.game);
    assert.deepEqual(report.liveReplay, game.liveReplay);
    assert.deepEqual(report.topPerformers, game.topPerformers);
    assert.deepEqual(report.quarterScores, game.quarterScores);
    assert.deepEqual(savedCourtGame(row.game, teams), savedCourtGame(game, teams));
  }
});

test('film retention is bounded independently of career length and preserves the most recent completed seasons', () => {
  const first = compactRecording(regular, 1);
  const second = compactRecording(playIn, 2);
  const complete = archiveRecordings(1, Array(REPLAY_ARCHIVE_LIMIT).fill(first), []);
  const rows = archiveRecordings(2, [], [second, final], complete);
  assert.equal(rows.length, REPLAY_ARCHIVE_LIMIT);
  const loaded = restore({ ...save, results: [], currentSeason: 3, careerHistory: { ...save.careerHistory, replayArchive: rows } });
  assert.equal(loaded.careerHistory.replayArchive.length, REPLAY_ARCHIVE_LIMIT);
  assert.deepEqual(loaded.careerHistory.replayArchive.slice(0, 3).map(row => row.season), [2, 2, 1]);
  assert.deepEqual(readRecording(loaded.careerHistory.replayArchive.at(-1).game).liveReplay, regular.liveReplay);
});

test('mismatched fixtures, swapped sides, bad scores and malformed packets cannot play or invalidate career progress', () => {
  const compact = compactRecording(regular, 1);
  for (const changes of [
    { fixtureId: 'nabl-0-17-2' }, { homeScore: regular.homeScore + 1 }, { homeTeamId: regular.awayTeamId },
    { winnerTeamId: 'wrong' }, { recording: compactRecording(final, 1).recording },
    { recording: { ...compact.recording, season: 7 } }, { recording: { ...compact.recording, data: 'broken' } },
  ]) assert.equal(readRecording({ ...compact, ...changes }), undefined);
  assert.equal(hasRecording({ ...compact, recording: { ...compact.recording, data: 'z'.repeat(262145) } }), false);
  assert.throws(() => decompressText(compressText('z'.repeat(1048577), 2000000, 3), 1048576), /maximum size/);
  assert.equal(readRecording({ ...regular, homeBoxScore: regular.awayBoxScore }), undefined);
  assert.equal(savedCourtGame(compact, []), undefined);
  const wrongYear = restore({ ...save, currentSeason: 2, results: [compact] }).results[0];
  assert.equal(hasRecording(wrongYear), false);
  assert.deepEqual(wrongYear.homeBoxScore, regular.homeBoxScore);
  const valid = { season: 1, phase: 'Regular season', game: compact };
  const malformed = [null, { ...valid, season: 2 }, { ...valid, phase: 'missing' }, { ...valid, game: null }, valid];
  for (const rows of [malformed, 'broken']) {
    const loaded = restore({ ...save, currentSeason: 2, careerHistory: { ...save.careerHistory, replayArchive: rows } });
    assert.deepEqual(loaded.results, save.results);
    assert.equal(loaded.careerHistory.replayArchive.length, Array.isArray(rows) ? 1 : 0);
  }
});

test('BSBL mixes legacy pairs and identified live results without replaying a fixture or skipping a playoff stage', async () => {
  const { fixturesForLeague } = await vite.ssrLoadModule('/src/data/competitions.ts');
  const { remainingFixtures, coversFixture, nextPlayoffStage } = await load('seasonProgress');
  const { calculateStandings } = await load('calculateStandings');
  const { simulateGame } = await load('simulateGame');
  const { defaultRoutine } = await load('managerRoutine');
  const { startNextSeason } = await load('seasonTransition');
  const clubs = new Map(teams.map(team => [team.id, team]));
  const rng = createSeededRng(4167);
  const simulate = fixture => simulateGame(clubs.get(fixture.homeTeamId), clubs.get(fixture.awayTeamId), { rng });
  const schedule = fixturesForLeague('BSBL', 1);
  const results = schedule.map(fixture => {
    if (coversFixture(legacy, fixture)) return compactRecording(legacy, 1);
    if (fixture.homeTeamId === legacy.awayTeamId && fixture.awayTeamId === legacy.homeTeamId) {
      return { ...play(25, undefined, 'away'), fixtureId: fixture.id };
    }
    return simulate(fixture);
  });
  for (const [i, game] of results.entries()) {
    assert.ok(coversFixture(game, schedule[i]));
    assert.deepEqual(remainingFixtures(schedule, results.slice(0, i)), schedule.slice(i));
  }
  assert.deepEqual(remainingFixtures(schedule, results), []);
  const standings = calculateStandings(teams, results);
  const playoffs = [];
  for (const expected of [4, 2, 1]) {
    const stage = nextPlayoffStage(standings, playoffs);
    assert.equal(stage.length, expected);
    for (const [i, fixture] of stage.entries()) {
      const game = simulate(fixture);
      playoffs.push(i === 0 ? { ...game, fixtureId: fixture.id } : game);
      assert.ok(!nextPlayoffStage(standings, playoffs).some(next => next.id === fixture.id));
    }
  }
  assert.deepEqual(nextPlayoffStage(standings, playoffs), []);
  const team = { ...teams[0], roster: teams[0].roster.map(player => ({ ...player,
    contract: { annualWage: 50000, yearsRemaining: 2, status: 'Secure' } })) };
  const next = startNextSeason({ season: 1, team, routine: defaultRoutine, standings, regularResults: results,
    playoffResults: playoffs, history: createEmptyCareerHistory(), remainingRegularGames: 0, matchInProgress: false });
  assert.equal(next.season, 2);
  assert.equal(next.history.champions[0].championTeamId, playoffs.at(-1).winnerTeamId);
  const newSave = restore({ ...save, currentSeason: next.season, results: [], careerHistory: next.history });
  assert.equal(newSave.careerHistory.replayArchive.length, 2);
  assert.equal(remainingFixtures(schedule, newSave.results).length, schedule.length);
  assert.deepEqual(readRecording(newSave.careerHistory.replayArchive[1].game).liveReplay, legacy.liveReplay);
});
