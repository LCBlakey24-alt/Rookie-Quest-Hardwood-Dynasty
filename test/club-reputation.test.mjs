import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { createServer } from 'vite';

const vite = await createServer({ configFile: false, appType: 'custom', optimizeDeps: { noDiscovery: true, include: [] }, server: { middlewareMode: true, watch: null, ws: false } });
after(() => vite.close());
const mod = (path) => vite.ssrLoadModule('/src/' + path + '.ts');
const { seasonReputations, storeReputations, withReputation, openingReputation, normaliseReputations, normaliseLastReputation, reputationReason, reputationRoom } = await mod('game/clubReputation');
const { competitions, fixturesForLeague } = await mod('data/competitions');
const { calculateStandings } = await mod('game/calculateStandings');
const { nextPlayoffStage } = await mod('game/seasonProgress');
const { startNextSeason } = await mod('game/seasonTransition');
const { rivalWageBudget } = await mod('game/rivalRollover');
const { applyRivalRosters } = await mod('game/rivalMarket');
const { createEmptyCareerHistory } = await mod('types/careerSave');
const { defaultRoutine } = await mod('game/managerRoutine');
const { defaultTactics } = await mod('game/tactics');
const { startingGrade } = await mod('game/arenaDevelopment');
const { arenaCapacity } = await mod('game/arenaOperations');
const { getTeamAnnualWages, lockRosterContracts } = await mod('game/contracts');
const { startBoardEmployment } = await mod('game/boardEmployment');
const { transferClubOffice } = await mod('game/clubAppointment');
const { makeLocalSeasonSave, encodeLocalSeasonSave, decodeLocalSeasonSave } = await mod('game/localSave');

const teams = competitions.BSBL.teams;
const club = (id, reputation, openingReputation) => ({ id, reputation, ...(openingReputation === undefined ? {} : { openingReputation }) });
const rows = (...ids) => ids.map((teamId) => ({ teamId }));
const league = [club('a', 90), club('b', 80), club('c', 70), club('d', 60), club('e', 50)];
const byId = (changes) => Object.fromEntries(changes.map((row) => [row.clubId, row.after - row.before]));

test('finishing where the reputation says changes nothing, a surprise moves it both ways and the final counts extra', () => {
  assert.deepEqual(byId(seasonReputations(1, league, rows('a', 'b', 'c', 'd', 'e'))), { a: 0, b: 0, c: 0, d: 0, e: 0 });
  const upset = byId(seasonReputations(1, league, rows('e', 'a', 'b', 'c', 'd')));
  assert.equal(upset.e, 5);
  assert.ok(upset.a < 0 && upset.d < 0);
  const crowned = byId(seasonReputations(1, league, rows('a', 'b', 'c', 'd', 'e'), 'a', 'b'));
  assert.deepEqual([crowned.a, crowned.b, crowned.c], [3, 1, 0]);
  // The champions always gain, even from a poor league season.
  assert.ok(byId(seasonReputations(1, league, rows('b', 'c', 'd', 'e', 'a'), 'a')).a >= 1);
});

test('clubs level on reputation are treated alike and the order they are listed in does not matter', () => {
  const level = [club('a', 70), club('b', 70), club('c', 70)];
  const table = rows('b', 'a', 'c');
  assert.deepEqual(seasonReputations(1, level, table), seasonReputations(1, [...level].reverse(), table));
  assert.equal(byId(seasonReputations(1, level, table)).a, 0);
  assert.deepEqual(seasonReputations(1, [club('a', 70)], rows('a')), []);
  assert.deepEqual(seasonReputations(1, [], rows('a', 'b')), []);
});

test('a dynasty and a slump both stop at the limit, and a club left alone drifts home', () => {
  let world = league;
  for (let year = 1; year <= 40; year++) {
    const changes = seasonReputations(year, world, rows('e', 'd', 'c', 'b', 'a'), 'e');
    world = world.map((row) => ({ ...row, openingReputation: openingReputation(row), reputation: changes.find(({ clubId }) => clubId === row.id).after }));
  }
  for (const row of world) assert.ok(Math.abs(row.reputation - row.openingReputation) <= reputationRoom && row.reputation >= 40 && row.reputation <= 96, JSON.stringify(row));
  assert.equal(world.at(-1).reputation, 50 + reputationRoom);
  const drift = seasonReputations(1, [club('a', 84, 70), club('b', 60)], rows('a', 'b')).find(({ clubId }) => clubId === 'a');
  assert.ok(drift.after < 84);
});

test('a rival keeps its opening figure, so its building and the wages it already pays do not move with results', () => {
  const rival = teams.find(({ id }) => id === 'bristol-breakers');
  const history = { clubReputation: { [rival.id]: 9 } };
  const raised = withReputation(rival, history);
  assert.equal(raised.reputation, rival.reputation + 9);
  assert.deepEqual(withReputation(raised, history), raised);
  assert.deepEqual(withReputation(raised, {}).reputation, rival.reputation);
  assert.equal(withReputation(rival, {}), rival);
  assert.equal(startingGrade(raised, 'BSBL'), startingGrade(rival, 'BSBL'));
  assert.equal(arenaCapacity(raised, 'BSBL', 1), arenaCapacity(rival, 'BSBL', 1));
  assert.equal(getTeamAnnualWages(raised), getTeamAnnualWages(rival));
});

test('a rival has one wage budget, whether a caller holds it as it opened or as it stands today', () => {
  // The rollover once spent against the current figure while the market, trades and transfers checked the opening one.
  for (const key of ['BSBL', 'NABL', 'IBL']) for (const rival of competitions[key].teams) for (const shift of [-14, -3, 5, 14]) {
    const history = { ...createEmptyCareerHistory(), clubBudgetVersion: 1, clubReputation: { [rival.id]: shift } };
    assert.equal(rivalWageBudget(withReputation(rival, history), history), rivalWageBudget(rival, history), rival.id + ' ' + shift);
    assert.equal(rivalWageBudget(withReputation(rival, history)), rivalWageBudget(rival), rival.id + ' ' + shift);
  }
});

const score = (f, winnerTeamId) => ({ fixtureId: f.id, homeTeamId: f.homeTeamId, awayTeamId: f.awayTeamId, homeScore: winnerTeamId === f.homeTeamId ? 82 : 78,
  awayScore: winnerTeamId === f.awayTeamId ? 82 : 78, winnerTeamId, topPerformers: [], matchupLabel: '', summary: '' });
function season(order, managed, history, year = 1) {
  const better = (f) => order.indexOf(f.homeTeamId) < order.indexOf(f.awayTeamId) ? f.homeTeamId : f.awayTeamId;
  const regularResults = fixturesForLeague('BSBL', year).map((f) => score(f, better(f)));
  const standings = calculateStandings(teams.map((team) => team.id === managed.id ? managed : team), regularResults);
  const playoffResults = [];
  for (let stage = nextPlayoffStage(standings, playoffResults); stage.length; stage = nextPlayoffStage(standings, playoffResults)) playoffResults.push(...stage.map((f) => score(f, better(f))));
  return startNextSeason({ season: year, history, team: managed, routine: defaultRoutine, standings, regularResults, playoffResults,
    remainingRegularGames: 0, matchInProgress: false, clubs: teams, talentSeed: 813 });
}
const weakest = [...teams].sort((a, b) => a.reputation - b.reputation)[0];
const underdogs = [weakest.id, ...teams.map(({ id }) => id).filter((id) => id !== weakest.id)];
const opening = () => ({ ...createEmptyCareerHistory(), competitionRulesId: competitions.BSBL.id, clubBudgetVersion: 1 });

test('a rollover raises an unlikely champion once, reaches every rival and survives a save', () => {
  const managed = lockRosterContracts(weakest);
  const next = season(underdogs, managed, opening());
  assert.equal(next.team.reputation, managed.reputation + 5);
  assert.equal(next.team.openingReputation, managed.reputation);
  assert.equal(next.history.clubReputation[managed.id], 5);
  assert.equal(next.history.lastReputation.title, true);
  assert.match(reputationReason(next.history.lastReputation), /^Club reputation rises from \d+ to \d+ after winning the title and finishing 1st when \d+(st|nd|rd|th) was expected\.$/);
  const world = applyRivalRosters(teams.map((team) => team.id === managed.id ? next.team : team), next.history, 2, managed.id);
  for (const team of world) assert.equal(team.reputation, teams.find(({ id }) => id === team.id).reputation + (next.history.clubReputation[team.id] ?? 0), team.id);
  assert.ok(world.some((team) => team.reputation < openingReputation(team)));
  const saved = makeLocalSeasonSave([], defaultTactics, [], next.team.id, 'Balanced', null, next.team, [], [], 813, 0,
    { currentSeason: 2, careerPhase: 'Regular Season', careerHistory: next.history }, defaultRoutine);
  const loaded = decodeLocalSeasonSave(encodeLocalSeasonSave(saved));
  assert.equal(loaded.selectedTeamState.reputation, next.team.reputation);
  assert.deepEqual(loaded.careerHistory.clubReputation, next.history.clubReputation);
  assert.deepEqual(loaded.careerHistory.lastReputation, next.history.lastReputation);
  // The board asks more of a club with a bigger name, from the next season on.
  let club = next.team, history = next.history;
  for (let year = 2; year <= 4; year++) ({ team: club, history } = season(underdogs, { ...club, roster: managed.roster }, history, year));
  assert.equal(club.reputation, managed.reputation + reputationRoom);
  assert.ok(startBoardEmployment(club, 5, 22).targetWins > startBoardEmployment(managed, 1, 22).targetWins);
});

test('a manager who changes clubs leaves the old reputation behind and takes on the new one', () => {
  const managed = lockRosterContracts(weakest);
  const next = season(underdogs, managed, opening());
  const world = applyRivalRosters(teams.map((team) => team.id === managed.id ? next.team : team), next.history, 2, managed.id);
  const target = world.find(({ id }) => id !== managed.id);
  const moved = transferClubOffice(next.history, next.team, target, startBoardEmployment(target, 2, 22));
  const clubs = teams.map((team) => { const former = moved.formerManagedClubs[team.id]; return former ? { ...former, roster: team.roster } : team.id === target.id ? target : team; });
  const later = applyRivalRosters(clubs, moved, 2, target.id);
  assert.equal(later.find(({ id }) => id === managed.id).reputation, next.team.reputation);
  assert.equal(later.find(({ id }) => id === target.id).reputation, target.reputation);
  assert.equal(target.reputation, teams.find(({ id }) => id === target.id).reputation + (next.history.clubReputation[target.id] ?? 0));
});

test('a career saved before reputations moved loads unchanged, and damaged figures are dropped', () => {
  const managed = lockRosterContracts(weakest);
  const saved = makeLocalSeasonSave([], defaultTactics, [], managed.id, 'Balanced', null, managed, [], [], 813, 0,
    { currentSeason: 1, careerPhase: 'Regular Season', careerHistory: opening() }, defaultRoutine);
  const loaded = decodeLocalSeasonSave(encodeLocalSeasonSave(saved));
  assert.equal('clubReputation' in loaded.careerHistory, false);
  assert.equal(loaded.selectedTeamState.reputation, managed.reputation);
  assert.deepEqual(normaliseReputations({ a: 3, b: 0, c: 99, d: 1.5, e: 'x', f: -14 }), { a: 3, f: -14 });
  for (const bad of [null, [], 'x', { a: 99 }]) assert.equal(normaliseReputations(bad), undefined);
  const row = { season: 1, clubId: 'a', before: 70, after: 73, place: 2, expected: 6, clubs: 12 };
  assert.deepEqual(normaliseLastReputation(row), row);
  for (const bad of [null, {}, { ...row, after: 400 }, { ...row, place: 13 }, { ...row, title: 'yes' }]) assert.equal(normaliseLastReputation(bad), undefined);
  assert.equal(reputationReason({ ...row, after: 70, place: 6 }), 'Club reputation stays at 70 after finishing 6th, as expected.');
});
