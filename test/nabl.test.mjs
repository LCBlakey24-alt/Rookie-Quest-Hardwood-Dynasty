import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { createServer } from 'vite';

const vite = await createServer({ configFile: false, appType: 'custom', optimizeDeps: { noDiscovery: true, include: [] },
  server: { middlewareMode: true, watch: null, ws: false } });
after(() => vite.close());
const mod = (name) => vite.ssrLoadModule('/src/game/' + name + '.ts');
const { nablTeams, nablConferences, getNablClub, createNablSchedule } = await vite.ssrLoadModule('/src/data/nabl.ts');
const { nablTables, nablPostseason } = await mod('nablPostseason');
const { NABL_RULES, MAX_POSTSEASON_PASSES } = await mod('competitionRules');
const { startMatch, finishMatch, compactFixtureResult } = await mod('simulateGame');
const { defaultTactics } = await mod('tactics');
const { createSeededRng } = await mod('rng');
const { calculateStandings } = await mod('calculateStandings');
const { restorePendingMatch } = await mod('managedMatch');
const { remainingFixtures } = await mod('seasonProgress');
const { createDefaultRotation, getTotalRotationMinutes } = await mod('rotation');
const { startLiveCoaching, tickLiveCoaching, finishLiveCoaching, liveTime, foulOutAt, validLiveCoaching } = await mod('liveCoaching');
const { startNextSeason } = await mod('seasonTransition');
const { defaultRoutine } = await mod('managerRoutine');
const { createEmptyCareerHistory } = await vite.ssrLoadModule('/src/types/careerSave.ts');

const score = (g, winnerTeamId = g.homeTeamId) => ({ fixtureId: g.id, homeTeamId: g.homeTeamId,
  awayTeamId: g.awayTeamId, winnerTeamId, homeScore: g.homeTeamId === winnerTeamId ? 105 : 102,
  awayScore: g.awayTeamId === winnerTeamId ? 105 : 102, topPerformers: [] });

test('all 30 NABL clubs have unique rosters and 41 home and 41 away games in successive seasons', () => {
  assert.equal(nablTeams.length, 30);
  const players = nablTeams.flatMap(({ roster }) => roster);
  assert.equal(new Set(players.map(({ id }) => id)).size, 360);
  assert.equal(new Set(players.map(({ name }) => name)).size, 360);
  for (let season = 1; season <= 6; season++) {
    const fixtures = createNablSchedule(season);
    assert.equal(fixtures.length, 1230);
    assert.equal(new Set(fixtures.map(({ id }) => id)).size, 1230);
    const appearances = new Set();
    for (const g of fixtures) for (const id of [g.homeTeamId, g.awayTeamId]) {
      const key = g.round + ':' + id;
      assert.ok(!appearances.has(key));
      appearances.add(key);
    }
    for (const club of nablTeams) {
      const home = fixtures.filter((g) => g.homeTeamId === club.id);
      const away = fixtures.filter((g) => g.awayTeamId === club.id);
      assert.equal(home.length, 41, club.id);
      assert.equal(away.length, 41, club.id);
      assert.equal(getTotalRotationMinutes(createDefaultRotation(club)), 240);
      const info = getNablClub(club.id);
      const frequencies = [];
      for (const rival of nablTeams.filter(({ id }) => id !== club.id)) {
        const other = getNablClub(rival.id);
        const count = home.filter((g) => g.awayTeamId === rival.id).length + away.filter((g) => g.homeTeamId === rival.id).length;
        if (other.conference !== info.conference) assert.equal(count, 2);
        else if (other.division === info.division) assert.equal(count, 4);
        else frequencies.push(count);
      }
      assert.deepEqual(frequencies.sort(), [3,3,3,3,4,4,4,4,4,4]);
    }
  }
  assert.notDeepEqual(createNablSchedule(1).map((g) => g.homeTeamId), createNablSchedule(2).map((g) => g.homeTeamId));
});

test('repeated home fixtures remain independent and paused NABL games restore', () => {
  const fixtures = createNablSchedule();
  const first = fixtures.find((g) => fixtures.some((later) => later.id !== g.id && later.homeTeamId === g.homeTeamId && later.awayTeamId === g.awayTeamId));
  const second = fixtures.find((g) => g.id !== first.id && g.homeTeamId === first.homeTeamId && g.awayTeamId === first.awayTeamId);
  const results = [score(first)];
  assert.equal(remainingFixtures(fixtures, results).length, 1229);
  assert.ok(remainingFixtures(fixtures, results).some(({ id }) => id === second.id));
  const home = nablTeams.find(({ id }) => id === second.homeTeamId), away = nablTeams.find(({ id }) => id === second.awayTeamId);
  const match = startMatch(home, away, { competitionRulesId: NABL_RULES.id, rng: createSeededRng(62) });
  assert.equal(liveTime(match.quickClock).total, 24);
  const pending = { fixtureId: second.id, playoff: false, match, preparedRoutine: defaultRoutine };
  assert.ok(restorePendingMatch(JSON.parse(JSON.stringify(pending)), home.id, results));
  assert.equal(restorePendingMatch(pending, home.id, [...results, score(second)]), null);
});

test('all NABL clubs play under the same 48-minute rules in live and quick simulation', () => {
  for (let i = 0; i < 30; i++) {
    const home = nablTeams[i], away = nablTeams[(i + 17) % 30];
    const options = { competitionRulesId: NABL_RULES.id, homeTactics: { ...defaultTactics, defensiveStyle: 'Press' } };
    const quickRng = createSeededRng(i + 200), liveRng = createSeededRng(i + 200);
    const quick = finishMatch(startMatch(home, away, { ...options, rng: quickRng }), quickRng);
    const frozen = startMatch(home, away, { ...options, tipOffOnly: true });
    let live = startLiveCoaching(frozen, 'home');
    assert.equal(liveTime(live).remaining, 12);
    assert.equal(foulOutAt(live), 6);
    while (!liveTime(live).finished && liveTime(live).total < 100) live = tickLiveCoaching(frozen, live, liveRng);
    assert.ok(validLiveCoaching(live, frozen, home.id));
    const coached = finishLiveCoaching(frozen, live);
    const compact = compactFixtureResult(quick);
    assert.deepEqual(compact.homeBoxScore, quick.homeBoxScore);
    assert.deepEqual(compact.teamFouls, quick.teamFouls);
    assert.ok(compact.firstHalf.homeBoxScore.length === 0);
    assert.equal(compact.firstHalf.homeScore, quick.firstHalf.homeScore);
    assert.ok(JSON.stringify(compact).length < JSON.stringify(quick).length * .6);
    for (const field of ['homeScore', 'awayScore', 'teamFouls', 'quarterScores']) assert.deepEqual(quick[field], coached[field], home.id);
    for (const box of [quick.homeBoxScore, quick.awayBoxScore]) {
      assert.equal(box.reduce((sum, row) => sum + row.minutes, 0), 5 * liveTime(live).total);
      assert.ok(box.every((row) => row.personalFouls <= 6));
    }
  }
});

test('Play-In transfers seeds and best-of-seven brackets stop after four wins; season two stays NABL', () => {
  const regular = createNablSchedule().map((g) => score(g, [g.homeTeamId, g.awayTeamId].sort()[0]));
  const standings = calculateStandings(nablTeams, regular);
  const tables = nablTables(standings, regular);
  assert.deepEqual(nablConferences.map((side) => tables[side].length), [15, 15]);
  const games = [];
  let post = nablPostseason(tables, games);
  assert.equal(post.next.length, 4);
  assert.deepEqual(post.next.slice(0, 2).map((g) => [g.homeTeamId, g.awayTeamId]), [
    [tables.East[6].teamId, tables.East[7].teamId], [tables.East[8].teamId, tables.East[9].teamId],
  ]);
  while (post.next.length) {
    for (const game of post.next) {
      const row = post.series.find((s) => game.id.startsWith('nabl-post-' + s.id + '-'));
      const winner = row.label === 'Play-In · Opening games' && row.id.endsWith('-78') ? game.awayTeamId : row.home.standing.teamId;
      games.push(score(game, winner));
    }
    assert.ok(games.length <= 111);
    post = nablPostseason(tables, games);
  }
  assert.ok(post.champion && post.runnerUp);
  assert.equal(games.length, 66);
  assert.ok(post.series.filter((s) => !s.label.startsWith('Play-In')).every((s) => s.wins[0] === 4 && s.wins[1] === 0));
  for (const side of [0, 1]) {
    const table = tables[nablConferences[side]];
    const seventh = post.series.find((s) => s.id === side + '-r1-2');
    assert.equal(seventh.away.standing.teamId, table[7].teamId);
    assert.equal(seventh.away.seed, 7);
    const finalSeed = post.series.find((s) => s.id === side + '-r1-0');
    assert.equal(finalSeed.away.standing.teamId, table[6].teamId);
    assert.equal(finalSeed.away.seed, 8);
  }
  const team = nablTeams[0];
  const transition = startNextSeason({
    season: 1, history: { ...createEmptyCareerHistory(), competitionRulesId: NABL_RULES.id },
    team: { ...team, roster: team.roster.map((p) => ({ ...p, age: Math.min(p.age, 29),
      contract: { annualWage: 90000, yearsRemaining: 3, promisedMinutes: 15 } })) }, routine: defaultRoutine, standings,
    regularResults: regular, playoffResults: games, remainingRegularGames: 0, matchInProgress: false,
  });
  assert.equal(transition?.season, 2);
  assert.equal(transition.history.competitionRulesId, NABL_RULES.id);
  assert.equal(transition.history.champions[0].championTeamId, post.champion.standing.teamId);
});

test('Play-In appearances stay separate after reloading and archiving both an elimination and a qualifier', async () => {
  const { isNablPlayIn } = await mod('competitionRules');
  const { archiveCompletedSeason } = await mod('careerRollover');
  const { profileSeasonLine } = await mod('playerProfile');
  const { decodeLocalSeasonSave, encodeLocalSeasonSave, SAVE_VERSION } = await mod('localSave');
  const team = nablTeams[0], rival = nablTeams[1], player = team.roster[0];
  const result = (fixtureId, points, won) => ({ ...score({ id: fixtureId, homeTeamId: team.id,
    awayTeamId: rival.id }, won ? team.id : rival.id), homeBoxScore: [{
    playerId: player.id, playerName: player.name, teamId: team.id, teamName: team.name, minutes: 20, points, rebounds: 3, assists: 2,
  }] });
  const history = { ...createEmptyCareerHistory(), competitionRulesId: NABL_RULES.id };
  const playInLoss = result('nabl-post-0-910-1', 24, false);
  const playInWin = result('nabl-post-0-78-1', 24, true);
  const firstRound = result('nabl-post-0-r1-2-1', 14, false);
  for (const [input, advances] of [[[playInLoss], false], [[playInWin, firstRound], true]]) {
    const loaded = decodeLocalSeasonSave(encodeLocalSeasonSave({ version: SAVE_VERSION, selectedTeamId: team.id,
      team, tactics: defaultTactics, results: [], playoffResults: input, careerHistory: history, currentSeason: 1 }));
    const playIn = loaded.playoffResults.filter(isNablPlayIn);
    const playoffs = loaded.playoffResults.filter((game) => !isNablPlayIn(game));
    assert.equal(profileSeasonLine(player.id, team.id, 1, 1, 'playIn', playIn, []).points, 24);
    const liveLine = profileSeasonLine(player.id, team.id, 1, 1, 'playoffs', playoffs, []);
    assert.equal(liveLine?.points, advances ? 14 : undefined);
    const archive = archiveCompletedSeason({ currentSeason: 1, history, championRecord: null,
      standings: calculateStandings(nablTeams, []), regularSeasonResults: [], playoffResults: loaded.playoffResults, selectedTeamId: team.id });
    const reloaded = decodeLocalSeasonSave(encodeLocalSeasonSave({ version: SAVE_VERSION, selectedTeamId: team.id,
      tactics: defaultTactics, results: [], playoffResults: [], careerHistory: archive, currentSeason: 2 }));
    assert.equal(reloaded.careerHistory.managerRecord.playoffWins, 0);
    assert.equal(reloaded.careerHistory.managerRecord.playoffLosses, advances ? 1 : 0);
    assert.equal(reloaded.careerHistory.managerRecord.playInWins, advances ? 1 : 0);
    assert.equal(reloaded.careerHistory.managerRecord.playInLosses, advances ? 0 : 1);
    const saved = reloaded.careerHistory.resultArchive;
    assert.equal(saved[0].playInResults[0].fixtureId, input[0].fixtureId);
    assert.equal(saved[0].playoffResults.length, advances ? 1 : 0);
    assert.equal(profileSeasonLine(player.id, team.id, 1, 2, 'playIn', [], saved).points, 24);
    assert.equal(profileSeasonLine(player.id, team.id, 1, 2, 'playoffs', [], saved)?.points, advances ? 14 : undefined);
  }
});

test('the final champion check fits when every NABL series goes to game seven', () => {
  const regular = createNablSchedule().map(g => score(g));
  const tables = nablTables(calculateStandings(nablTeams, regular), regular);
  const games = [];
  for (let pass = 0; pass < MAX_POSTSEASON_PASSES; pass++) {
    const stage = nablPostseason(tables, games, regular);
    if (!stage.next.length) {
      assert.ok(stage.champion);
      assert.equal(pass, 30);
      assert.equal(games.length, 6 + 15 * 7);
      assert.equal(new Set(games.map(g => g.fixtureId)).size, games.length);
      return;
    }
    // Home wins each game in a 2-2-1-1-1 series.
    games.push(...stage.next.map(g => score(g)));
  }
  assert.fail('the last batch played but its champion was not observed');
});
