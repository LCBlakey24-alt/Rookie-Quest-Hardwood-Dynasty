import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { after, test } from 'node:test';
import { createServer } from 'vite';

const server = await createServer({ configFile: false, appType: "custom", optimizeDeps: { noDiscovery: true, include: [] }, server: { middlewareMode: true, watch: null, ws: false } });
after(() => server.close());

const { lineupForOpeningChoice, openingFixture, openingDecisionRead, suggestedProspectMove } = await server.ssrLoadModule('/src/game/firstWeek.ts');
const { discardOlderLiveReplay, revealedScore, finishLiveCoaching, setLiveFive, startLiveCoaching, tickLiveCoaching, selectLiveFive, liveTime } = await server.ssrLoadModule('/src/game/liveCoaching.ts');
const { starterStaffPool } = await server.ssrLoadModule("/src/game/staffManagement.ts");
const { staffReviewStyle, reviewStyles } = await server.ssrLoadModule("/src/game/staffTemperament.ts");
const { presentStaffReview } = await server.ssrLoadModule("/src/game/reviewConversation.ts");
const { resolveReportLead, reportStaffSnapshot, savedMatchReviewers, requestMatchReview } = await server.ssrLoadModule('/src/game/postgameStaff.ts');
const { analyseMatch, buildStaffMatchNotes } = await server.ssrLoadModule('/src/game/matchAnalysis.ts');
const { assignStaff, departmentMembers, dutyLead, hireStaff, releaseStaff, staffCandidates, staffBriefForTeam } =
  await server.ssrLoadModule('/src/game/staffDepartment.ts');
const { roleFit, roleInterest, staffRatingGroups, staffRatings, staffRoleProfiles, staffRoles } =
  await server.ssrLoadModule('/src/game/staffRatings.ts');

const { impactCollector, mergeImpact, playerImpact } = await server.ssrLoadModule('/src/game/playerImpact.ts');
const { mergePlaybookReports, playbookRead, livePairRead } = await server.ssrLoadModule("/src/game/playbookReport.ts");
const { clubTheme, contrast } = await server.ssrLoadModule("/src/game/clubTheme.ts");
const { clubOffer, getSeasonObjective, startingManagement } = await server.ssrLoadModule("/src/game/clubOffer.ts");
const { coreProfileRatings, profileAttributeGroups, profileAttributeLabels, ratingLenses, roleKeys } = await server.ssrLoadModule("/src/game/profileRatings.ts");
const { shotChartData } = await server.ssrLoadModule("/src/game/shotChart.ts");
const { courtBands, spotRatings, handSkills, hasAmbidextrousDribble, dribblingHandLabel, preferredHandShare, chooseCourtSpot, dribbleDecision, detailedSkills, detailedShotContest, passType } = await server.ssrLoadModule('/src/game/courtSkills.ts');
const { playPossessionPeriod, shotRating, freeThrowChance } = await server.ssrLoadModule('/src/game/possessionEngine.ts');
const { getTeamLogoPath } = await server.ssrLoadModule('/src/data/teamLogos.ts');
const { teams } = await server.ssrLoadModule('/src/data/teams.ts');
const { createDefaultRotation, resolveGameRotation } = await server.ssrLoadModule('/src/game/rotation.ts');
const { calculateWinProbability } = await server.ssrLoadModule('/src/game/winProbability.ts');
const { simulateGame, startMatch, finishMatch } = await server.ssrLoadModule('/src/game/simulateGame.ts');
const { createSeededRng } = await server.ssrLoadModule('/src/game/rng.ts');
const { decodeLocalSeasonSave, encodeLocalSeasonSave, importLocalSeasonSave, loadLocalSeasonSave, saveLocalSeason, readCareerSlot, replaceLocalCareer } = await server.ssrLoadModule("/src/game/localSave.ts");
const get = (id) => teams.find((team) => team.id === id);
const bristol = get('bristol-breakers');
const london = get('london-lionsgate');
const total = (rows, key) => rows.reduce((sum, row) => sum + row[key], 0);
const customMinutes = [30, 28, 27, 28, 29, 18, 17, 13, 7, 3];
const plan = createDefaultRotation(bristol).map((entry, index) => ({ ...entry, minutes: customMinutes[index] }));
const swapped = plan.map((entry) => ({
  ...entry,
  minutes: entry.playerId === 'bristol-1' ? 14 : entry.playerId === 'bristol-6' ? 34 : entry.minutes,
}));

const { seasonFixtures } = await server.ssrLoadModule('/src/data/fixtures.ts');
const { calculateStandings } = await server.ssrLoadModule('/src/game/calculateStandings.ts');
const { getChampion } = await server.ssrLoadModule('/src/game/playoffs.ts');
const { remainingFixtures, nextPlayoffStage } = await server.ssrLoadModule('/src/game/seasonProgress.ts');
const { advancePreparationDay, beginNextWeek, defaultRoutine, getPreparationEdge, MATCH_DAY, normaliseRoutine, overrideLineup, overridePractice, planPractice, prepareForMatch, resolveLineup, resolveTraining, setDecisionOwners } = await server.ssrLoadModule('/src/game/managerRoutine.ts');
const { applyPostGameCondition } = await server.ssrLoadModule('/src/game/playerCondition.ts');
const { suggestClub, createPlaceholderCrest } = await server.ssrLoadModule('/src/game/clubIdentity.ts');

const { startNextSeason } = await server.ssrLoadModule('/src/game/seasonTransition.ts');
const { createEmptyCareerHistory } = await server.ssrLoadModule('/src/types/careerSave.ts');

const { aggregateSeasonPlayers } = await server.ssrLoadModule('/src/game/seasonPlayerStats.ts');
const { profileGameLog, profileSeasonLine } = await server.ssrLoadModule("/src/game/playerProfile.ts");
const { newShotLine, playerSkills, neutralShootingRatings, mergeShotLines, recordShotSpot } = await server.ssrLoadModule('/src/game/playerSkills.ts');

const { projectOffseasonRoster, signOffseasonFreeAgent } = await server.ssrLoadModule('/src/game/contractOffseason.ts');
const { ageCareerPlayer, generateProspectClass, playerRetiresThisOffseason, staffAptitude } = await server.ssrLoadModule('/src/game/careerPipeline.ts');
const { advanceStaffPipeline, candidatesForDepartment } = await server.ssrLoadModule('/src/game/staffDepartment.ts');
const { prepareProspectMarket } = await server.ssrLoadModule('/src/game/freeAgentMarket.ts');
const { getPlayerContract, renewPlayerContract } = await server.ssrLoadModule('/src/game/contracts.ts');
const { canSignFreeAgent } = await server.ssrLoadModule('/src/game/freeAgents.ts');
const { freeAgents } = await server.ssrLoadModule('/src/data/freeAgents.ts');

const { availableMarket, releaseToMarket, signFromMarket, rollMarketForward, replacementWageLimit } =
  await server.ssrLoadModule('/src/game/freeAgentMarket.ts');
const { createFreeAgentContract } = await server.ssrLoadModule('/src/game/freeAgents.ts');
const { getTeamAnnualWages, lockRosterContracts } = await server.ssrLoadModule('/src/game/contracts.ts');
const { applyRivalRosters, BENCH_OFFER_MINUTES, clearUnansweredBids, decideMarketOffer, expireRivalContracts,
  getRivalBid, ROTATION_OFFER_MINUTES } = await server.ssrLoadModule('/src/game/rivalMarket.ts');

test('every stock rotation totals 200 and keeps five starters', () => {
  for (const team of teams) {
    const rotation = createDefaultRotation(team);
    assert.equal(total(rotation, 'minutes'), 200, team.id);
    assert.equal(rotation.filter((entry) => entry.isStarter).length, 5, team.id);
    assert.ok(rotation.every((entry) => Number.isInteger(entry.minutes) && entry.minutes >= 0 && entry.minutes <= 40), team.id);
  }
});

test('tip-off balances incomplete plans without mutating the saved rotation', () => {
  const under = plan.map((entry, i) => ({ ...entry, minutes: i === 9 ? 0 : entry.minutes - 3 }));
  const original = structuredClone(under);
  const actual = resolveGameRotation(bristol, under);
  assert.equal(total(actual, 'minutes'), 200);
  assert.deepEqual(under, original);
  assert.equal(actual.at(-1).minutes, 0);
  assert.deepEqual(resolveGameRotation(bristol, plan), plan);
  assert.equal(total(resolveGameRotation(bristol, plan.map((p) => ({ ...p, minutes: 0 }))), 'minutes'), 200);
  const short = plan.map((entry, i) => ({ ...entry, minutes: i < 4 ? 48 : 0 }));
  const emergency = resolveGameRotation(bristol, short);
  assert.equal(total(emergency, 'minutes'), 200);
  assert.ok(emergency.every(({ minutes }) => minutes <= 40));
});

test('moving Bristol minutes from Mercer to Voss changes odds and results across fixed seeds', () => {
  const homeOdds = (rotation) => calculateWinProbability(bristol, london, { homeRotation: rotation }).homeWinProbability;
  assert.ok(homeOdds(plan) > homeOdds(swapped));
  const outcome = (rotation, seed) => simulateGame(bristol, london, { homeRotation: rotation, rng: createSeededRng(seed) });
  let originalWins = 0;
  let swappedWins = 0;
  for (let seed = 1; seed <= 300; seed++) {
    originalWins += Number(outcome(plan, seed).winnerTeamId === bristol.id);
    swappedWins += Number(outcome(swapped, seed).winnerTeamId === bristol.id);
  }
  assert.ok(originalWins > swappedWins, `original ${originalWins}, changed ${swappedWins}`);
  const report = outcome(swapped, 22).homeBoxScore;
  const starter = report.find((player) => player.playerId === 'bristol-1');
  const bench = report.find((player) => player.playerId === 'bristol-6');
  assert.deepEqual([starter.minutes, starter.isStarter, bench.minutes, bench.isStarter], [14, true, 34, false]);
});

test('both box scores match the scoreboard and minutes for every pairing over multiple seeds', () => {
  for (const [i, home] of teams.entries()) {
    for (const away of teams.slice(i + 1)) {
      for (const seed of [1, 7, 22, 55, 99, 2048]) {
        const game = simulateGame(home, away, { rng: createSeededRng(seed) });
        for (const [score, rows] of [[game.homeScore, game.homeBoxScore], [game.awayScore, game.awayBoxScore]]) {
          assert.equal(total(rows, 'points'), score);
          assert.equal(total(rows, 'minutes'), game.overtime ? 225 : 200);
          assert.equal(rows.filter((row) => row.isStarter).length, 5);
          assert.ok(rows.every((row) => Number.isInteger(row.points) && row.points >= 0));
        }
      }
    }
  }
});

test('all 22 rounds schedule six distinct home/away matchups and crown one champion', () => {
  const random = createSeededRng(22);
  const play = (fixture) => simulateGame(get(fixture.homeTeamId), get(fixture.awayTeamId), { rng: random });
  assert.equal(seasonFixtures.length, 132);
  assert.equal(new Set(seasonFixtures.map(({ homeTeamId, awayTeamId }) => homeTeamId + '/' + awayTeamId)).size, 132);
  for (let round = 1; round <= 22; round++) {
    const fixtures = seasonFixtures.filter((fixture) => fixture.round === round);
    assert.equal(fixtures.length, 6);
    assert.equal(new Set(fixtures.flatMap(({ homeTeamId, awayTeamId }) => [homeTeamId, awayTeamId])).size, 12);
  }
  const results = seasonFixtures.map(play);
  assert.equal(remainingFixtures(seasonFixtures, results).length, 0);
  const standings = calculateStandings(teams, results);
  assert.ok(standings.every((entry) => entry.played === 22 && entry.wins + entry.losses === 22));
  const playoffs = [];
  for (const count of [4, 2, 1]) {
    const stage = nextPlayoffStage(standings, playoffs);
    assert.equal(stage.length, count);
    assert.equal(nextPlayoffStage(standings, [...playoffs, play(stage[0])]).length, count === 1 ? 0 : count - 1);
    playoffs.push(...stage.map(play));
  }
  assert.equal(playoffs.length, 7);
  assert.equal(nextPlayoffStage(standings, playoffs).length, 0);
  assert.equal(getChampion(standings, playoffs).standing.teamId, playoffs.at(-1).winnerTeamId);
});

test('daily preparation and match shortcut yield the same team without moving past match day', () => {
  const tiredTeam = { ...bristol, roster: bristol.roster.map((p) => ({ ...p, fatigue: 60 })) };
  const routine = { ...defaultRoutine, training: 'staff', lineup: 'staff' };
  let daily = { team: tiredTeam, routine };
  for (let day = 0; day < MATCH_DAY; day++) daily = advancePreparationDay(daily.team, daily.routine, 'Offense');
  assert.equal(daily.routine.day, MATCH_DAY);
  assert.deepEqual(daily, prepareForMatch(tiredTeam, routine, 'Offense'));
  assert.deepEqual(advancePreparationDay(daily.team, daily.routine, 'Offense'), daily);
  assert.equal(resolveTraining(tiredTeam, routine, 'Offense'), 'Conditioning');
  assert.equal(resolveTraining(tiredTeam, defaultRoutine, 'Offense'), 'Offense');
  assert.ok(daily.team.roster.every(({ fatigue }) => fatigue < 60));
});

test('assistant selection can sit an injured usual starter without changing the saved manual lineup', () => {
  const injured = {
    ...bristol, roster: bristol.roster.map((p) => p.id === 'bristol-1'
      ? { ...p, injury: { severity: 'Major', type: 'Injury', gamesRemaining: 2 } }
      : p),
  };
  const manual = createDefaultRotation(injured);
  const before = structuredClone(manual);
  const delegated = resolveLineup(injured, manual, { ...defaultRoutine, lineup: 'staff' });
  assert.equal(total(delegated, 'minutes'), 200);
  assert.equal(delegated.filter((entry) => entry.isStarter).length, 5);
  assert.equal(delegated.find(({ playerId }) => playerId === 'bristol-1').minutes, 0);
  assert.deepEqual(manual, before);
});

test('generated clubs have a stable short code, colours and safe placeholder crest', () => {
  const club = suggestClub(417);
  assert.deepEqual(suggestClub(417), club);
  assert.match(club.shortName, /^[A-Z]{3}$/);
  assert.ok(club.name.startsWith(club.city));
  const crest = createPlaceholderCrest(club.shortName, club.primaryColor, club.secondaryColor);
  assert.match(decodeURIComponent(crest), /<svg .*<path .*<text /);
  assert.ok(decodeURIComponent(crest).includes(`>${club.shortName}</text>`));
});

test('Tuesday is saved once, then changing Thursday survives reload and matches skipping', () => {
  const tired = { ...bristol, roster: bristol.roster.map((player) => ({ ...player, fatigue: 40 })) };
  const tuesday = planPractice(defaultRoutine, 'tuesday', 'Offense');
  const monday = advancePreparationDay(tired, tuesday, 'Balanced');
  const wednesday = advancePreparationDay(monday.team, monday.routine, 'Balanced');
  const saved = JSON.parse(JSON.stringify(wednesday));
  const reloaded = normaliseRoutine(saved.routine);
  const report = reloaded.completed[0];
  assert.deepEqual(report, { slot: 'tuesday', focus: 'Offense', owner: 'manager', fatigue: 2, form: 2, morale: 0 });
  assert.deepEqual(planPractice(reloaded, 'tuesday', 'Defense'), reloaded);
  const later = planPractice(reloaded, 'thursday', 'Conditioning');
  const resumed = prepareForMatch(saved.team, later, 'Defense');
  const skipped = prepareForMatch(tired, planPractice(tuesday, 'thursday', 'Conditioning'), 'Defense');
  assert.deepEqual(resumed, skipped);
  assert.deepEqual(resumed.routine.completed[0], report);
  assert.equal(resumed.routine.completed[1].fatigue, -5);
  assert.deepEqual(getPreparationEdge(resumed.routine.completed), { attack: 0.75, defence: 0 });
  const opts = (state) => ({ homeRotation: resolveLineup(state.team, plan, state.routine),
    homePreparation: getPreparationEdge(state.routine.completed), rng: createSeededRng(22) });
  assert.deepEqual(simulateGame(resumed.team, london, opts(resumed)), simulateGame(skipped.team, london, opts(skipped)));
  const next = beginNextWeek(later);
  assert.equal(next.day, 0);
  assert.deepEqual(next.completed, []);
  assert.deepEqual(next.planned, later.planned);
});

test('migrating a save already at Thursday never replays Tuesday', () => {
  const legacy = normaliseRoutine({ day: 3, training: 'manager', lineup: 'staff' });
  const prepared = prepareForMatch(bristol, legacy, 'Defense');
  assert.deepEqual(prepared.routine.completed.map(({ slot, focus }) => [slot, focus]), [['thursday', 'Defense']]);
  assert.deepEqual(getPreparationEdge(prepared.routine.completed), { attack: 0, defence: 0.75 });
});

test('delegated minor injury recovers through two games with the original manual plan intact', () => {
  const injuredId = 'bristol-1';
  let club = { ...bristol, roster: bristol.roster.map((player) => player.id === injuredId
    ? { ...player, fatigue: 40, injury: { severity: 'Minor', type: 'Sore knee', gamesRemaining: 2 } } : player) };
  const delegated = { ...defaultRoutine, training: 'staff', lineup: 'staff' };
  const planned = createDefaultRotation(club);
  const original = structuredClone(planned);
  for (const remaining of [1, 0]) {
    const prepared = prepareForMatch(club, delegated, 'Offense');
    assert.ok(prepared.routine.completed.every(({ focus, owner }) => focus === 'Conditioning' && owner === 'staff'));
    const actual = resolveLineup(prepared.team, planned, delegated);
    assert.equal(total(actual, 'minutes'), 200);
    assert.equal(actual.filter(({ isStarter }) => isStarter).length, 5);
    assert.equal(actual.find(({ playerId }) => playerId === injuredId).minutes, 0);
    club = applyPostGameCondition(prepared.team, actual, 'Conditioning').team;
    assert.equal(club.roster.find(({ id }) => id === injuredId).injury?.gamesRemaining ?? 0, remaining);
  }
  assert.deepEqual(planned, original);
  assert.ok(resolveLineup(club, planned, delegated).find(({ playerId }) => playerId === injuredId).minutes > 0);
});

test('a JSON save at the break resumes identically to Quick Sim with the same RNG position', () => {
  const rng = createSeededRng(22);
  let calls = 0;
  const pending = {
    fixtureId: 'round-1-game-1', playoff: false,
    match: startMatch(bristol, london, { homeRotation: swapped, rng: () => { calls++; return rng(); } }),
    preparedRoutine: defaultRoutine,
  };
  const stored = new Map();
  globalThis.window = { localStorage: { setItem: (key, value) => stored.set(key, value), getItem: (key) => stored.get(key) ?? null } };
  try {
    const migrated = importLocalSeasonSave(JSON.stringify({
      version: 9, results: [], tactics: pending.match.home.tactics,
      rngSeed: 22, rngCalls: calls, selectedTeamId: bristol.id, pendingMatch: pending,
    }));
    assert.ok(migrated?.pendingMatch);
    assert.equal(migrated.results.length, 0);
    const resumedRng = createSeededRng(migrated.rngSeed);
    for (let i = 0; i < migrated.rngCalls; i++) resumedRng();
    const quick = simulateGame(bristol, london, { homeRotation: swapped, rng: createSeededRng(22) });
    assert.deepEqual(finishMatch(migrated.pendingMatch.match, resumedRng), quick);
    assert.equal(importLocalSeasonSave(JSON.stringify({
      version: 8, results: [quick], tactics: pending.match.home.tactics, selectedTeamId: bristol.id,
    })).pendingMatch, null);
    assert.equal(importLocalSeasonSave(JSON.stringify({
      version: 9, results: [quick], tactics: pending.match.home.tactics, selectedTeamId: bristol.id, pendingMatch: pending,
    })).pendingMatch, null);
  } finally {
    delete globalThis.window;
  }
});

test('changing pace for the away coach touches only the unplayed part and preserves each half', () => {
  let pointGain = 0;
  for (let seed = 0; seed < 60; seed++) {
    const from = () => {
      const rng = createSeededRng(seed);
      const match = startMatch(bristol, london, { rng });
      return { rng, match };
    };
    const base = from();
    const fast = finishMatch(base.match, base.rng);
    const alternate = from();
    const slow = finishMatch(alternate.match, alternate.rng, { side: 'away', pace: 'Slow' });
    assert.deepEqual(slow.firstHalf, fast.firstHalf);
    assert.equal(alternate.match.away.tactics.pace, 'Fast');
    assert.deepEqual(slow.secondHalfPace, { home: 'Fast', away: 'Slow' });
    for (const period of [slow.firstHalf, slow.secondHalf]) {
      assert.equal(total(period.homeBoxScore, 'minutes'), 100);
      assert.equal(total(period.awayBoxScore, 'minutes'), 100);
      assert.ok([...period.homeBoxScore, ...period.awayBoxScore].every((row) => row.minutes <= 20));
    }
    for (const side of ['home', 'away']) {
      assert.equal(slow[side + 'Score'], slow.firstHalf[side + 'Score'] + slow.secondHalf[side + 'Score'] + (slow.overtime?.[side + 'Score'] ?? 0));
    }
    pointGain += fast.secondHalf.homeScore + fast.secondHalf.awayScore - slow.secondHalf.homeScore - slow.secondHalf.awayScore;
  }
  assert.ok(pointGain > 240, pointGain);
});

test('a regulation tie gets a separate decisive overtime with points and minutes accounted for', () => {
  const game = simulateGame(bristol, { ...bristol, id: london.id }, { rng: () => 0.5, awayPreparation: {attack: 3, defence: 0} });
  assert.ok(game.overtime);
  assert.equal(game.firstHalf.homeScore + game.secondHalf.homeScore, game.firstHalf.awayScore + game.secondHalf.awayScore);
  assert.notEqual(game.homeScore, game.awayScore);
  for (const side of ['home', 'away']) {
    assert.equal(total(game.overtime[side + 'BoxScore'], 'minutes'), 25);
    assert.equal(total(game[side + 'BoxScore'], 'minutes'), 225);
    assert.equal(total(game[side + 'BoxScore'], 'points'), game[side + 'Score']);
  }
});


test('offseason only advances once after a completed bracket and preserves the custom squad', () => {
  const rng = createSeededRng(32);
  const team = { ...bristol, name: 'Lincoln Lightning', roster: bristol.roster.map((p) => ({
    ...p, fatigue: 64, developmentProgress: 39, contract: { annualWage: 50000, yearsRemaining: 2, status: 'Secure' },
  })) };
  const league = teams.map((club) => club.id === team.id ? team : club);
  const play = ({ homeTeamId, awayTeamId }) => simulateGame(league.find((club) => club.id === homeTeamId), league.find((club) => club.id === awayTeamId), { rng });
  const regularResults = seasonFixtures.map(play);
  const standings = calculateStandings(league, regularResults);
  const playoffResults = [];
  for (let i = 0; i < 3; i++) playoffResults.push(...nextPlayoffStage(standings, playoffResults).map(play));
  const history = createEmptyCareerHistory();
  const routine = { ...defaultRoutine, day: MATCH_DAY, lineup: 'staff', planned: { tuesday: 'Conditioning', thursday: 'Defense' } };
  const input = { season: 1, history, team, routine, standings, regularResults, playoffResults, remainingRegularGames: 0, matchInProgress: false };
  assert.equal(startNextSeason({ ...input, remainingRegularGames: 1 }), null);
  assert.equal(startNextSeason({ ...input, matchInProgress: true }), null);
  assert.equal(startNextSeason({ ...input, playoffResults: playoffResults.slice(0, -1) }), null);
  const next = startNextSeason(input);
  assert.equal(next.season, 2);
  assert.equal(next.team.name, team.name);
  assert.deepEqual(next.team.roster.map(({ contract, ...p }) => p), team.roster.map(ageCareerPlayer).map(({ contract, ...p }) => ({ ...p, fatigue: 0 })));
  assert.ok(next.team.roster.every((p) => p.contract.yearsRemaining === 1 && p.contract.annualWage === 50000));
  assert.deepEqual({ ...next.routine, department: undefined }, { ...routine, department: undefined, day: 0, completed: [] });
  assert.ok(next.routine.department.pipeline.length >= 2);
  assert.equal(next.history.champions[0].championTeamId, playoffResults.at(-1).winnerTeamId);
  assert.equal(next.history.resultArchive[0].regularSeasonResults.length, 132);
  assert.equal(next.history.resultArchive[0].playoffResults.length, 7);
  assert.equal(total(next.history.resultArchive[0].managedClubPlayers.league, 'minutes'),
    regularResults.filter((g) => [g.homeTeamId, g.awayTeamId].includes(team.id)).reduce((n, g) => n + (g.overtime ? 225 : 200), 0));
  assert.equal(next.history.resultArchive[0].regularSeasonResults[0].firstHalf, undefined);
  assert.equal(next.history.managerRecord.regularSeasonWins + next.history.managerRecord.regularSeasonLosses, 22);
  assert.equal(next.history.managerRecord.seasonsCompleted, 1);
  assert.equal(startNextSeason({ ...input, history: next.history }), null);
  assert.equal(startNextSeason({ ...input, season: 2, team: next.team, history: next.history }), null);
  const renewed = next.team.roster.slice(0, 8).reduce((club, p) => renewPlayerContract(club, p.id), next.team);
  const third = startNextSeason({ ...input, team: renewed, season: 2, history: next.history });
  assert.equal(third.team.roster.length, 8);
  assert.equal(third.departedPlayerNames.length, 2);
  assert.equal(third.team.roster[0].contract.yearsRemaining, 2);
  assert.deepEqual(third.history.champions.map((row) => row.seasonNumber), [1, 2]);
  assert.equal(third.history.managerRecord.seasonsCompleted, 2);
  assert.equal(third.history.managerRecord.regularSeasonWins + third.history.managerRecord.regularSeasonLosses, 44);
  assert.equal(history.champions.length, 0);
});

test('tactical forecasts and match outputs ignore an unused reserve, while the same active player affects tactical fit', () => {
  const stock = createDefaultRotation(bristol);
  const reserveId = 'bristol-10';
  const reserveMinutes = stock.find((row) => row.playerId === reserveId).minutes;
  const bench = stock.map((row) => ({
    ...row, minutes: row.playerId === reserveId ? 0 : row.playerId === 'bristol-1' ? row.minutes + reserveMinutes : row.minutes,
  }));
  assert.equal(total(bench, 'minutes'), 200);
  assert.ok(reserveMinutes > 0 && resolveGameRotation(bristol, bench).find((row) => row.playerId === reserveId).minutes === 0);
  const build = (change) => ({ ...bristol, roster: bristol.roster.map((player) => player.id === reserveId ? { ...player, ...change } : player) });
  for (const [team, change] of [
    [build({ archetype: 'Sharpshooter' }), { offensiveFocus: 'Three-Point Heavy' }],
    [build({ overall: 99 }), { usageFocus: 'Star Player' }],
  ]) {
    const defaults = { pace: 'Fast', offensiveFocus: 'Transition', defensiveStyle: 'Man-to-Man', reboundingFocus: 'Balanced', usageFocus: 'Balanced' };
    const options = { homeTactics: { ...defaults, ...change }, homeRotation: bench };
    const chance = (club, rotation) => calculateWinProbability(club, london, { ...options, homeRotation: rotation }).homeWinProbability;
    assert.equal(chance(bristol, bench), chance(team, bench));
    assert.ok(chance(team, stock) > chance(bristol, stock));
    for (let i = 0; i < 300; i++) {
      const seed = Math.imul(i + 1, 2654435761) >>> 0;
      const play = (club) => simulateGame(club, london, { ...options, rng: createSeededRng(seed) });
      const original = play(bristol);
      assert.ok(!original.homeBoxScore.some((row) => row.playerId === reserveId));
      assert.deepEqual(play(team), original);
    }
  }
});

test('same-overall specialists and creators create different match outcomes in the same slot', () => {
  const slot = bristol.roster[1];
  const source = (skills) => ({ ...bristol, roster: bristol.roster.map((p) => p.id === slot.id ? { ...p, skills } : p) });
  const corner = source({ corner: 88, above: 72, handle: 58, pass: 68 });
  const creator = source({ corner: 66, above: 79, handle: 86, pass: 86 });
  const tactics = { pace: 'Balanced', defensiveStyle: 'Man-to-Man', offensiveFocus: 'Balanced', reboundingFocus: 'Balanced', usageFocus: 'Balanced' };
  const aggregate = (team, role) => {
    const totals = { cornerMakes: 0, cornerAttempts: 0, aboveAttempts: 0, turnovers: 0, handled: 0 };
    for (let i = 1; i <= 170; i++) {
      const game = simulateGame(team, london, {
        homeTactics: { ...tactics, playerRoles: { [slot.id]: role } },
        awayTactics: { ...tactics, defensiveStyle: 'Press' },
        rng: createSeededRng(Math.imul(i, 2654435761) >>> 0),
      });
      const player = game.homeBoxScore.find((p) => p.playerId === slot.id);
      const stats = player.shooting;
      totals.cornerMakes += stats.zones.corner[0]; totals.cornerAttempts += stats.zones.corner[1];
      totals.aboveAttempts += stats.zones.above[1]; totals.turnovers += stats.turnovers; totals.handled += stats.used;
    }
    return totals;
  };
  const spacer = aggregate(corner, 'Corner Spacer');
  const otherSpacer = aggregate(creator, 'Corner Spacer');
  const lead = aggregate(creator, 'Lead Creator');
  const otherLead = aggregate(corner, 'Lead Creator');
  assert.ok(spacer.cornerMakes / spacer.cornerAttempts > otherSpacer.cornerMakes / otherSpacer.cornerAttempts + .04, JSON.stringify({spacer,otherSpacer}));
  assert.ok(lead.turnovers / lead.handled < otherLead.turnovers / otherLead.handled - .045, JSON.stringify({lead,otherLead}));
  assert.ok(lead.cornerAttempts < otherSpacer.cornerAttempts * .75, JSON.stringify({lead,otherSpacer}));
  assert.ok(lead.handled > otherSpacer.handled * 1.6, JSON.stringify({lead,otherSpacer}));
  if (process.env.PRINT_RATINGS_PROOF) console.log(JSON.stringify({spacer,otherSpacer,lead,otherLead}));
});

test('shot zones, turnover chances, points, assists and live rebounds reconcile for the whole match', () => {
  const zones = ['rim','paint','mid','corner','above'];
  let offTheLine = 0, thrown = 0;
  for (let i = 0; i < 80; i++) {
    const result = simulateGame(teams[i % teams.length], teams[(i + 5) % teams.length], { rng: createSeededRng(Math.imul(i + 7, 2654435761) >>> 0) });
    const allRows = [...result.homeBoxScore, ...result.awayBoxScore];
    let misses = 0, throws = 0;
    for (const side of ['home','away']) {
      const rows = result[side + 'BoxScore'];
      assert.equal(total(rows,'points'), result[side + 'Score']);
      let fieldGoals = 0;
      for (const p of rows) {
        const s = p.shooting;
        assert.ok(s.turnovers <= s.used && s.oreb <= p.rebounds);
        let points = s.ft[0];
        assert.ok(s.ft[0] <= s.ft[1]);
        throws += s.ft[1] - s.ft[0];
        for (const zone of zones) {
          const [made, attempted] = s.zones[zone];
          assert.ok(made >= 0 && made <= attempted);
          fieldGoals += made;
          points += made * (zone === 'corner' || zone === 'above' ? 3 : 2);
          misses += attempted - made;
        }
        assert.equal(points, p.points);
      }
      assert.ok(total(rows,'assists') <= fieldGoals);
    }
    // Every missed shot is rebounded, and so is a missed free throw when it was the last of its set.
    const extra = total(allRows,'rebounds') - misses;
    assert.ok(extra >= 0 && extra <= throws, `${extra} rebounds from ${throws} missed free throws`);
    offTheLine += extra; thrown += throws;
  }
  assert.ok(offTheLine > thrown * .4 && offTheLine < thrown * .9, `${offTheLine} of ${thrown}`);
});


test('season player record sums weighted denominators and distinguishes legacy stat coverage', () => {
  const teamId = 'bristol-breakers';
  const player = { playerId: 'bristol-2', playerName: 'Dante Vale', teamId, minutes: 25, points: 3, rebounds: 2, assists: 1 };
  const detail = (attempts) => ({ ...player, shooting: { ...newShotLine(), zones: { ...newShotLine().zones, corner: [1, attempts] }, used: attempts, turnovers: 1 } });
  const home = (row) => ({ homeTeamId: teamId, awayTeamId: 'london', homeBoxScore: [row] });
  const away = (row) => ({ awayTeamId: teamId, homeTeamId: 'london', awayBoxScore: [row] });
  const [row] = aggregateSeasonPlayers([home(detail(1)), away(detail(9)), home(player), home({ ...player, minutes: 0 }), { homeTeamId: teamId, topPerformers: [player] }], teamId);
  assert.deepEqual(row.shooting.zones.corner, [2, 10]);
  assert.deepEqual([row.games, row.trackedGames, row.minutes, row.assists, row.shooting.turnovers, row.shooting.used], [3, 2, 75, 3, 2, 10]);
  assert.equal(aggregateSeasonPlayers([home(player)], teamId)[0].shooting, undefined);
});


test('implicit contracts count down, expired players leave, and next-season deals are not decremented', () => {
  const veteran = bristol.roster.find((p) => p.name === 'Ruben Scott');
  const original = projectOffseasonRoster(bristol);
  assert.ok(original.departing.some((p) => p.id === veteran.id));
  assert.equal(original.team.roster.find((p) => p.id === 'bristol-2').contract.yearsRemaining, 1);
  const renewed = renewPlayerContract(bristol, veteran.id);
  assert.equal(renewPlayerContract(renewed, veteran.id), renewed);
  assert.equal(getPlayerContract(renewed.roster.find((p) => p.id === veteran.id), renewed).yearsRemaining, 1);
  const extended = projectOffseasonRoster(renewed).team.roster.find((p) => p.id === veteran.id);
  assert.equal(extended.contract.yearsRemaining, 1);
  assert.equal(extended.nextSeasonContract, undefined);
  assert.equal(renewPlayerContract(bristol, 'bristol-2'), bristol);
});

test('offseason market evaluates the smaller next-season roster and starts a full new term', () => {
  const deal = (yearsRemaining) => ({ annualWage: 42000, yearsRemaining, status: 'Secure' });
  const rebuilding = { ...bristol, roster: bristol.roster.map((p, i) => ({ ...p, contract: deal(i < 7 ? 2 : 1) })) };
  const plan = projectOffseasonRoster(rebuilding);
  assert.equal(plan.shortage, 1);
  assert.equal(plan.departing.length, 3);
  const agent = freeAgents.find((candidate) => signOffseasonFreeAgent(rebuilding, candidate) !== rebuilding);
  assert.ok(agent);
  const signed = signOffseasonFreeAgent(rebuilding, agent);
  const queued = signed.roster.find((p) => p.id === agent.id);
  assert.equal(queued.contract.annualWage, 0);
  assert.ok(queued.nextSeasonContract.yearsRemaining > 0);
  assert.equal(signOffseasonFreeAgent(signed, agent), signed);
  const ready = projectOffseasonRoster(signed);
  assert.equal(ready.shortage, 0);
  assert.deepEqual(ready.team.roster.find((p) => p.id === agent.id).contract, queued.nextSeasonContract);
});


test('emergency cover can fill the offseason minimum without opening the normal wage cap', () => {
  const projected = { ...bristol, roster: bristol.roster.slice(0, 7).map((p) => ({
    ...p, contract: { annualWage: 160000, yearsRemaining: 1, status: 'Secure' },
  })) };
  const prospect = freeAgents.find((p) => p.id === 'fa-6');
  const expensive = freeAgents.find((p) => p.id === 'fa-1');
  assert.equal(canSignFreeAgent(prospect, projected).approved, false);
  assert.equal(canSignFreeAgent(prospect, projected, true).approved, true);
  assert.equal(canSignFreeAgent(expensive, projected, true).approved, false);
  assert.equal(canSignFreeAgent(prospect, { ...projected, roster: [...projected.roster, bristol.roster[8]] }, true).approved, false);
});

test('stock Bristol can let Ruben expire, then bring him back without losing his completed season', () => {
  const veteran = bristol.roster.find((p) => p.name === 'Ruben Scott');
  const rng = createSeededRng(22);
  const play = ({ homeTeamId, awayTeamId }) => simulateGame(get(homeTeamId), get(awayTeamId), { rng });
  const regularResults = seasonFixtures.map(play);
  const standings = calculateStandings(teams, regularResults);
  const playoffResults = [];
  for (let i = 0; i < 3; i++) playoffResults.push(...nextPlayoffStage(standings, playoffResults).map(play));
  const history = createEmptyCareerHistory();
  assert.ok(!availableMarket(history, bristol).some(({ player }) => player.id === veteran.id));
  const next = startNextSeason({ season: 1, history, team: bristol, routine: defaultRoutine, standings, regularResults, playoffResults,
    remainingRegularGames: 0, matchInProgress: false });
  const entry = availableMarket(next.history, next.team).find(({ player }) => player.id === veteran.id);
  assert.equal(entry.departure.kind, 'Expired');
  assert.equal(entry.departure.club, bristol.name);
  assert.equal(entry.player.contract, undefined);
  assert.equal(entry.player.id, veteran.id);
  assert.equal(next.team.roster.length, 9);
  assert.equal(signFromMarket(next.team, next.history, 'fa-1', false), null);
  const signed = signFromMarket(next.team, next.history, veteran.id, false);
  const returned = signed.team.roster.find((p) => p.id === veteran.id);
  assert.equal(returned.contract.yearsRemaining, 1);
  assert.equal(getTeamAnnualWages(signed.team), getTeamAnnualWages(bristol));
  assert.equal(returned.morale, veteran.morale);
  assert.ok(!availableMarket(signed.history, signed.team).some(({ player }) => player.id === veteran.id));
  assert.equal(signFromMarket(signed.team, signed.history, veteran.id, false), null);
  assert.equal(signed.history.resultArchive, next.history.resultArchive);
  assert.ok(next.history.resultArchive[0].managedClubPlayers.league.some((row) => row.playerId === veteran.id && row.minutes > 0));
});

test('release preserves a developed former seed instead of resurrecting the original and allows only one copy', () => {
  const seed = freeAgents.find((candidate) => candidate.id === 'fa-6');
  const developed = { ...seed, overall: 69, developmentProgress: 56, skills: { handle: 82 },
    contract: { annualWage: 65000, yearsRemaining: 1, status: 'Expiring' } };
  const team = { ...bristol, roster: [...bristol.roster, developed] };
  const legacy = createEmptyCareerHistory();
  assert.ok(!availableMarket(legacy, team).some(({ player }) => player.id === developed.id));
  const history = { ...legacy, replacementWageLimit: getTeamAnnualWages(team) };
  const released = releaseToMarket(team, history, developed.id);
  assert.ok(released);
  assert.equal(releaseToMarket(released.team, released.history, developed.id), null);
  assert.equal(releaseToMarket(team, history, 'bristol-1'), null);
  const entries = availableMarket(released.history, released.team).filter(({ player }) => player.id === developed.id);
  assert.equal(entries.length, 1);
  assert.deepEqual(entries[0].departure, { kind: 'Released', club: team.name, clubId: team.id, annualWage: 65000 });
  assert.equal(entries[0].player.nextSeasonContract, undefined);
  assert.deepEqual(entries[0].player.skills, { handle: 82 });
  assert.equal(entries[0].player.overall, 69);
  assert.equal(entries[0].player.developmentProgress, 56);
  const reopened = JSON.parse(JSON.stringify(released.history));
  const returned = signFromMarket(released.team, reopened, developed.id, false);
  assert.equal(returned.team.roster.find((p) => p.id === developed.id).overall, 69);
  assert.equal(returned.team.roster.find((p) => p.id === developed.id).contract.annualWage, 65000);
  assert.equal(availableMarket(returned.history, returned.team).filter(({ player }) => player.id === developed.id).length, 0);
});

test('replacement allowance cannot ratchet up after a high-wage renewal or fund a zero-wage deal', () => {
  const baseline = replacementWageLimit(createEmptyCareerHistory(), bristol);
  const history = { ...createEmptyCareerHistory(), replacementWageLimit: baseline };
  const highWageTeam = { ...bristol, roster: bristol.roster.map((p) => ({
    ...p, contract: { annualWage: 200000, yearsRemaining: 2, status: 'Secure' },
  })) };
  const next = rollMarketForward(history, bristol, highWageTeam, []);
  assert.equal(next.replacementWageLimit, baseline);
  assert.equal(signFromMarket(highWageTeam, next, 'fa-6', false), null);
  const zero = { ...freeAgents[0], contract: { annualWage: 0, yearsRemaining: 0, status: 'Expiring' } };
  assert.ok(createFreeAgentContract(zero, bristol, 0).annualWage > 0);
});

test('an off-season market signing removes the listing, survives save import and starts on opening day', () => {
  const prospect = freeAgents.find((p) => p.id === 'fa-6');
  const team = { ...bristol, roster: bristol.roster.map((p, i) => ({
    ...p, contract: { annualWage: 140000, yearsRemaining: i < 7 ? 2 : 1, status: 'Secure' },
  })) };
  const history = createEmptyCareerHistory();
  const signed = signFromMarket(team, history, prospect.id, true);
  assert.ok(signed);
  assert.ok(!availableMarket(signed.history, signed.team).some(({ player }) => player.id === prospect.id));
  const keyValues = new Map();
  globalThis.window = { localStorage: { setItem: (k, v) => keyValues.set(k, v), getItem: (k) => keyValues.get(k) } };
  try {
    const imported = importLocalSeasonSave(JSON.stringify({
      version: 11, results: [], tactics: {}, selectedTeamId: team.id, selectedTeamState: signed.team, careerHistory: signed.history,
    }));
    assert.equal(imported.selectedTeamState.roster.find((p) => p.id === prospect.id).contract.annualWage, 0);
    assert.deepEqual(imported.careerHistory.freeAgentMarket, signed.history.freeAgentMarket);
    const projected = projectOffseasonRoster(imported.selectedTeamState);
    assert.equal(projected.shortage, 0);
    assert.ok(projected.team.roster.find((p) => p.id === prospect.id).contract.annualWage > 0);
  } finally {
    delete globalThis.window;
  }
});

test('player development cannot increase wages on a signed contract', () => {
  const opening = lockRosterContracts(bristol);
  const developed = { ...opening, roster: opening.roster.map((p) => ({ ...p, overall: p.overall + 3 })) };
  assert.equal(getTeamAnnualWages(developed), getTeamAnnualWages(bristol));
  const afterExpiry = projectOffseasonRoster(developed).team;
  const expired = opening.roster.find((p) => p.name === 'Ruben Scott');
  assert.equal(getTeamAnnualWages(afterExpiry) + expired.contract.annualWage, getTeamAnnualWages(opening));
  assert.equal(lockRosterContracts(opening), opening);
});

function formerBristolVeteran() {
  const player = bristol.roster.find(({ name }) => name === 'Ruben Scott');
  const opening = lockRosterContracts(bristol);
  const projection = projectOffseasonRoster(opening);
  const history = rollMarketForward(createEmptyCareerHistory(), opening, projection.team, projection.departing);
  const entry = availableMarket(history, projection.team).find((entry) => entry.player.id === player.id);
  return { entry, managed: projection.team, history };
}

test('rival bids come from another club and an 18-minute role can win on the same wage', () => {
  const { entry, managed, history } = formerBristolVeteran();
  const { player } = entry;
  const rival = getRivalBid(entry, teams, managed, history, 2);
  assert.ok(rival);
  assert.notEqual(rival.club.id, managed.id);
  assert.equal(rival.annualWage, 61000);
  assert.ok(rival.minutes > BENCH_OFFER_MINUTES && rival.minutes < ROTATION_OFFER_MINUTES);
  assert.equal(decideMarketOffer(managed, history, player.id, teams, 2, false, undefined), null);
  const won = decideMarketOffer(managed, history, player.id, teams, 2, false, ROTATION_OFFER_MINUTES);
  const signed = won.team.roster.find((p) => p.id === player.id);
  assert.equal(signed.contract.annualWage, rival.annualWage);
  assert.equal(signed.plannedMinutes, 18);
  assert.equal(won.history.marketDecisions.at(-1).teamName, managed.name);
  assert.ok(!availableMarket(won.history, won.team).some((agent) => agent.player.id === player.id));
  assert.equal(decideMarketOffer(managed, { ...history, replacementWageLimit: 0 }, player.id, teams, 2, false, ROTATION_OFFER_MINUTES), null);
});

test('an 8-minute bid can lose; the rival signing persists and the same player appears in the opponent box score', () => {
  const { entry, managed, history } = formerBristolVeteran();
  const id = entry.player.id;
  const lost = decideMarketOffer(managed, history, id, teams, 2, false, BENCH_OFFER_MINUTES);
  assert.equal(lost.team, managed);
  const deal = lost.history.rivalSignings[0];
  assert.equal(deal.player.id, id);
  assert.equal(deal.player.contract.annualWage, 61000);
  assert.equal(lost.history.marketDecisions.at(-1).reason, 'Preferred rotation');
  const reopen = JSON.parse(JSON.stringify(lost.history));
  const build = (season) => applyRivalRosters(teams.map((t) => t.id === managed.id ? managed : t), reopen, season, managed.id);
  assert.ok(!build(1).some((t) => t.roster.some((p) => p.id === id)));
  const league = build(2);
  assert.equal(league.flatMap(({ roster }) => roster).filter((p) => p.id === id).length, 1);
  const opponent = league.find(({ id }) => id === deal.teamId);
  const result = simulateGame(managed, opponent, { rng: createSeededRng(22) });
  assert.ok(result.awayBoxScore.find((p) => p.playerId === id).minutes > 0);
  assert.ok(!result.homeBoxScore.some((p) => p.playerId === id));
  assert.ok(!availableMarket(reopen, managed).some((agent) => agent.player.id === id));
  assert.equal(decideMarketOffer(managed, reopen, id, teams, 2, false, ROTATION_OFFER_MINUTES), null);
  const season3 = expireRivalContracts(reopen, teams, 3);
  const returned = availableMarket(season3, managed).find((agent) => agent.player.id === id);
  assert.ok(returned);
  assert.equal(returned.departure.clubId, opponent.id);
  assert.equal(season3.rivalSignings.length, 0);
  assert.notEqual(getRivalBid(returned, teams, managed, season3, 3)?.club.id, opponent.id);
});

test('unanswered offers settle once and off-season rival signings only appear in their first eligible season', () => {
  const { entry, managed, history } = formerBristolVeteran();
  const ignored = clearUnansweredBids(history, managed, teams, 2);
  assert.equal(ignored.marketDecisions[0].reason, 'No counter-offer');
  assert.equal(clearUnansweredBids(ignored, managed, teams, 2), ignored);
  const passed = decideMarketOffer(managed, history, entry.player.id, teams, 2, true, 'Pass');
  assert.equal(passed.history.rivalSignings[0].startsIn, 3);
  const hasRecruit = (season) => applyRivalRosters(teams, passed.history, season, managed.id)
    .filter((club) => club.id !== managed.id)
    .some((club) => club.roster.some((p) => p.id === entry.player.id));
  assert.equal(hasRecruit(2), false);
  // In a real new season the managed slot no longer has the player; omit the old stock roster here too.
  const effective = teams.map((club) => club.id === managed.id ? managed : club);
  assert.equal(applyRivalRosters(effective, passed.history, 3, managed.id).some((club) => club.id !== managed.id && club.roster.some((p) => p.id === entry.player.id)), true);
});

test('every stock club resolves to a unique, local, scalable crest', async () => {
  const paths = teams.map((team) => getTeamLogoPath(team.id));
  assert.equal(new Set(paths).size, teams.length);
  assert.equal(getTeamLogoPath('unknown-club'), null);
  await Promise.all(teams.map(async (team, i) => {
    assert.equal(paths[i], `/team-crests/${team.id}.svg`);
    const svg = await readFile(new URL(`../public${paths[i]}`, import.meta.url), 'utf-8');
    assert.ok(svg.includes(`<title>${team.name} crest</title>`));
    assert.match(svg, /viewBox="0 0 128 128"/);
    assert.doesNotMatch(svg, /<script|<image|<foreignObject/);
  }));
});

test('new stock players have distinct shooting ratings and older players use neutral values', () => {
  const dante = bristol.roster.find(({ id }) => id === 'bristol-2');
  const finn = get('newcastle-knights').roster.find(({ id }) => id === 'newcastle-1');
  assert.equal(dante.overall, finn.overall);
  assert.deepEqual([playerSkills(dante).paint, playerSkills(dante).mid, playerSkills(dante).freeThrow], [68, 83, 88]);
  assert.deepEqual([playerSkills(finn).paint, playerSkills(finn).mid, playerSkills(finn).freeThrow], [81, 78, 82]);
  const savedBefore = playerSkills({ ...dante, skills: undefined });
  assert.deepEqual([savedBefore.paint, savedBefore.mid, savedBefore.freeThrow], [72, 72, 76]);
  const change = { ...savedBefore, paint: 90, mid: 54, freeThrow: 95 };
  assert.deepEqual(['rim','paint','mid','corner','above'].map((zone) => shotRating(change, zone, 4)),
    [savedBefore.finish, 90, 54, savedBefore.corner, savedBefore.above]);
  assert.equal(freeThrowChance(savedBefore, 4), .76);
  assert.equal(freeThrowChance(change, 3), .76);
});

test('adding short-paint and mid-range ability helps its intended shot across seeded games', () => {
  const sample = (key, rating) => {
    const team = { ...bristol, roster: bristol.roster.map((p) => ({ ...p, skills: { ...p.skills, [key]: rating } })) };
    let makes = 0, attempts = 0;
    for (let i = 1; i <= 180; i++) {
      const result = startMatch(team, london, { rng: createSeededRng(Math.imul(i, 2654435761) >>> 0) }).firstHalf;
      for (const row of result.homeBoxScore) { const [m, a] = row.shooting.zones[key]; makes += m; attempts += a; }
    }
    return { makes, attempts };
  };
  for (const zone of ['paint', 'mid']) {
    const low = sample(zone, 54), high = sample(zone, 90);
    assert.ok(low.attempts > 600 && high.attempts > 600);
    assert.ok(high.makes / high.attempts > low.makes / low.attempts + .10, JSON.stringify({ zone, low, high }));
    if (process.env.PRINT_SHOOTING_PROOF) console.log({ zone, low, high });
  }
});

test('individual free throws alter makes without adding trips or changing field goals', () => {
  const makeTeam = (freeThrow) => ({ ...bristol, roster: bristol.roster.map((p) => ({ ...p, skills: { ...p.skills, freeThrow } })) });
  const low = makeTeam(53), high = makeTeam(95);
  let attempts = 0, lowMakes = 0, highMakes = 0;
  for (let i = 1; i <= 180; i++) {
    const seed = Math.imul(i, 2654435761) >>> 0;
    // Engine 5: version 6 reads the scoreboard, so an extra made free throw
    // legitimately changes later possessions; exact isolation only holds here.
    const play = (team) => startMatch(team, london, { rng: createSeededRng(seed), engineVersion: 5 }).firstHalf;
    const x = play(low), y = play(high);
    assert.deepEqual(x.awayBoxScore, y.awayBoxScore);
    for (let j = 0; j < x.homeBoxScore.length; j++) {
      const one = x.homeBoxScore[j].shooting, two = y.homeBoxScore[j].shooting;
      assert.deepEqual(one.zones, two.zones);
      assert.equal(one.ft[1], two.ft[1]);
      lowMakes += one.ft[0]; highMakes += two.ft[0]; attempts += one.ft[1];
    }
  }
  assert.ok(attempts > 700);
  assert.ok((highMakes - lowMakes) / attempts > .25);
  if (process.env.PRINT_SHOOTING_PROOF) console.log({ zone: 'FT', attempts, lowMakes, highMakes });
});

test('old engine-3 paused match resumes byte-for-byte against the original build', () => {
  const neutral = (team) => ({ ...team, roster: team.roster.map((p) => ({ ...p, skills: { ...p.skills, ...neutralShootingRatings } })) });
  const stream = createSeededRng(2026);
  let calls = 0;
  const initial = startMatch(neutral(bristol), neutral(london), { engineVersion: 4, rng: () => { calls++; return stream(); } });
  assert.deepEqual([calls, initial.firstHalf.homeScore, initial.firstHalf.awayScore], [801, 63, 59]);
  const savedV3 = JSON.parse(JSON.stringify({ ...initial, engineVersion: 3, home: { ...initial.home, team: bristol } },
    (key, value) => key === 'quality' ? undefined : value));
  const rng = createSeededRng(2026);
  for (let i = 0; i < calls; i++) rng();
  const finished = finishMatch(savedV3, rng);
  assert.equal(createHash('sha256').update(JSON.stringify(finished)).digest('hex'),
    '25e23c52c28749013bc892422613ecc1021ffb9fb1436e80b2faed4f2e384b0b');
});


test('a one-off practice override survives reload, records manager ownership, and leaves staff in charge of Thursday and future weeks', () => {
  const recurring = planPractice(defaultRoutine, 'tuesday', 'Defense');
  const delegated = setDecisionOwners(recurring, { training: 'staff' });
  const override = overridePractice(delegated, 'tuesday', 'Offense');
  const restored = normaliseRoutine(JSON.parse(JSON.stringify(override)));
  assert.deepEqual(restored, override);
  const prepared = prepareForMatch(bristol, restored, 'Balanced');
  assert.deepEqual(prepared, prepareForMatch(bristol, override, 'Balanced'));
  assert.deepEqual(prepared.routine.completed.map(({ slot, focus, owner }) => [slot, focus, owner]), [
    ['tuesday', 'Offense', 'manager'], ['thursday', 'Balanced', 'staff'],
  ]);
  assert.equal(prepared.routine.overrides, undefined);
  assert.deepEqual(overridePractice(prepared.routine, 'tuesday', 'Defense'), prepared.routine);
  const next = beginNextWeek(prepared.routine);
  assert.equal(resolveTraining(bristol, next, 'Balanced', 'tuesday'), 'Balanced');
  assert.equal(resolveTraining(bristol, setDecisionOwners(next, { training: 'manager' }), 'Balanced', 'tuesday'), 'Defense');
});

test('a one-game lineup override uses the saved manual plan without altering it or permanently reclaiming delegation', () => {
  const delegated = setDecisionOwners(defaultRoutine, { lineup: 'staff' });
  const savedManual = structuredClone(swapped);
  const override = overrideLineup(delegated, true);
  const restored = normaliseRoutine(JSON.parse(JSON.stringify(override)));
  assert.deepEqual(restored, override);
  assert.deepEqual(resolveLineup(bristol, swapped, restored), resolveGameRotation(bristol, swapped));
  assert.notDeepEqual(resolveLineup(bristol, swapped, restored), resolveLineup(bristol, swapped, delegated));
  assert.deepEqual(overrideLineup(restored, false), delegated);
  assert.deepEqual(beginNextWeek(restored), delegated);
  assert.deepEqual(swapped, savedManual);
});

test('taking permanent control clears only that job’s temporary choices, and old routines still restore', () => {
  const both = setDecisionOwners(defaultRoutine, { lineup: 'staff', training: 'staff' });
  const choices = overrideLineup(overridePractice(both, 'thursday', 'Defense'), true);
  assert.deepEqual(setDecisionOwners(choices, { lineup: 'manager' }).overrides, { practice: { thursday: 'Defense' } });
  assert.deepEqual(setDecisionOwners(choices, { training: 'manager' }).overrides, { lineup: true });
  assert.deepEqual(normaliseRoutine({ ...choices, day: MATCH_DAY, overrides: { lineup: 'yes', practice: { thursday: 'Defense' } } }),
    { ...both, day: MATCH_DAY });
  assert.deepEqual(normaliseRoutine(defaultRoutine), defaultRoutine);
});



test('every club can hire a specialist, with real limits against duplicate, unaffordable and unknown hires', () => {
  assert.equal(staffCandidates.length, 10);
  for (const club of teams) {
    const department = hireStaff(club, undefined, 'staff-nia-okafor');
    assert.ok(department, club.name);
    assert.equal(departmentMembers(department).length, 5);
    assert.deepEqual(hireStaff(club, department, 'staff-nia-okafor'), department);
    assert.deepEqual(hireStaff(club, department, 'bad-id'), department);
  }
  const bristolStaff = hireStaff(bristol, undefined, 'staff-nia-okafor');
  assert.deepEqual(hireStaff(bristol, bristolStaff, 'staff-callum-shaw'), bristolStaff);
});

test('attack and defence specialists make distinct decisions; save restore retains appointments and a manager override wins', () => {
  const recruit = (id, club = bristol) => {
    const hired = hireStaff(club, undefined, id);
    return assignStaff(assignStaff(hired, 'training', id), 'lineup', id);
  };
  const attack = { ...defaultRoutine, training: 'staff', lineup: 'staff', department: recruit('staff-nia-okafor') };
  const defence = { ...attack, department: recruit('staff-callum-shaw') };
  const evidence = prepareForMatch(bristol, attack, 'Balanced').routine.completed;
  assert.deepEqual(evidence.map(({ focus, staffName }) => [focus, staffName]), [['Offense', 'Nia Okafor'], ['Offense', 'Nia Okafor']]);
  assert.deepEqual(prepareForMatch(bristol, defence, 'Balanced').routine.completed.map(({ focus }) => focus), ['Defense', 'Defense']);
  assert.equal(resolveTraining(bristol, overridePractice(attack, 'tuesday', 'Conditioning'), 'Balanced', 'tuesday'), 'Conditioning');
  assert.deepEqual(normaliseRoutine(JSON.parse(JSON.stringify(attack))), attack);
  assert.deepEqual(beginNextWeek(attack).department, attack.department);
  const club = { ...bristol, roster: bristol.roster.map((p) => ['bristol-1', 'bristol-6'].includes(p.id)
    ? { ...p, overall: 78, skills: p.id === 'bristol-1' ? { pass: 95, corner: 95, perimeter: 48 } : { pass: 48, corner: 48, perimeter: 95 } } : p) };
  assert.equal(resolveLineup(club, swapped, attack).find(({ playerId }) => playerId === 'bristol-1').isStarter, true);
  assert.equal(resolveLineup(club, swapped, defence).find(({ playerId }) => playerId === 'bristol-6').isStarter, true);
  assert.equal(total(resolveLineup(club, swapped, defence), 'minutes'), 200);
  assert.deepEqual(resolveLineup(club, swapped, overrideLineup(defence, true)), resolveGameRotation(club, swapped));
});

test('advisers cannot be assigned outside their expertise and released coaches return duties to the starter staff', () => {
  const base = hireStaff(london, undefined, 'staff-finn-murray');
  const department = hireStaff(london, base, 'staff-asha-singh');
  assert.deepEqual(assignStaff(department, 'lineup', 'staff-asha-singh'), department);
  assert.deepEqual(assignStaff(department, 'training', 'staff-finn-murray'), department);
  const appointed = assignStaff(department, 'training', 'staff-asha-singh');
  const oneTired = { ...bristol, roster: bristol.roster.map((player, i) => ({ ...player, fatigue: i ? 0 : 36 })) };
  assert.equal(resolveTraining(oneTired, { ...defaultRoutine, training: 'staff', department: appointed }, 'Balanced'), 'Conditioning');
  const reduced = releaseStaff(appointed, 'staff-asha-singh');
  assert.equal(dutyLead(reduced, 'training').member.name, 'Elsie Ward');
  assert.equal(reduced.hires.length, 1);
  assert.match(staffBriefForTeam(departmentMembers(reduced).at(-1), bristol), /corner.*above the break/);
  const old = normaliseRoutine({ ...defaultRoutine, department: { hires: ['bad-id'], training: 'bad-id' } });
  assert.deepEqual(old, defaultRoutine);
});


test('all staff have the same visible rating keys; every role weights a valid subset to 100', () => {
  const keys = staffRatingGroups.flatMap(({ skills }) => Object.keys(skills)).sort();
  assert.equal(keys.length, 15);
  assert.equal(new Set(keys).size, keys.length);
  assert.equal(staffRoles.length, 13);
  for (const role of staffRoles) {
    assert.equal(Object.values(staffRoleProfiles[role].weights).reduce((a, b) => a + b, 0), 100);
    assert.ok(Object.keys(staffRoleProfiles[role].weights).every((key) => keys.includes(key)));
  }
  for (const member of [...departmentMembers(), ...staffCandidates]) {
    const ratings = staffRatings(member);
    assert.deepEqual(Object.keys(ratings).sort(), keys);
    assert.ok(Object.values(ratings).every((value) => Number.isInteger(value) && value >= 0 && value <= 100));
    assert.ok(staffRoles.every((role) => roleFit(member, role).score >= 0 && roleFit(member, role).score <= 100));
  }
});

test('lower listed wage and higher fit can still mean lower interest; a title cannot change role fit', () => {
  const physio = staffCandidates.find(({ id }) => id === 'staff-elin-morgan');
  const scout = staffCandidates.find(({ id }) => id === 'staff-malik-barnes');
  assert.ok(physio.salary < scout.salary);
  assert.equal(roleFit(physio, 'Physio').score, 87);
  assert.equal(roleFit(physio, 'Recruitment Scout').score, 81);
  assert.equal(roleFit(scout, 'Recruitment Scout').score, 73);
  assert.equal(roleInterest(physio, 'Recruitment Scout').level, 'Likely to decline');
  assert.equal(roleInterest(scout, 'Recruitment Scout').level, 'Preferred role');
  const sameSkillsDifferentTitle = { ...physio, role: 'Recruitment Scout' };
  assert.deepEqual(roleFit(physio, 'Recruitment Scout'), roleFit(sameSkillsDifferentTitle, 'Recruitment Scout'));
  assert.equal(roleInterest(sameSkillsDifferentTitle, 'Recruitment Scout').level, 'Preferred role');
});

test('raising medical ability improves physio fit, not recruitment fit or willingness', () => {
  const elin = staffCandidates.find(({ id }) => id === 'staff-elin-morgan');
  const betterMedical = { ...elin, medical: 99 };
  assert.ok(roleFit(betterMedical, 'Physio').score > roleFit(elin, 'Physio').score);
  assert.equal(roleFit(betterMedical, 'Recruitment Scout').score, roleFit(elin, 'Recruitment Scout').score);
  assert.deepEqual(roleInterest(betterMedical, 'Recruitment Scout'), roleInterest(elin, 'Recruitment Scout'));
  const izzy = staffCandidates.find(({ id }) => id === 'staff-izzy-hughes');
  assert.equal(roleInterest(izzy, 'Recruitment Scout').level, 'Open to discussion');
});

const SAVE_KEY = 'hoop-dynasty-manager-save-v1';
const BACKUP_KEY = SAVE_KEY + '-backup';

test('a primary save failure preserves both stored copies and the open career is still exportable', () => {
  const stored = new Map();
  let failure = null;
  globalThis.window = { localStorage: {
    getItem: (key) => stored.get(key) ?? null,
    setItem: (key, value) => {
      if (key === failure) throw new DOMException('Full', 'QuotaExceededError');
      stored.set(key, value);
    },
    removeItem: (key) => { stored.delete(key); },
  } };
  try {
    const save = (team) => saveLocalSeason([], {}, [], team.id, 'Balanced', null, team);
    assert.equal(save(bristol).primary, 'saved');
    assert.equal(save(london).backup, 'updated');
    const old = new Map(stored);
    failure = SAVE_KEY;
    const blocked = save({ ...bristol, name: 'New custom career' });
    assert.equal(blocked.primary, 'failed');
    assert.equal(blocked.backup, 'unchanged');
    assert.deepEqual(old, stored);
    assert.equal(decodeLocalSeasonSave(blocked.encoded).selectedTeamState.name, 'New custom career');
    assert.equal(loadLocalSeasonSave().selectedTeamId, london.id);
    failure = BACKUP_KEY;
    const recent = save(bristol);
    assert.equal(recent.primary, 'saved');
    assert.equal(recent.backup, 'failed');
    assert.equal(stored.get(BACKUP_KEY), old.get(BACKUP_KEY));
    assert.equal(loadLocalSeasonSave().selectedTeamId, bristol.id);
  } finally { delete globalThis.window; }
});

test('storage disabled still returns a usable current snapshot', () => {
  globalThis.window = { get localStorage() { throw new DOMException('Denied', 'SecurityError'); } };
  try {
    const write = saveLocalSeason([], {}, [], bristol.id, 'Balanced', null, bristol);
    assert.equal(write.primary, 'failed');
    assert.equal(write.reason, 'storage unavailable');
    assert.equal(decodeLocalSeasonSave(write.encoded).selectedTeamState.name, bristol.name);
  } finally { delete globalThis.window; }
});

test('crest assets round trip once across club and half-time, including legacy plain JSON files', () => {
  const crest = 'data:image/png;base64,' + 'A'.repeat(2_650_000);
  const mini = 'data:image/webp;base64,' + 'B'.repeat(80_000);
  const custom = { ...bristol, logoUrl: crest, miniLogoUrl: mini };
  const pendingMatch = { fixtureId: 'fixture-1', playoff: false, preparedRoutine: defaultRoutine,
    match: startMatch(custom, london, { rng: createSeededRng(92) }) };
  const legacyRaw = JSON.stringify({ version: 11, results: [], tactics: {}, selectedTeamId: custom.id,
    selectedTeamState: custom, pendingMatch });
  const migrated = decodeLocalSeasonSave(legacyRaw);
  const encoded = encodeLocalSeasonSave(migrated);
  assert.ok(legacyRaw.length > 5 * 1024 * 1024);
  assert.ok(encoded.length < 3 * 1024 * 1024);
  assert.equal(JSON.parse(encoded).crestAssets.length, 2);
  assert.deepEqual(decodeLocalSeasonSave(encoded), migrated);
  assert.equal(decodeLocalSeasonSave(encoded).pendingMatch.match.home.team.logoUrl, crest);
});

test('post-game scoring sources add up to the actual margin for each perspective, including overtime', () => {
  let overtimes = 0;
  for (let seed = 1; seed <= 80; seed++) {
    const match = simulateGame(bristol, london, { rng: createSeededRng(seed) });
    if (match.overtime) overtimes++;
    const report = analyseMatch(match, bristol.id);
    const inverse = analyseMatch(match, london.id);
    assert.equal(report.margin, match.homeScore - match.awayScore);
    assert.equal(report.details.scoring.reduce((sum, row) => sum + row.margin, 0), report.margin);
    assert.equal(report.details.scoring.reduce((sum, row) => sum + row.ourPoints, 0), match.homeScore);
    assert.equal(report.details.scoring.reduce((sum, row) => sum + row.theirPoints, 0), match.awayScore);
    assert.deepEqual(inverse.details.scoring.map((row) => row.margin || 0), report.details.scoring.map((row) => -row.margin || 0));
    assert.equal(Math.sign(report.details.leading.margin), Math.sign(report.margin));
    assert.equal(report.period.includes('decided in overtime'), Boolean(match.overtime));
    assert.equal(analyseMatch(match, 'someone-else').next, null);
  }
  assert.ok(overtimes > 0);
});

function reportFixture(homeOverride = {}, awayOverride = {}) {
  const makeLine = (team, override) => {
    const line = newShotLine();
    Object.assign(line, { used: 80, turnovers: 9, oreb: 5 }, override);
    line.zones = { rim: [12, 22], paint: [4, 8], mid: [8, 16], corner: [3, 9], above: [5, 15], ...override.zones };
    line.ft = override.ft ?? [8, 10];
    const points = 2 * (line.zones.rim[0] + line.zones.paint[0] + line.zones.mid[0])
      + 3 * (line.zones.corner[0] + line.zones.above[0]) + line.ft[0];
    return { playerId: team.roster[0].id, playerName: team.roster[0].name, teamId: team.id,
      teamName: team.name, minutes: 40, points, rebounds: 22 + line.oreb, assists: 0, shooting: line };
  };
  const home = makeLine(bristol, homeOverride);
  const away = makeLine(london, awayOverride);
  return { homeTeamId: bristol.id, awayTeamId: london.id, homeScore: home.points, awayScore: away.points,
    winnerTeamId: home.points >= away.points ? bristol.id : london.id, matchupLabel: 'Fixture',
    summary: '', topPerformers: [home, away], homeBoxScore: [home], awayBoxScore: [away] };
}

test('report suggests an actual supported action only when the recorded evidence clears its threshold', () => {
  const turnover = analyseMatch(reportFixture({ turnovers: 18 }), bristol.id).next;
  assert.equal(turnover.title, 'Try a steadier Lead Creator');
  assert.match(turnover.reason, /18 times in 80 handling chances/);
  const boards = analyseMatch(reportFixture({}, { oreb: 13 }), bristol.id).next;
  assert.match(boards.title, /defensive rebounder/);
  assert.match(boards.reason, /13\/35/);
  const arc = analyseMatch(reportFixture({ zones: { corner: [1, 10], above: [1, 10] } }), bristol.id).next;
  assert.match(arc.title, /perimeter defender/);
  const paint = analyseMatch(reportFixture({ zones: { rim: [5, 22] } }, { zones: { rim: [17, 22] } }), bristol.id).next;
  assert.match(paint.title, /rim protector/);
  const lowSample = analyseMatch(reportFixture({ zones: { corner: [0, 1], above: [0, 1] } }), bristol.id);
  assert.equal(lowSample.next.link, false);
  assert.equal(analyseMatch(reportFixture(), bristol.id).details.leading, null);
});

test('older, partial and non-reconciling box scores get no invented shot breakdown', () => {
  const match = reportFixture({ ft: [4, 6] });
  const legacy = { ...match, homeBoxScore: match.homeBoxScore.map(({ shooting, ...row }) => row) };
  assert.equal(analyseMatch(legacy, bristol.id).details, null);
  assert.equal(analyseMatch({ ...match, awayBoxScore: undefined }, bristol.id).next, null);
  assert.equal(analyseMatch({ ...match, awayScore: match.awayScore + 3 }, bristol.id).details, null);
  assert.equal(analyseMatch({ ...match, firstHalf: { homeScore: 1, awayScore: 1 }, secondHalf: { homeScore: 10, awayScore: 10 } }, bristol.id).period, null);
});

test('staff report lead is selected by employment and skills, not title, and persists in a routine', () => {
  const hired = hireStaff(bristol, undefined, 'staff-elin-morgan');
  assert.equal(resolveReportLead(undefined), null);
  assert.equal(resolveReportLead(undefined, 'staff-mara-owen').name, 'Mara Owen');
  assert.equal(resolveReportLead(hired, null), null);
  assert.equal(resolveReportLead(undefined, 'staff-elin-morgan'), null);
  const routine = { ...defaultRoutine, department: hired, reportLeadId: 'staff-elin-morgan' };
  const restored = normaliseRoutine(JSON.parse(JSON.stringify(routine)));
  assert.deepEqual(restored, routine);
  assert.equal(resolveReportLead(restored.department, restored.reportLeadId).analysis, 77);
  assert.equal(beginNextWeek(restored).reportLeadId, 'staff-elin-morgan');
  assert.equal(normaliseRoutine({ ...routine, department: releaseStaff(hired, routine.reportLeadId) }).reportLeadId, undefined);
  assert.equal(normaliseRoutine({ ...routine, reportLeadId: null }).reportLeadId, null);
});

test('same result gives different staff notes without changing the scoring, and no lead still gets full facts', () => {
  const match = reportFixture({ zones: { corner: [1, 13], above: [1, 13] } });
  const mara = resolveReportLead(undefined, 'staff-mara-owen');
  const finn = reportStaffSnapshot(staffCandidates.find(({ id }) => id === 'staff-finn-murray'));
  const coachResult = { ...match, postgameLead: mara };
  const analystResult = { ...match, postgameLead: finn };
  const onlyFacts = { ...match, postgameLead: null };
  const sameStats = analyseMatch(coachResult, bristol.id);
  assert.deepEqual(analyseMatch(analystResult, bristol.id), sameStats);
  assert.deepEqual(analyseMatch(onlyFacts, bristol.id), sameStats);
  const coachNotes = buildStaffMatchNotes(coachResult, sameStats);
  assert.match(coachNotes.adjustment.title, /perimeter defender/);
  assert.match(coachNotes.followUp, /next few games/);
  assert.equal(coachNotes.interpretation, null);
  const analyticalNotes = buildStaffMatchNotes(analystResult, sameStats);
  assert.match(analyticalNotes.interpretation, /You took more shots, but they shot more accurately/);
  assert.equal(analyticalNotes.adjustment, null);
  assert.equal(buildStaffMatchNotes(onlyFacts, sameStats).interpretation, null);
  assert.equal(buildStaffMatchNotes(onlyFacts, sameStats).adjustment, null);
  assert.equal(buildStaffMatchNotes(match, sameStats).historical, true);
  const legacy = { ...match, homeBoxScore: undefined, postgameLead: finn };
  assert.equal(buildStaffMatchNotes(legacy, analyseMatch(legacy, bristol.id)).interpretation, null);
});

test('a completed report keeps its historical author when the next report lead is changed', () => {
  const result = { ...reportFixture(), postgameLead: resolveReportLead(undefined, 'staff-mara-owen'), staffReviewRules: 1 };
  const changed = { ...defaultRoutine, reportLeadId: null };
  const data = decodeLocalSeasonSave(JSON.stringify({
    version: 11, results: [result], tactics: {}, selectedTeamId: bristol.id, managerRoutine: changed,
  }));
  assert.equal(data.managerRoutine.reportLeadId, null);
  assert.equal(data.results[0].postgameLead.name, 'Mara Owen');
});

test('same 12 of 24 threes can warrant watching or testing a change, depending on expected makes', () => {
  const match = (expected, coverage = 12, attempts = 12) => reportFixture({
    zones: { corner: [2, 12], above: [3, 12] },
  }, {
    zones: { corner: [6, attempts], above: [6, attempts] },
    quality: { corner: { expectedMakes: expected / 2, coveredAttempts: coverage },
      above: { expectedMakes: expected / 2, coveredAttempts: coverage } },
  });
  const capable = { id: 'test', name: 'Test lead', analysis: 80, planning: 80, communication: 80 };
  const report = (fixture, staff = capable) => buildStaffMatchNotes({ ...fixture, postgameLead: staff }, analyseMatch(fixture, bristol.id));
  const hot = match(8);
  const strong = match(11);
  assert.deepEqual(analyseMatch(hot, bristol.id).details.scoring, analyseMatch(strong, bristol.id).details.scoring);
  assert.match(report(hot).shotQuality, /12\/24 threes.*8\.0 makes.*well above/);
  assert.equal(report(hot).adjustment.link, false);
  assert.match(report(strong).shotQuality, /12\/24 threes.*11\.0 makes.*rated those chances highly/);
  assert.match(report(strong).adjustment.title, /perimeter defender/);
  assert.equal(report(strong).adjustment.link, true);
  assert.equal(report(hot, null).shotQuality, null);
  assert.equal(report(hot, { ...capable, analysis: 71 }).shotQuality, null);
  assert.equal(report(strong, { ...capable, planning: 74 }).adjustment, null);
  assert.equal(report(match(8, 11)).shotQuality, null);
  assert.equal(report(match(8, 7, 7)).shotQuality, null);
  assert.equal(report(match(30)).shotQuality, null);
});

test('shot evidence preserves the engine-4 RNG, 80 complete match results and overtime', () => {
  const stripQuality = (key, value) => key === 'quality' ? undefined : value;
  let calls = 0, overtimes = 0;
  const games = Array.from({ length: 80 }, (_, i) => {
    const rng = createSeededRng(i + 1);
    const match = simulateGame(bristol, london, { engineVersion: 4, rng: () => { calls++; return rng(); } });
    const standard = simulateGame(bristol, london, { engineVersion: 4, collectShotQuality: false, rng: createSeededRng(i + 1) });
    assert.equal(JSON.stringify(match, stripQuality), JSON.stringify(standard));
    if (match.overtime) overtimes++;
    for (const row of [...match.homeBoxScore, ...match.awayBoxScore]) {
      for (const zone of ['paint', 'mid', 'corner', 'above']) {
        assert.equal(row.shooting.quality?.[zone]?.coveredAttempts ?? 0, row.shooting.zones[zone][1]);
      }
    }
    return match;
  });
  assert.deepEqual([calls, overtimes], [129846, 2]);
  assert.equal(createHash('sha256').update(JSON.stringify(games, stripQuality)).digest('hex'),
    'b4b69ae8cc5cd87c53b0950738d2987081795cef8606515dd1b75c8fe5a614a4');
});

test('shot coverage survives a paused save while old first halves still give the standard report', () => {
  const seed = 23;
  const lead = { id: 'test', name: 'Test lead', analysis: 80, planning: 80, communication: 80 };
  const direct = simulateGame(bristol, london, { rng: createSeededRng(seed) });
  for (const collectShotQuality of [true, false]) {
    const rng = createSeededRng(seed);
    let calls = 0;
    const watched = () => { calls++; return rng(); };
    const match = startMatch(bristol, london, { rng: watched, collectShotQuality });
    if (!collectShotQuality) delete match.collectShotQuality; // paused in a pre-feature engine-4 save
    const save = decodeLocalSeasonSave(JSON.stringify({ version: 11, selectedTeamId: bristol.id, tactics: {}, results: [],
      rngSeed: seed, rngCalls: calls, pendingMatch: { fixtureId: 'fixture', playoff: false, preparedRoutine: defaultRoutine, match } }));
    const resumed = decodeLocalSeasonSave(encodeLocalSeasonSave(save));
    assert.deepEqual(resumed.pendingMatch.match, JSON.parse(JSON.stringify(match)));
    const fresh = createSeededRng(resumed.rngSeed);
    for (let i = 0; i < resumed.rngCalls; i++) fresh();
    const result = { ...finishMatch(resumed.pendingMatch.match, fresh), postgameLead: lead };
    assert.deepEqual([result.homeScore, result.awayScore], [direct.homeScore, direct.awayScore]);
    const report = analyseMatch(result, bristol.id);
    const completed = decodeLocalSeasonSave(encodeLocalSeasonSave({ ...resumed, pendingMatch: null, results: [result] }));
    assert.deepEqual(completed.results[0].awayBoxScore, result.awayBoxScore);
    assert.equal(report.details.them.expectedThrees !== null, collectShotQuality);
    if (!collectShotQuality) assert.equal(buildStaffMatchNotes(result, report).shotQuality, null);
  }
});

test('live quarters have real future-only coaching changes and correct scores/minutes', () => {
  for (let seed = 1; seed <= 12; seed++) {
    let calls = 0;
    const rng = createSeededRng(seed);
    const draw = () => { calls++; return rng(); };
    const match = startMatch(bristol, london, { tipOffOnly: true, rng: draw });
    let live = startLiveCoaching(match, 'home');
    assert.equal(calls, 0);
    assert.equal(liveTime(live).remaining, 10);
    assert.equal(finishLiveCoaching(match, live), null);
    for (let i = 0; i < 10; i++) live = tickLiveCoaching(match, live, draw);
    assert.equal(liveTime(live).remaining, 0);
    assert.equal(live.periods.length, 1);
    const q1 = structuredClone(live.periods[0]);
    const preview = selectLiveFive(match, live, 'home');
    const substitute = bristol.roster.find((p) => !preview.includes(p.id));
    const five = [substitute.id, ...preview.slice(1)];
    assert.equal(setLiveFive(match, live, Array(5).fill(substitute.id)), live);
    live = setLiveFive(match, live, five);
    live = { ...live, tactics: { ...live.tactics, defensiveStyle: 'Press' } };
    live = tickLiveCoaching(match, live, draw);
    assert.deepEqual(live.periods[0], q1);
    assert.deepEqual(new Set(live.periods[1].homeBoxScore.map((row) => row.playerId)), new Set(five));
    assert.equal(liveTime(live).remaining, 9);
    assert.ok(live.feed.some((line) => line.startsWith('Q2 · 10:00')));
    let steps = 0;
    while (!liveTime(live).finished && steps++ < 80) live = tickLiveCoaching(match, live, draw);
    const result = finishLiveCoaching(match, live);
    assert.ok(result);
    assert.notEqual(result.homeScore, result.awayScore);
    const time = liveTime(live);
    assert.ok(live.periods.length >= 4);
    assert.ok(time.total >= 40);
    for (const side of ['home', 'away']) {
      const rows = result[side + 'BoxScore'];
      assert.equal(total(rows, 'minutes'), time.total * 5);
      assert.equal(total(rows, 'points'), result[side + 'Score']);
      assert.equal(rows.filter((row) => row.isStarter).length, 5);
    }
    assert.ok(analyseMatch(result, bristol.id).details.them.expectedThrees > 0);
  }
});

test('live coaching resumes mid-quarter with exact RNG and keeps manual changes local', () => {
  const match = startMatch(bristol, london, { tipOffOnly: true });
  const seed = 23;
  const rng = createSeededRng(seed);
  let calls = 0, live = startLiveCoaching(match, 'home');
  const draw = () => { calls++; return rng(); };
  for (let i = 0; i < 14; i++) live = tickLiveCoaching(match, live, draw);
  live = setLiveFive(match, { ...live, tactics: { ...live.tactics, pace: 'Slow' } }, selectLiveFive(match, live, 'home'));
  const data = decodeLocalSeasonSave(JSON.stringify({ version: 11, selectedTeamId: bristol.id, tactics: match.home.tactics, results: [],
    rngSeed: seed, rngCalls: calls,
    pendingMatch: { fixtureId: 'fixture', playoff: false, preparedRoutine: defaultRoutine, match, live } }));
  const resumed = decodeLocalSeasonSave(encodeLocalSeasonSave(data));
  assert.deepEqual(resumed.pendingMatch.live, live);
  assert.notEqual(resumed.tactics.pace, resumed.pendingMatch.live.tactics.pace);
  const reRng = createSeededRng(resumed.rngSeed);
  for (let i = 0; i < resumed.rngCalls; i++) reRng();
  assert.deepEqual(tickLiveCoaching(resumed.pendingMatch.match, resumed.pendingMatch.live, reRng), tickLiveCoaching(match, live, draw));
});

test('forty seasons of fixtures, archives and league-wide turnover keep distinct affordable recruits', () => {
  const seed = 1042;
  assert.deepEqual(generateProspectClass(2, seed), generateProspectClass(2, seed));
  assert.notDeepEqual(generateProspectClass(2, seed), generateProspectClass(2, 19));
  let history = createEmptyCareerHistory();
  let club = lockRosterContracts(bristol);
  let department;
  let retires = 0, transitions = 0, signed = 0, rivalRetirements = 0, rivalSignings = 0;
  const generated = new Set();
  const rng = createSeededRng(seed);
  for (let year = 1; year <= 40; year++) {
    const league = applyRivalRosters(teams.map((team) => team.id === club.id ? club : team), history, year, club.id);
    const ids = league.flatMap((team) => team.roster.map((player) => player.id));
    assert.equal(new Set(ids).size, ids.length);
    assert.ok(league.every((team) => team.roster.length >= 8 && team.roster.length <= 14));
    assert.ok(league.filter((team) => team.id !== club.id).every((team) => new Set(team.roster.map(({ position }) => position)).size === 5));
    const play = ({ homeTeamId, awayTeamId }) => simulateGame(league.find(({ id }) => id === homeTeamId),
      league.find(({ id }) => id === awayTeamId), { rng, collectShotQuality: [homeTeamId, awayTeamId].includes(club.id) });
    const regularResults = seasonFixtures.map(play);
    const standings = calculateStandings(league, regularResults);
    const playoffResults = [];
    for (let i = 0; i < 3; i++) playoffResults.push(...nextPlayoffStage(standings, playoffResults).map(play));
    assert.deepEqual([regularResults.length, playoffResults.length], [132, 7]);
    history = prepareProspectMarket(history, club, year + 1, seed);
    assert.equal(prepareProspectMarket(history, club, year + 1, seed), history);
    const intake = availableMarket(history, club).filter(({ intakeSeason }) => intakeSeason === year + 1);
    assert.equal(intake.length, 10);
    assert.equal(new Set(intake.map(({ player }) => player.position)).size, 5);
    for (const { player } of intake) { assert.equal(generated.has(player.id), false); generated.add(player.id); }
    club = renewPlayerContract(club, 'bristol-9');
    for (const player of [...club.roster].sort((a,b) => b.overall - a.overall).slice(0, 4)) club = renewPlayerContract(club, player.id);
    for (const { player } of intake) {
      if (projectOffseasonRoster(club).shortage === 0) break;
      const result = signFromMarket(club, history, player.id, true);
      if (!result) continue;
      club = result.team; history = result.history; signed++;
    }
    const projection = projectOffseasonRoster(club);
    assert.equal(projection.shortage, 0);
    assert.equal(new Set(projection.team.roster.map(({ id }) => id)).size, projection.team.roster.length);
    const next = startNextSeason({ season: year, team: club, routine: { ...defaultRoutine, department },
      standings, regularResults, playoffResults, history, remainingRegularGames: 0, matchInProgress: false, talentSeed: seed, clubs: teams });
    assert.equal(next.season, year + 1);
    department = next.routine.department;
    retires += next.retiredPlayerNames.length;
    transitions = next.history.retiredPlayers?.filter(({ staffRole }) => staffRole).length ?? 0;
    assert.ok(candidatesForDepartment(department).some(({ id }) => id === `staff-intake-${year + 1}-0`));
    history = next.history;
    rivalRetirements += history.rivalRollover.retired;
    rivalSignings += history.rivalRollover.signings;
    assert.equal(Object.keys(history.rivalRosters).length, teams.length - 1);
    club = next.team;
    assert.equal(history.resultArchive.length, year);
    assert.ok(projection.retiring.every(({ id }) => !availableMarket(history, club).some(({ player }) => player.id === id)));
    assert.ok(availableMarket(history, club).length < 220);
    if (year % 10 === 0) {
      const save = decodeLocalSeasonSave(JSON.stringify({ version: 12, selectedTeamId: club.id, selectedTeamState: club, tactics: {},
        results: [], currentSeason: year + 1, careerHistory: history, managerRoutine: { ...defaultRoutine, department } }));
      const encoded = encodeLocalSeasonSave(save);
      assert.ok(Buffer.byteLength(encoded, "utf8") < 2 * 1024 * 1024);
      assert.deepEqual(decodeLocalSeasonSave(encoded), save);
      department = save.managerRoutine.department; history = save.careerHistory; club = save.selectedTeamState;
    }
  }
  assert.ok(retires > 0 && transitions > 0 && signed > 0, JSON.stringify({ retires, transitions, signed }));
  assert.ok(rivalRetirements > 30 && rivalSignings > 50, JSON.stringify({ rivalRetirements, rivalSignings }));
  assert.equal(generated.size, 400);
});

test('a retiring player with aptitude reaches the staff market and can take a duty without remaining on the player market', () => {
  const players = Array.from({ length: 80 }, (_, i) => ({ ...bristol.roster[0], id: `fixture-alumnus-${i}`, age: 45, archetype: 'Veteran Leader' }));
  const outgoing = players.find((p) => {
    const { teaching, spottingTalent } = staffAptitude(p);
    return teaching >= 72 && teaching > spottingTalent;
  });
  const club = lockRosterContracts({ ...bristol, roster: [...bristol.roster, outgoing] });
  assert.ok(playerRetiresThisOffseason(outgoing));
  assert.equal(renewPlayerContract(club, outgoing.id), club);
  const projected = projectOffseasonRoster(club);
  assert.ok(projected.retiring.includes(club.roster.at(-1)));
  assert.equal(projected.team.roster.some(({ id }) => id === outgoing.id), false);
  const { department, alumni } = advanceStaffPipeline(undefined, projected.retiring, 2, 9183);
  const former = alumni.find(({ formerPlayerId }) => formerPlayerId === outgoing.id);
  assert.equal(former.role, 'Assistant Coach');
  const hired = assignStaff(hireStaff(bristol, department, former.id), 'lineup', former.id);
  assert.equal(dutyLead(hired, 'lineup').member.id, former.id);
  const valid = normaliseRoutine(JSON.parse(JSON.stringify({ ...defaultRoutine, department: hired })));
  assert.equal(dutyLead(valid.department, 'lineup').member.id, former.id);
  let advanced = valid.department;
  let retiredStaff;
  for (let season = 3; season <= 24; season++) {
    const next = advanceStaffPipeline(advanced, [], season, 9183);
    retiredStaff = next.retiredStaff;
    advanced = next.department;
  }
  assert.ok(retiredStaff.includes(former.name));
  assert.equal(dutyLead(advanced, 'lineup').member.id, 'staff-mara-owen');
});

test('basket-by-basket presentation reconciles home and away points independently', () => {
  const sample = { fromHome: 50, fromAway: 47, events: [
    { line: 'home makes a three', side: 'home', points: 3 },
    { line: 'away makes a two', side: 'away', points: 2 },
    { line: 'turnover' },
  ] };
  assert.deepEqual([0,1,2,3].map((count) => revealedScore(sample, count)), [
    { home: 50, away: 47 }, { home: 53, away: 47 }, { home: 53, away: 49 }, { home: 53, away: 49 },
  ]);
  const match = startMatch(bristol, london, { tipOffOnly: true });
  const rng = createSeededRng(154);
  let live = startLiveCoaching(match, 'home');
  while (!liveTime(live).finished) {
    live = tickLiveCoaching(match, live, rng);
    const { home, away } = liveTime(live);
    assert.deepEqual(revealedScore(live.lastMinute, live.lastMinute.events.length), { home, away });
  }
  const completed = finishLiveCoaching(match, live);
  assert.equal(completed.liveReplay.lines.at(-1), live.feed.at(-1));
  const summaryOnly = discardOlderLiveReplay(completed);
  assert.equal(summaryOnly.liveReplay, undefined);
  assert.deepEqual(summaryOnly.playByPlay, completed.playByPlay);
  const save = decodeLocalSeasonSave(JSON.stringify({ version: 11, selectedTeamId: bristol.id, tactics: {}, results: [completed] }));
  assert.deepEqual(decodeLocalSeasonSave(encodeLocalSeasonSave(save)).results[0].liveReplay, completed.liveReplay);
});

test('coaching edits produce only applied markers at the next live boundary', () => {
  const match = startMatch(bristol, london, { tipOffOnly: true });
  const rng = createSeededRng(23);
  const live = tickLiveCoaching(match, startLiveCoaching(match, 'home'), rng);
  const five = selectLiveFive(match, live, 'home');
  const sub = bristol.roster.find(({ id }) => !five.includes(id) && !live.appliedPlan.five.includes(id));
  const paused = setLiveFive(match, { ...live, tactics: { ...live.tactics, defensiveStyle: 'Press' } }, [sub.id, ...five.slice(1)]);
  assert.deepEqual(paused.feed, live.feed);
  const next = tickLiveCoaching(match, paused, rng);
  assert.ok(next.lastMinute.events.some(({ line }) => line.startsWith('Q1 · 9:00 · Coaching change:') && line.includes(sub.name)));
  assert.ok(next.lastMinute.events.some(({ line }) => line.includes('Defence switched to Press')));
  const following = tickLiveCoaching(match, next, rng);
  assert.ok(following.lastMinute.events.every(({ line }) => !line.includes('Coaching change:')));
});

test('the guided prospect decision shifts real opener minutes once and survives save/load', () => {
  const fixture = openingFixture(seasonFixtures, bristol.id);
  const opening = createDefaultRotation(bristol);
  const move = suggestedProspectMove(bristol, opening);
  assert.ok(move);
  const week = { fixtureId: fixture.id, choice: 'prospect', move };
  const encoded = JSON.stringify({ version: 12, selectedTeamId: bristol.id, tactics: {}, results: [],
    careerHistory: { ...createEmptyCareerHistory(), firstWeek: week } });
  const restored = decodeLocalSeasonSave(encoded).careerHistory.firstWeek;
  assert.deepEqual(restored, week);
  const modified = lineupForOpeningChoice(bristol, opening, fixture.id, restored);
  const read = (p, id) => p.find((row) => row.playerId === id).minutes;
  assert.equal(read(modified, move.playerId) - read(opening, move.playerId), 6);
  assert.equal(read(opening, move.fromId) - read(modified, move.fromId), 6);
  assert.equal(total(modified, 'minutes'), 200);
  assert.equal(lineupForOpeningChoice(bristol, opening, 'different-game', restored), opening);
  const injured = { ...bristol, roster: bristol.roster.map((p) => p.id === move.playerId ? { ...p, injury: { severity: 'Minor' } } : p) };
  assert.equal(lineupForOpeningChoice(injured, opening, fixture.id, restored), opening);
  const game = simulateGame(london, bristol, { awayRotation: modified, rng: createSeededRng(74) });
  assert.equal(openingDecisionRead(game, bristol.id, week).player.minutes, game.awayBoxScore.find((p) => p.playerId === move.playerId).minutes);
  assert.equal(openingDecisionRead(game, bristol.id, week).ours, game.awayScore);
});

test('opener delegation and keeping your plan do not change the weekly decision owner', () => {
  const fixture = openingFixture(seasonFixtures, bristol.id);
  const routine = setDecisionOwners(defaultRoutine, { lineup: 'staff' });
  const userPlan = createDefaultRotation(bristol);
  const baseline = resolveLineup(bristol, userPlan, routine);
  assert.deepEqual(lineupForOpeningChoice(bristol, baseline, fixture.id, { fixtureId: fixture.id, choice: 'manager' }, undefined, userPlan), userPlan);
  assert.deepEqual(lineupForOpeningChoice(bristol, userPlan, fixture.id, { fixtureId: fixture.id, choice: 'staff' }), baseline);
  assert.equal(lineupForOpeningChoice(bristol, baseline, fixture.id, { fixtureId: fixture.id, choice: 'skip' }), baseline);
  assert.equal(routine.lineup, 'staff');
});

test('GM profile sources current appearances from the correct completed box score', () => {
  const dante = bristol.roster.find(({ id }) => id === 'bristol-2');
  const current = simulateGame(london, bristol, { rng: createSeededRng(723) });
  const lines = profileGameLog([current], bristol, dante.id, new Map([[london.id, london.name]]));
  const expected = current.awayBoxScore.find(({ playerId }) => playerId === dante.id);
  assert.equal(lines.length, 1);
  assert.deepEqual(lines[0], { key: 0, opponent: london.name, venue: 'Away', won: current.winnerTeamId === bristol.id,
    clubScore: current.awayScore, opponentScore: current.homeScore, line: expected });
  const league = profileSeasonLine(dante.id, bristol.id, 2, 2, 'league', [current], []);
  assert.equal(league.games, 1);
  assert.equal(league.points, expected.points);
  assert.equal(league.minutes, expected.minutes);
  assert.deepEqual(league.shooting, expected.shooting);
  assert.equal(profileSeasonLine(dante.id, bristol.id, 2, 2, 'playoffs', [], []), undefined);
  assert.deepEqual(profileGameLog([{ ...current, awayBoxScore: undefined, topPerformers: [expected] }], bristol, dante.id, new Map()), []);
  assert.deepEqual(profileGameLog([{ ...current, awayBoxScore: [{ ...expected, minutes: 0 }] }], bristol, dante.id, new Map()), []);
});

test('GM profile separates archived competitions and leaves absent historical evidence unknown', () => {
  const current = simulateGame(bristol, london, { rng: createSeededRng(825) });
  const danteId = 'bristol-2';
  const box = current.homeBoxScore.find(({ playerId }) => playerId === danteId);
  const untracked = { ...current, homeBoxScore: [{ ...box, shooting: undefined }] };
  const league = aggregateSeasonPlayers([current, untracked], bristol.id);
  const playoffs = aggregateSeasonPlayers([current], bristol.id);
  const archive = [
    { seasonNumber: 1, regularSeasonResults: [untracked] },
    { seasonNumber: 2, managedClubPlayers: { league, playoffs } },
  ];
  const historical = profileSeasonLine(danteId, bristol.id, 2, 3, 'league', [], archive);
  assert.equal(historical.games, 2);
  assert.equal(historical.trackedGames, 1);
  assert.deepEqual(historical.shooting, box.shooting);
  assert.equal(profileSeasonLine(danteId, bristol.id, 2, 3, 'playoffs', [], archive).games, 1);
  assert.equal(profileSeasonLine(danteId, bristol.id, 1, 3, 'league', [], archive), undefined);
  assert.equal(profileSeasonLine(danteId, london.id, 2, 3, 'league', [], archive), undefined);
});

test('court depth gives deterministic spots and favours higher-rated locations inside the same zone', () => {
  const dante = bristol.roster.find(({ id }) => id === 'bristol-2');
  const ratings = spotRatings(dante, playerSkills(dante));
  assert.equal(Object.keys(ratings).length, 18);
  assert.deepEqual(ratings, spotRatings(JSON.parse(JSON.stringify(dante)), playerSkills(dante)));
  assert.ok(Object.values(ratings).every((value) => value >= 25 && value <= 99));
  const spots = courtBands.flatMap((band) => [...band.spots]);
  assert.equal(new Set(spots.map(({ id }) => id)).size, 18);
  const strongLeft = { ...ratings, threeLeftCorner: 95, threeRightCorner: 55 };
  const mirrored = { ...ratings, threeLeftCorner: 55, threeRightCorner: 95 };
  const picks = (values) => Array.from({ length: 1000 }, (_, i) => chooseCourtSpot('corner', values, i / 1000));
  const leftCount = (values) => picks(values).filter(({ id }) => id === 'threeLeftCorner').length;
  assert.ok(leftCount(strongLeft) > 800 && leftCount(mirrored) < 200);
  assert.ok(picks(strongLeft).every(({ zone }) => zone === 'corner'));
});

test('weak-hand gaps raise preference and a better press can force the weaker hand', () => {
  const dante = bristol.roster.find(({ id }) => id === 'bristol-2');
  const finn = get('newcastle-knights').roster.find(({ id }) => id === 'newcastle-1');
  const hands = handSkills(dante, playerSkills(dante).handle);
  assert.deepEqual(hands, { left: 46, right: 72, dominant: 'right' });
  assert.equal(handSkills(finn, playerSkills(finn).handle).dominant, 'left');
  const balanced = { left: 72, right: 72, dominant: 'right' };
  assert.equal(preferredHandShare(hands), .89);
  assert.equal(preferredHandShare(balanced), .5);
  assert.equal(dribbleDecision(hands, 90, 'Man-to-Man', .7).hand, 'right');
  const press = dribbleDecision(hands, 90, 'Press', .7);
  assert.equal(press.hand, 'left');
  assert.equal(press.forcedWeak, true);
  assert.equal(press.rating, 46);
  assert.ok(press.predictabilityCost > 0);
  assert.equal(dribbleDecision(balanced, 90, 'Press', .7).predictabilityCost, 0);
});

test('engine 5 uses location reads in live play and resumes its own results deterministically', () => {
  const match = startMatch(bristol, london, { rng: createSeededRng(9881), engineVersion: 5 });
  assert.equal(match.engineVersion, 5);
  const restored = JSON.parse(JSON.stringify(match));
  assert.deepEqual(finishMatch(restored, createSeededRng(997)), finishMatch(match, createSeededRng(997)));
  for (const version of [4, 5]) {
    const events = [];
    const result = playPossessionPeriod(match.home, match.away, createSeededRng(27331), false, version, true, {
      possessionsPerSide: 40,
      observe: (text) => events.push(text),
    });
    assert.equal(total(result.homeBoxScore, 'points'), result.homeScore);
    assert.equal(total(result.awayBoxScore, 'points'), result.awayScore);
    assert.equal(events.some((text) => /scores [23] from |misses from /.test(text)), version === 5);
  }
});

test('pass context and defender role change which specialist attributes apply', () => {
  assert.deepEqual([passType('above', true), passType('rim', false), passType('corner', false), passType('paint', true)],
    ['longPass', 'bouncePass', 'shortPass', 'bouncePass']);
  const player = bristol.roster[0];
  const base = playerSkills(player);
  const ratings = detailedSkills(player, base);
  assert.equal(Object.keys(ratings).length, 13);
  assert.ok(Object.values(ratings).every((value) => value >= 25 && value <= 99));
  const rim = courtBands[0].spots[1];
  const post = courtBands[1].spots[0];
  const jumper = courtBands[2].spots[1];
  assert.ok(detailedShotContest(rim, { ...ratings, blocking: 95 }, base) > detailedShotContest(rim, { ...ratings, blocking: 55 }, base));
  assert.equal(detailedShotContest(jumper, { ...ratings, blocking: 95 }, base), detailedShotContest(jumper, { ...ratings, blocking: 55 }, base));
  assert.ok(detailedShotContest(post, { ...ratings, postDefence: 95 }, base) > detailedShotContest(post, { ...ratings, postDefence: 55 }, base));
  assert.equal(detailedShotContest(rim, { ...ratings, postDefence: 95 }, base), detailedShotContest(rim, { ...ratings, postDefence: 55 }, base));
});

test('pressing in engine 5 produces forced-hand turnovers without changing old engine behaviour', () => {
  const match = startMatch(bristol, london, { tipOffOnly: true });
  const defence = { ...match.away, tactics: { ...match.away.tactics, defensiveStyle: 'Press' } };
  const measure = (version, side) => {
    let forcedHands = 0, blocks = 0, steals = 0;
    for (let seed = 1; seed <= 20; seed++) {
      playPossessionPeriod(match.home, side, createSeededRng(seed), false, version, true, {
        possessionsPerSide: 40,
        observe: (line) => {
          if (line.includes('press sends them')) forcedHands++;
          if (line.includes(' blocks ')) blocks++;
          if (line.includes(' steals it from ')) steals++;
        },
      });
    }
    return { forcedHands, blocks, steals };
  };
  const normal = measure(5, { ...defence, tactics: { ...defence.tactics, defensiveStyle: 'Man-to-Man' } });
  const press = measure(5, defence);
  const old = measure(4, defence);
  assert.equal(normal.forcedHands, 0);
  assert.ok(press.forcedHands > 0 && press.blocks > 0 && press.steals > 0);
  assert.deepEqual(old, { forcedHands: 0, blocks: 0, steals: 0 });
});

test('the compact GM sheet shows 25 unique ratings from the existing engine and no duplicate rollups', () => {
  const keys = profileAttributeGroups.flatMap(({ keys }) => keys);
  assert.deepEqual(profileAttributeGroups.map(({ keys }) => keys.length), [6, 5, 8, 6]);
  assert.equal(new Set(keys).size, 25);
  assert.ok(!keys.includes('handle') && !keys.includes('pass'));
  const dante = bristol.roster.find(({ id }) => id === 'bristol-2');
  const base = playerSkills(dante);
  const detail = detailedSkills(dante, base);
  const displayed = coreProfileRatings(dante, base);
  for (const key of keys) {
    assert.ok(profileAttributeLabels[key]);
    assert.equal(displayed[key], key === 'leftHandle' ? 46 : key === 'rightHandle' ? 72 : base[key] ?? detail[key]);
  }
  for (const lens of ratingLenses) assert.ok(roleKeys(lens, 'Corner Spacer').every((key) => keys.includes(key)));
  assert.deepEqual(roleKeys('Current role', 'Corner Spacer'), roleKeys('Corner Spacer', 'Automatic'));
  assert.deepEqual(roleKeys('Current role', 'Automatic'), []);
  assert.deepEqual(roleKeys('All ratings', 'Lead Creator'), []);
  assert.ok(roleKeys('Lead Creator', 'Corner Spacer').includes('leftHandle'));
  assert.ok(!roleKeys('Lead Creator', 'Corner Spacer').includes('corner'));
});

test('impact adds actual assisted points and resolves a loss once, on the next opposing trip', () => {
  const first = impactCollector();
  first.record('home', { points: 3, assister: 'h1' });
  first.record('away', { points: 0, loss: { playerId: 'a4', kind: 'miss' } });
  const next = impactCollector(JSON.parse(JSON.stringify(first.pending)));
  next.record('home', { points: 2, assister: 'h1' });
  next.record('away', { points: 0, loss: { playerId: 'a3', kind: 'turnover' } });
  next.record('home', { points: 0 });
  next.record('away', { points: 2 }); // The zero-point reply closed a3's loss.
  next.record('home', { points: 0, loss: { playerId: 'h2', kind: 'turnover' } });
  next.record('away', { points: 3, assister: 'a2' });
  next.record('home', { points: 2 }); // No cost for a miss the offence recovered before this make.
  next.record('away', { points: 3 });
  assert.deepEqual(mergeImpact(first.ledger, next.ledger), {
    home: [['h1', 5, 0, 0], ['h2', 0, 3, 0]],
    away: [['a4', 0, 0, 2], ['a2', 3, 0, 0]],
  });
});

test('managed impact is pure evidence across Quick Sim, half-time saves and overtime', () => {
  let overtimeSeen = false;
  for (let seed = 0; seed <= 35; seed++) {
    const make = (collectImpact) => {
      let calls = 0;
      const stream = seed ? createSeededRng(seed) : () => .5;
      const rng = () => { calls++; return stream(); };
      const opponent = seed ? london : { ...bristol, id: london.id };
      const half = startMatch(bristol, opponent, { collectImpact, rng, ...(seed ? {} : { awayPreparation: { attack: 3, defence: 0 } }) });
      const restored = JSON.parse(JSON.stringify(half));
      const result = finishMatch(restored, rng);
      return { result, calls };
    };
    const { result, calls } = make(true);
    const { playerImpact: impact, ...untouched } = result;
    assert.deepEqual({ result: untouched, calls }, make(false));
    overtimeSeen ||= Boolean(result.overtime);
    for (const side of ['home', 'away']) {
      const box = side === 'home' ? result.homeBoxScore : result.awayBoxScore;
      const otherScore = side === 'home' ? result.awayScore : result.homeScore;
      let costs = 0;
      for (const line of box) {
        const [, fromAssists, turnovers, misses] = impact[side].find(([id]) => id === line.playerId) ?? [null, 0, 0, 0];
        assert.ok(fromAssists >= line.assists * 2 && fromAssists <= line.assists * 3);
        assert.ok(turnovers <= 3 * line.shooting.turnovers);
        costs += turnovers + misses;
      }
      assert.ok(costs <= otherScore);
    }
  }
  assert.ok(overtimeSeen);
});

test('player impact reports mixed coverage without calling old games zero', () => {
  const rng = () => createSeededRng(43);
  const plain = simulateGame(bristol, london, { rng: rng() });
  const tracked = simulateGame(bristol, london, { rng: rng(), collectImpact: true });
  const id = tracked.homeBoxScore[0].playerId;
  const prior = playerImpact([plain], bristol.id, id);
  const result = playerImpact([tracked, plain], bristol.id, id);
  assert.deepEqual([prior.appearances, prior.tracked], [1, 0]);
  assert.deepEqual([result.appearances, result.tracked], [2, 1]);
  const box = tracked.homeBoxScore[0];
  assert.equal(result.points, box.points);
  assert.equal(result.minutes, box.minutes);
  assert.equal(result.net, result.points + result.assisted - result.turnovers - result.misses);
});

test('live impact survives next-minute carry and reload without changing the simulation', () => {
  const run = (collectImpact, restore) => {
    const match = startMatch(bristol, london, { tipOffOnly: true, collectImpact });
    const rng = createSeededRng(23);
    let live = startLiveCoaching(match, 'home');
    let carried = false;
    while (!liveTime(live).finished) {
      live = tickLiveCoaching(match, live, rng);
      if (liveTime(live).remaining && live.periods.at(-1).nextImpactLoss) {
        carried = true;
        if (restore) {
          const save = decodeLocalSeasonSave(JSON.stringify({ version: 11, selectedTeamId: bristol.id, tactics: {}, results: [],
            pendingMatch: { fixtureId: 'fixture-1', playoff: false, match, preparedRoutine: defaultRoutine, live } }));
          assert.ok(save.pendingMatch?.live);
          live = save.pendingMatch.live;
        }
      }
    }
    return { completed: finishLiveCoaching(match, live), carried };
  };
  const direct = run(true, false);
  const restored = run(true, true);
  assert.deepEqual(restored, direct);
  assert.equal(restored.carried, true);
  const { playerImpact: impact, ...untracked } = direct.completed;
  assert.deepEqual(untracked, run(false, false).completed);
  assert.ok(impact.home.length && impact.away.length);
});

test('exact spots reconcile with broad corners while historical or synthetic shots remain uncovered', () => {
  const leftHalf = newShotLine(true);
  const rightHalf = newShotLine(true);
  const old = newShotLine();
  for (let i = 0; i < 5; i++) recordShotSpot(leftHalf, 'threeLeftCorner', i < 2);
  for (let i = 0; i < 6; i++) recordShotSpot(rightHalf, 'threeRightCorner', i < 3);
  leftHalf.zones.corner = [2, 5]; rightHalf.zones.corner = [3, 6];
  old.zones.corner = [1, 2];
  const both = mergeShotLines(leftHalf, rightHalf);
  assert.deepEqual(both.zones.corner, [5, 11]);
  assert.deepEqual(both.spots, { threeLeftCorner: [2, 5], threeRightCorner: [3, 6] });
  const mixed = shotChartData(mergeShotLines(old, both));
  assert.equal(mixed.covered, 11);
  assert.equal(mixed.broadAttempts, 13);
  assert.equal(shotChartData(old), undefined);
  assert.equal(shotChartData(newShotLine(true)).covered, 0);
});

test('exact shots track every real attempt including blocks without changing results or RNG', () => {
  let sawBlock = false;
  const bySpot = new Map(courtBands.flatMap((band) => [...band.spots]).map(({ id, zone }) => [id, zone]));
  for (let seed = 1; seed <= 30; seed++) {
    const match = startMatch(bristol, london, { tipOffOnly: true });
    const run = (tracked) => {
      let calls = 0;
      const events = [];
      const stream = createSeededRng(seed);
      const result = playPossessionPeriod(match.home, match.away, () => { calls++; return stream(); }, false, 5, true,
        { possessionsPerSide: 40, observe: (text) => events.push(text) }, undefined, tracked);
      return { result, calls, events };
    };
    const tracked = run(true);
    const old = run(false);
    sawBlock ||= tracked.events.some((event) => event.includes(' blocks '));
    for (const row of [...tracked.result.homeBoxScore, ...tracked.result.awayBoxScore]) {
      for (const [zone, [makes, tries]] of Object.entries(row.shooting.zones)) {
        const spots = Object.entries(row.shooting.spots).filter(([id]) => bySpot.get(id) === zone).map(([, counts]) => counts);
        assert.equal(spots.reduce((sum, value) => sum + value[0], 0), makes);
        assert.equal(spots.reduce((sum, value) => sum + value[1], 0), tries);
      }
      delete row.shooting.spots;
    }
    assert.deepEqual(tracked, old);
  }
  assert.ok(sawBlock);
});

test('featured plays measurably change shot distribution while no play stays unchanged', () => {
  function rates(setPlay) {
    let fga = 0, corner = 0, close = 0;
    for (let seed = 1; seed <= 35; seed++) {
      const match = simulateGame(bristol, london, { rng: createSeededRng(seed), enablePlaybook: true,
        homeTactics: { pace: 'Balanced', offensiveFocus: 'Balanced', defensiveStyle: 'Man-to-Man',
          reboundingFocus: 'Balanced', usageFocus: 'Balanced', ...(setPlay ? { setPlay } : {}) } });
      for (const row of match.homeBoxScore) {
        fga += Object.values(row.shooting.zones).reduce((sum, [, attempts]) => sum + attempts, 0);
        corner += row.shooting.zones.corner[1];
        close += row.shooting.zones.rim[1] + row.shooting.zones.paint[1];
      }
    }
    return { corner: corner / fga, close: close / fga };
  }
  const neutral = rates();
  assert.ok(rates('Corner Kickout').corner > neutral.corner + .10);
  assert.ok(rates('High Pick-and-Roll').close > neutral.close + .10);
});

test('a live set play applies from the next tick and exact spots persist in its completed box', () => {
  const match = startMatch(bristol, london, { tipOffOnly: true, enablePlaybook: true, collectSpots: true });
  const rng = createSeededRng(609);
  let live = tickLiveCoaching(match, startLiveCoaching(match, 'home'), rng);
  const firstMinute = JSON.stringify(live.lastMinute);
  live = { ...live, tactics: { ...live.tactics, setPlay: 'Corner Kickout' } };
  assert.equal(JSON.stringify(live.lastMinute), firstMinute);
  live = tickLiveCoaching(match, live, rng);
  assert.ok(live.lastMinute.events.some(({ line }) => line.includes('Set play switched to Corner Kickout')));
  while (!liveTime(live).finished) live = tickLiveCoaching(match, live, rng);
  const finished = finishLiveCoaching(match, live);
  const save = decodeLocalSeasonSave(JSON.stringify({ version: 11, results: [finished], selectedTeamId: bristol.id, tactics: {} }));
  for (const side of ['home', 'away']) for (const row of save.results[0][side + 'BoxScore']) {
    const chart = shotChartData(row.shooting);
    assert.equal(chart.covered, chart.broadAttempts);
  }
});

test('playbook tracking reconciles possession outcomes without touching match results or RNG', () => {
  let overtime = 0;
  for (let seed = 0; seed <= 24; seed++) {
    const run = (collectPlaybook) => {
      const gameRng = seed ? createSeededRng(seed) : () => .5;
      let calls = 0;
      const match = startMatch(bristol, seed ? london : { ...bristol, id: london.id }, {
        collectPlaybook, collectSpots: true, collectImpact: true,
        ...(seed ? { homeTactics: { pace: 'Fast', offensiveFocus: 'Transition', defensiveStyle: 'Man-to-Man',
          reboundingFocus: 'Balanced', usageFocus: 'Balanced', setPlay: 'Corner Kickout' } } : { awayPreparation: { attack: 3, defence: 0 } }),
        rng: () => { calls++; return gameRng(); },
      });
      const result = finishMatch(JSON.parse(JSON.stringify(match)), () => { calls++; return gameRng(); });
      return { result, calls };
    };
    const { result, calls } = run(true);
    const { playbookReport, ...before } = result;
    assert.deepEqual({ result: before, calls }, run(false));
    if (result.overtime) overtime++;
    for (const side of ['home', 'away']) {
      const row = playbookReport[side][seed && side === 'home' ? 'Corner Kickout' : 'No set play'];
      assert.ok(row.possessions > 0);
      assert.ok(row.coachFitShots <= row.targetShots && row.targetShots <= row.fieldGoals);
      const points = result[side + 'Score'];
      const box = result[side + 'BoxScore'];
      const attempts = box.reduce((sum, player) => sum + Object.values(player.shooting.zones)
        .reduce((count, [, shots]) => count + shots, 0), 0);
      assert.equal(row.turnovers, box.reduce((sum, player) => sum + player.shooting.turnovers, 0));
      assert.ok([0, 2].includes(points - row.points));
      assert.equal(attempts - row.fieldGoals, (points - row.points) / 2);
      if (seed && side === 'home') assert.equal(row.targetShots, box.reduce((sum, player) => sum + player.shooting.zones.corner[1], 0));
    }
  }
  assert.ok(overtime);
});

test('live playbook keeps switches and cumulative rows through reload and never rewrites prior minutes', () => {
  const match = startMatch(bristol, london, { tipOffOnly: true, enablePlaybook: true, collectPlaybook: true });
  const rng = createSeededRng(23);
  let live = tickLiveCoaching(match, startLiveCoaching(match, 'home'), rng);
  const opening = structuredClone(live.periods[0].playbook.home['No set play']);
  live = { ...live, tactics: { ...live.tactics, setPlay: 'Corner Kickout' } };
  live = tickLiveCoaching(match, live, rng);
  const c = structuredClone(live.periods[0].playbook.home['Corner Kickout']);
  const save = decodeLocalSeasonSave(JSON.stringify({ version: 11, selectedTeamId: bristol.id, tactics: {}, results: [],
    pendingMatch: { fixtureId: 'fixture-1', playoff: false, match, preparedRoutine: defaultRoutine, live } }));
  assert.deepEqual(save.pendingMatch.live.periods[0].playbook, live.periods[0].playbook);
  live = { ...save.pendingMatch.live, tactics: { ...save.pendingMatch.live.tactics, setPlay: 'High Pick-and-Roll' } };
  while (!liveTime(live).finished) live = tickLiveCoaching(match, live, rng);
  const result = finishLiveCoaching(match, live);
  assert.deepEqual(result.playbookReport.home['No set play'], opening);
  assert.deepEqual(result.playbookReport.home['Corner Kickout'], c);
  assert.ok(result.playbookReport.home['High Pick-and-Roll'].possessions > 12);
  assert.equal(Object.values(result.playbookReport.home).reduce((sum, row) => sum + row.points, 0), result.homeScore);
  assert.equal(Object.values(result.playbookReport.away).reduce((sum, row) => sum + row.points, 0), result.awayScore);
});

test('the play report declines to recommend off a small sample and describes a specific large-sample issue', () => {
  const row = { possessions: 10, points: 20, turnovers: 4, fieldGoals: 8, targetShots: 2, coachFitShots: 2 };
  const one = { home: { 'Corner Kickout': row }, away: {} };
  assert.match(playbookRead(one.home), /Small sample/);
  const combined = mergePlaybookReports(one, one);
  assert.equal(combined.home['Corner Kickout'].possessions, 20);
  assert.equal(one.home['Corner Kickout'].possessions, 10);
  assert.match(playbookRead(combined.home), /review the handler.*8 of 20/);
});

test('Coach Live counts pair overlap only while a distinct creator and roller share the five', () => {
  const homeTactics = {
    pace: 'Fast', offensiveFocus: 'Transition', defensiveStyle: 'Man-to-Man', reboundingFocus: 'Balanced',
    usageFocus: 'Balanced', setPlay: 'High Pick-and-Roll',
  };
  const starters = ['bristol-1', 'bristol-2', 'bristol-3', 'bristol-4', 'bristol-5'];
  const noRollers = ['bristol-1', 'bristol-2', 'bristol-3', 'bristol-7', 'bristol-8'];
  const run = (track, restore) => {
    let calls = 0;
    const stream = createSeededRng(603);
    const rng = () => { calls++; return stream(); };
    const match = startMatch(bristol, london, { tipOffOnly: true, enablePlaybook: true, collectPlaybook: true, homeTactics });
    if (!track) delete match.collectLivePair;
    const latest = (live) => live.periods[0].playbook.home['High Pick-and-Roll'];
    let live = setLiveFive(match, startLiveCoaching(match, 'home'), starters);
    live = tickLiveCoaching(match, live, rng);
    const withPair = structuredClone(latest(live));
    live = setLiveFive(match, live, noRollers);
    live = tickLiveCoaching(match, live, rng);
    const withoutPair = structuredClone(latest(live));
    if (restore) {
      const saved = decodeLocalSeasonSave(JSON.stringify({ version: 11, selectedTeamId: bristol.id, results: [], tactics: {},
        pendingMatch: { fixtureId: 'fixture-1', playoff: false, match, preparedRoutine: defaultRoutine, live } }));
      live = saved.pendingMatch.live;
    }
    live = setLiveFive(match, live, starters);
    live = tickLiveCoaching(match, live, rng);
    const restoredPair = structuredClone(latest(live));
    while (!liveTime(live).finished) live = tickLiveCoaching(match, live, rng);
    return { withPair, withoutPair, restoredPair, calls, result: finishLiveCoaching(match, live) };
  };
  const data = run(true, true);
  assert.deepEqual(data, run(true, false));
  assert.equal(data.withPair.livePair.available, data.withPair.possessions);
  assert.equal(data.withoutPair.livePair.tracked, data.withoutPair.possessions);
  assert.equal(data.withoutPair.livePair.available, data.withPair.livePair.available);
  assert.equal(data.withoutPair.livePair.fieldGoals, data.withPair.livePair.fieldGoals);
  assert.equal(data.restoredPair.livePair.available - data.withoutPair.livePair.available,
    data.restoredPair.possessions - data.withoutPair.possessions);
  const full = data.result.playbookReport.home['High Pick-and-Roll'];
  assert.equal(full.livePair.tracked, full.possessions);
  assert.equal(full.livePair.tracked - full.livePair.available, data.withoutPair.possessions - data.withPair.possessions);
  assert.ok(full.livePair.targetShots <= full.livePair.fieldGoals);
  const { livePair, ...broad } = full;
  assert.equal(livePair.available > 0, true);
  data.result.playbookReport.home['High Pick-and-Roll'] = broad;
  const untracked = run(false, false);
  assert.equal(data.calls, untracked.calls);
  assert.deepEqual(data.result, untracked.result);
  const quick = simulateGame(bristol, london, { enablePlaybook: true, collectPlaybook: true, homeTactics, rng: createSeededRng(603) });
  assert.equal(quick.playbookReport.home['High Pick-and-Roll'].livePair, undefined);
});

test('lineup advice separates missing partners from low target-shot conversion', () => {
  assert.match(livePairRead({ tracked: 9, available: 0, fieldGoals: 0, targetShots: 0 }), /Small sample/);
  assert.match(livePairRead({ tracked: 30, available: 4, fieldGoals: 4, targetShots: 3 }), /overlapping the handler and receiver/);
  assert.match(livePairRead({ tracked: 30, available: 24, fieldGoals: 18, targetShots: 2 }), /another receiver or try a different set/);
});

test('playbook merge does not invent lineup coverage for old possession rows', () => {
  const row = { possessions: 10, points: 20, turnovers: 2, fieldGoals: 8, targetShots: 2, coachFitShots: 0 };
  const a = { home: { 'Corner Kickout': row }, away: {} };
  const b = { home: { 'Corner Kickout': { ...row, livePair: { tracked: 10, available: 5, fieldGoals: 4, targetShots: 1 } } }, away: {} };
  const combined = mergePlaybookReports(a, b);
  assert.equal(combined.home['Corner Kickout'].possessions, 20);
  assert.deepEqual(combined.home['Corner Kickout'].livePair, b.home['Corner Kickout'].livePair);
});

test('the game never displays an automatic opinion for an unassigned or legacy match', () => {
  const game = reportFixture({ zones: { corner: [1, 13], above: [1, 13] } });
  const mara = resolveReportLead(undefined, 'staff-mara-owen');
  const facts = analyseMatch(game, bristol.id);
  assert.ok(facts.details);
  const unassigned = buildStaffMatchNotes(game, facts);
  assert.equal(unassigned.adjustment, null);
  assert.equal(unassigned.playbook, null);
  assert.deepEqual(savedMatchReviewers({ ...game, postgameLead: mara }), []);
  assert.deepEqual(savedMatchReviewers({ ...game, staffReviewRules: 1, postgameLead: null }), []);
  assert.deepEqual(savedMatchReviewers({ ...game, staffReviewRules: 1, postgameLead: mara }), [{ staff: mara, source: 'Assigned' }]);
});

test('one-off reports come only from employed staff, persist separately and do not duplicate', () => {
  const game = { ...reportFixture(), staffReviewRules: 1, postgameLead: resolveReportLead(undefined, 'staff-mara-owen') };
  const wanted = ['staff-tommy-kaur', 'staff-elin-morgan', 'staff-tommy-kaur', 'staff-mara-owen'];
  const asked = requestMatchReview(game, bristol.id, undefined, wanted);
  const authors = savedMatchReviewers(asked);
  assert.deepEqual(authors.map(({ staff, source }) => [staff.name, source]), [['Mara Owen', 'Assigned'], ['Tommy Kaur', 'Requested']]);
  assert.deepEqual(analyseMatch(asked, bristol.id), analyseMatch(game, bristol.id));
  assert.equal(requestMatchReview(asked, bristol.id, undefined, wanted), asked);
  assert.equal(requestMatchReview(game, 'outside-league', undefined, wanted), game);
  const data = decodeLocalSeasonSave(JSON.stringify({ version: 11, selectedTeamId: bristol.id, results: [asked], tactics: {},
    managerRoutine: { ...defaultRoutine, reportLeadId: null } }));
  assert.equal(data.managerRoutine.reportLeadId, null);
  assert.deepEqual(savedMatchReviewers(data.results[0]), authors);
});

test('lower Match Review judgement can suspect the wrong thing without inventing facts or changing the named staff read on reload', () => {
  const physio = resolveReportLead(undefined, 'staff-tommy-kaur');
  const coach = resolveReportLead(undefined, 'staff-mara-owen');
  assert.ok(physio.review < coach.review);
  const findings = [];
  for (let attempt = 0; attempt < 12; attempt++) {
    const game = reportFixture({ zones: { corner: [attempt, 13], above: [1, 13] }, turnovers: 15, used: 40 },
      { turnovers: 4, used: 40 });
    const facts = analyseMatch(game, bristol.id);
    const weak = buildStaffMatchNotes(game, facts, physio);
    const stronger = buildStaffMatchNotes(game, facts, coach);
    assert.deepEqual(weak, buildStaffMatchNotes(JSON.parse(JSON.stringify(game)), facts, physio));
    if (/my first suspicion|I had the impression/i.test(weak.personalRead ?? '')) {
      findings.push(weak);
      assert.equal(weak.adjustment, null);
      assert.match(stronger.adjustment.title, /steadier Lead Creator/);
    }
  }
  assert.ok(findings.length > 0);
});

test('temperament changes whether a staff member names a concern, proposes a trial or holds back', () => {
  const game = reportFixture();
  const report = analyseMatch(game, bristol.id);
  const raw = buildStaffMatchNotes(game, report, resolveReportLead(undefined, 'staff-tommy-kaur'));
  const read = { ...raw, suspectedPlayer: 'Dante Vale', personalRead: 'I suspect Dante Vale’s shot choices.',
    interpretation: 'A recorded observation.', adjustment: null, followUp: 'Check again next game.' };
  const blunt = presentStaffReview(read, 'Blunt', true);
  const diplomatic = presentStaffReview(read, 'Diplomatic', true);
  const solution = presentStaffReview(read, 'Solution-first', true);
  const reserved = presentStaffReview(read, 'Reserved', true);
  assert.match(blunt.personalRead, /Dante Vale/);
  assert.equal(blunt.followUp, null);
  assert.match(diplomatic.personalRead, /as a group/);
  assert.doesNotMatch(diplomatic.personalRead, /Dante Vale/);
  assert.match(solution.adjustment.title, /short trial/);
  assert.match(reserved.personalRead, /watch another game/);
  assert.equal(reserved.adjustment, null);
  for (const entry of [blunt, diplomatic, solution, reserved]) {
    assert.equal(entry.interpretation, read.interpretation);
    assert.equal(entry.lead.review, read.lead.review);
  }
  assert.deepEqual(presentStaffReview(read, 'Solution-first', false), read);
  assert.deepEqual(presentStaffReview(read, undefined, true), read);
  const unassigned = buildStaffMatchNotes(game, report, null);
  assert.deepEqual(presentStaffReview(unassigned, 'Solution-first', true), unassigned);
});

test('temperament is not a skill shortcut and is captured with a review snapshot', () => {
  const raw = starterStaffPool.find(({ id }) => id === 'staff-mara-owen');
  const first = reportStaffSnapshot(raw);
  const equivalent = reportStaffSnapshot({ ...raw, id: 'staff-tommy-kaur' });
  assert.equal(first.review, equivalent.review);
  assert.equal(first.temperament, 'Blunt');
  assert.equal(equivalent.temperament, 'Reserved');
  assert.equal(staffReviewStyle('generated-test-coach'), staffReviewStyle('generated-test-coach'));
  assert.ok(Object.values(reviewStyles).every((style) => style.strength && style.tradeoff));
  const game = requestMatchReview(reportFixture(), bristol.id, undefined, [raw.id]);
  const saved = decodeLocalSeasonSave(JSON.stringify({ version: 11, results: [game], tactics: {}, selectedTeamId: bristol.id }));
  assert.deepEqual(savedMatchReviewers(saved.results[0]), savedMatchReviewers(game));
  assert.equal(savedMatchReviewers(saved.results[0])[0].staff.temperament, 'Blunt');
});

test('title slot previews and canceled switches do not write; confirmed replacements keep prior primary', () => {
  const key = 'hoop-dynasty-manager-save-v1';
  const backup = key + '-backup';
  const old = JSON.stringify({ version: 11, results: [], tactics: {}, selectedTeamId: bristol.id, savedAt: '2026-12-01T12:00:00.000Z' });
  const older = JSON.stringify({ version: 11, results: [], tactics: {}, selectedTeamId: london.id, savedAt: '2026-11-30T12:00:00.000Z' });
  const data = new Map([[key, old], [backup, older]]);
  const previous = globalThis.window;
  globalThis.window = { localStorage: { getItem: (id) => data.get(id) ?? null, setItem: (id, value) => data.set(id, value),
    removeItem: (id) => data.delete(id) } };
  try {
    const candidate = readCareerSlot('backup');
    assert.equal(candidate.state, 'ready');
    assert.equal(candidate.save.selectedTeamId, london.id);
    assert.equal(readCareerSlot('current').save.savedAt, '2026-12-01T12:00:00.000Z');
    assert.deepEqual([...data], [[key, old], [backup, older]]);
    assert.equal(replaceLocalCareer(candidate.save).ok, true);
    assert.equal(readCareerSlot('current').save.selectedTeamId, london.id);
    assert.equal(data.get(backup), old);
    data.set(key, 'not json');
    assert.equal(readCareerSlot('current').state, 'invalid');
    assert.equal(replaceLocalCareer(candidate.save).ok, true);
    assert.equal(data.get(backup), old);
  } finally {
    if (previous) globalThis.window = previous;
    else delete globalThis.window;
  }
});

test('explicit replacements abort when protection fails and roll back backup if primary write fails', () => {
  const key = 'hoop-dynasty-manager-save-v1';
  const backup = key + '-backup';
  const old = JSON.stringify({ version: 11, results: [], tactics: {}, selectedTeamId: bristol.id });
  const older = JSON.stringify({ version: 11, results: [], tactics: {}, selectedTeamId: london.id });
  const data = new Map([[key, old], [backup, older]]);
  const previous = globalThis.window;
  let blocked = backup;
  globalThis.window = { localStorage: { getItem: (id) => data.get(id) ?? null, setItem: (id, value) => {
    if (id === blocked) throw new DOMException('Disk full', 'QuotaExceededError');
    data.set(id, value);
  }, removeItem: (id) => data.delete(id) } };
  try {
    const candidate = decodeLocalSeasonSave(older);
    assert.equal(replaceLocalCareer(candidate).ok, false);
    assert.deepEqual([...data], [[key, old], [backup, older]]);
    blocked = key;
    assert.equal(replaceLocalCareer(candidate).ok, false);
    assert.deepEqual([...data], [[key, old], [backup, older]]);
  } finally {
    if (previous) globalThis.window = previous;
    else delete globalThis.window;
  }
});

test('the club offer shows the real season objective, openings and wage figures', () => {
  const offer = clubOffer(bristol);
  assert.deepEqual(offer.ownerObjective, getSeasonObjective(bristol.reputation));
  assert.equal(offer.ownerObjective.targetRank, 6);
  assert.equal(clubOffer(london).ownerObjective.targetRank, getSeasonObjective(london.reputation).targetRank);
  assert.equal(offer.playerWages, bristol.roster.reduce((sum, player) => sum + getPlayerContract(player, bristol).annualWage, 0));
  assert.equal(offer.staffWages, offer.currentStaff.reduce((sum, member) => sum + member.salary, 0));
  assert.equal(offer.staffWages + offer.staffHeadroom, offer.staffBudget.annualBudget);
  assert.deepEqual(offer.keyPlayers.map(({ id }) => id), ['bristol-1', 'bristol-5']);
});

test('opening management choices survive save and drive staff practice, without silently assigning reviews', () => {
  const hands = startingManagement('hands-on');
  const practice = startingManagement('training-staff', 'staff-not-employed');
  const delegated = startingManagement('staff-led', 'staff-mara-owen');
  assert.deepEqual([hands.training, hands.lineup, hands.reportLeadId], ['manager', 'manager', null]);
  assert.deepEqual([practice.training, practice.lineup, practice.reportLeadId], ['staff', 'manager', null]);
  assert.deepEqual([delegated.training, delegated.lineup, delegated.reportLeadId], ['staff', 'staff', 'staff-mara-owen']);
  const restored = decodeLocalSeasonSave(JSON.stringify({ version: 11, tactics: {}, results: [],
    selectedTeamId: bristol.id, managerRoutine: delegated })).managerRoutine;
  assert.deepEqual(restored, delegated);
  const prepared = prepareForMatch(bristol, restored, 'Balanced');
  assert.equal(prepared.routine.completed.length, 2);
  assert.ok(prepared.routine.completed.every((session) => session.owner === 'staff'));
  assert.equal(resolveReportLead(practice.department, practice.reportLeadId), null);
});

test('all 12 stock clubs use unique headline faces and readable accents without changing their crest colours', () => {
  const seen = new Set();
  for (const club of teams) {
    const theme = clubTheme(club);
    assert.equal(theme.primary, club.primaryColor);
    assert.equal(theme.secondary, club.secondaryColor);
    assert.ok(contrast(theme.accent, '#273140') >= 4.5);
    assert.ok(contrast(theme.accent, theme.ink) >= 4.5);
    seen.add(theme.family);
  }
  assert.equal(seen.size, 12);
});

test('custom clubs keep their chosen colours while very dark colours get a readable UI tint', () => {
  const custom = { ...bristol, name: 'Lincoln Lightning', primaryColor: '#01010a', secondaryColor: '#64ffff' };
  const theme = clubTheme(custom);
  assert.equal(theme.primary, '#01010a');
  assert.equal(theme.secondary, '#64ffff');
  assert.notEqual(theme.accent, theme.primary);
  assert.ok(contrast(theme.accent, '#273140') >= 4.5);
  assert.equal(clubTheme({ ...bristol, id: 'unknown', primaryColor: 'not-a-colour' }).family, 'system-ui');
});

test('profile names both preferred hands and labels exact two-hand dribblers without changing match odds', () => {
  for (const [id, label] of [['bristol-2', 'Right-hand dominant'], ['newcastle-1', 'Left-hand dominant']]) {
    const player = teams.flatMap((club) => club.roster).find((player) => player.id === id);
    const hands = handSkills(player, playerSkills(player).handle);
    assert.equal(dribblingHandLabel(hands), label);
    assert.ok(preferredHandShare(hands) > .5);
  }
  const equal = teams.flatMap((club) => club.roster).map((player) => handSkills(player, playerSkills(player).handle))
    .find((hands) => hands.left === hands.right);
  assert.ok(equal);
  assert.equal(dribblingHandLabel(equal), 'Ambidextrous dribbler');
  assert.equal(preferredHandShare(equal), .5);
  assert.equal(dribbleDecision(equal, 95, 'Press', .5).predictabilityCost, 0);
});

test('true two-handed dribbling is authored for one stock player and about 1% of new prospects', () => {
  const roster = teams.flatMap(({ roster }) => roster);
  const profile = (player) => handSkills(player, playerSkills(player).handle);
  assert.deepEqual(roster.filter((p) => profile(p).left === profile(p).right).map(({ id }) => id), ['newcastle-2']);
  const trial = Array.from({ length: 1000 }, (_, season) => Array.from({ length: 10 }, (_, i) => `intake-${season + 1}-${i + 1}`)).flat();
  assert.equal(trial.filter(hasAmbidextrousDribble).length, 103);
  const formerlyEqual = roster.find((p) => p.id === 'manchester-9');
  const original = handSkills(formerlyEqual, playerSkills(formerlyEqual).handle, false);
  assert.equal(original.left, original.right);
  assert.equal(Math.abs(profile(formerlyEqual).left - profile(formerlyEqual).right), 2);
  assert.ok(profile(formerlyEqual).left >= 25 && profile(formerlyEqual).right >= 25);
});

test('new fixtures pin the rare-hands model and older paused v5 fixtures keep their old outcomes', () => {
  const manchester = teams.find((team) => team.id.startsWith('manchester'));
  const newcastle = teams.find((team) => team.id.startsWith('newcastle'));
  // Engine 5: these fingerprints pin the engine-5 rare-hands stream a paused save relies on.
  const game = startMatch(manchester, newcastle, { rng: createSeededRng(422), engineVersion: 5, physicalMatchups: false, collectSpots: true,
    collectImpact: true, collectPlaybook: true, enablePlaybook: true });
  assert.equal(JSON.parse(JSON.stringify(game)).rareHands, true);
  // The pre-change fixture has the same first-half fingerprint; remove the new flag to represent its saved shape.
  const digest = (o) => createHash('sha256').update(JSON.stringify(o)).digest('hex');
  assert.equal(digest(game.firstHalf), 'ef5b71a37128b259213137c27ff596879726a9b7a30602c766071c691a605e25');
  const restored = JSON.parse(JSON.stringify(game));
  delete restored.rareHands;
  assert.equal(digest(finishMatch(restored, createSeededRng(901))), 'fcc883c7eb5d067468e826e8c0eb5208f338c9487f2e41e2a323cc18637fb680');
  const rng = createSeededRng(818);
  let live = startLiveCoaching(restored, 'home');
  for (let i = 0; i < 20; i++) live = tickLiveCoaching(restored, live, rng);
  assert.equal(digest(live), '62d974eab872b297253afeeefc123c635d082165547c151af91f5a6a2954a459');
});
