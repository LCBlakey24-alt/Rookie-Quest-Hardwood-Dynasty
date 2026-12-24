import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { createServer } from 'vite';

const vite = await createServer({ configFile: false, appType: 'custom', optimizeDeps: { noDiscovery: true, include: [] },
  server: { middlewareMode: true, watch: null, ws: false } });
after(() => vite.close());
const load = name => vite.ssrLoadModule('/src/' + name + '.ts');
const { competitions, fixturesForLeague } = await load('data/competitions');
const { createEmptyCareerHistory } = await load('types/careerSave');
const { getTeamAnnualWages, lockRosterContracts, canReleasePlayer, renewPlayerContract } = await load('game/contracts');
const { projectOffseasonRoster } = await load('game/contractOffseason');
const { seasonPayroll } = await load('game/seasonPayroll');
const { calculateStandings } = await load('game/calculateStandings');
const { nextPlayoffStage } = await load('game/seasonProgress');
const { startNextSeason } = await load('game/seasonTransition');
const { defaultRoutine } = await load('game/managerRoutine');
const { availableMarket, establishMarketBaseline, releaseToMarket } = await load('game/freeAgentMarket');
const { getRivalBid } = await load('game/rivalMarket');
const { canSubmitFreeAgentOffer } = await load('game/freeAgents');
const { returningTeam } = await load('game/loanReturns');
const { loanTraining } = await load('game/loanDevelopment');
const { squadForRound } = await load('game/transferBook');
const { member, registerMove, transferBook, transferDesk } = await load('game/transferRegistry');
const { transferWorld } = await load('game/transferWorld');
const { decodeLocalSeasonSave, encodeLocalSeasonSave } = await load('game/localSave');
const { developmentAfterGame } = await load('game/playerDevelopment');
const { rivalInjuryForStaff } = await load('game/rivalWorkload');
const { claimRookie } = await load('game/nablDraftRoster');

const clubs = competitions.BSBL.teams;
const home = lockRosterContracts(clubs[0]);
const away = clubs[1];
const lender = lockRosterContracts(competitions.JPL.teams[0]);
const out = home.roster.find(p => p.role === 'Prospect');
const incoming = lender.roster.find(p => p.role === 'Prospect');
const initial = { team: home, history: establishMarketBaseline({
  ...createEmptyCareerHistory(), clubBudgetVersion: 1, competitionRulesId: competitions.BSBL.id,
}, home) };

function move(state, seller, buyer, player) {
  const context = { ...state, clubs, round: 1, clock: { day: 0, season: 1, clubGamesPlayed: 0 } };
  const desk = transferDesk(context);
  return registerMove(desk, transferBook(context), member(desk, seller.id), member(desk, buyer.id), player, 'loan',
    { fee: 12000, minutes: 18 });
}

function reload(state, season = 1) {
  const save = decodeLocalSeasonSave(encodeLocalSeasonSave({ version: 12, selectedTeamId: home.id, currentSeason: season,
    selectedTeamState: state.team, careerHistory: state.history, tactics: {}, results: [] }));
  return { team: save.selectedTeamState, history: save.careerHistory };
}

function loans() {
  const one = move(initial, home, away, out);
  assert.ok(one);
  const two = move(one, lender, home, incoming);
  assert.ok(two);
  return reload(two);
}

function registrations(state, id, season) {
  return transferWorld(state.team, state.history, season).filter(item => item.club.roster.some(p => p.id === id))
    .map(item => item.club.id);
}

test('a loan moves the registration and this year’s wages, preserving both parent contracts in the forecast', () => {
  const { team, history } = loans();
  assert.equal(getTeamAnnualWages(team), getTeamAnnualWages(home) - out.contract.annualWage + incoming.contract.annualWage);
  assert.deepEqual(registrations({ team, history }, out.id, 1), [away.id]);
  assert.deepEqual(registrations({ team, history }, incoming.id, 1), [home.id]);
  assert.equal(team.loanedOut[0].id, out.id);
  assert.equal(team.loanedOut[0].loan, undefined);
  const player = team.roster.find(p => p.id === incoming.id);
  assert.equal(player.loan.parentId, lender.id);
  assert.equal(player.loan.borrowerId, team.id);
  assert.equal(player.contract.promisedMinutes, 18);
  assert.equal(canReleasePlayer(team, incoming.id).approved, false);
  assert.equal(releaseToMarket(team, history, incoming.id), null);
  assert.equal(renewPlayerContract(team, incoming.id), team);
  assert.equal(move({ team, history }, home, away, player), null);
  assert.equal(move(initial, home, away, home.roster.find(p => p.contract.yearsRemaining === 1)), null);
  const projection = projectOffseasonRoster(team);
  assert.equal(projection.projectedWages, projectOffseasonRoster(home).projectedWages);
  assert.deepEqual(seasonPayroll(team, history, 1), seasonPayroll(initial.team, initial.history, 1));
  assert.equal(projection.departing.some(p => p.id === incoming.id), false);
  assert.equal(projection.team.loanedOut, undefined);
  assert.equal(projection.team.roster.find(p => p.id === out.id).contract.yearsRemaining, out.contract.yearsRemaining - 1);
  assert.equal(projection.team.roster.some(p => p.id === incoming.id), false);
  const parent = returningTeam({ ...lender, roster: history.rivalRosters[lender.id] }, history, team);
  const returned = parent.roster.find(p => p.id === incoming.id);
  assert.deepEqual(returned.contract, incoming.contract);
  assert.equal(returned.role, incoming.role);
  assert.equal(returned.loan, undefined);
  assert.equal(returned.plannedMinutes, undefined);
  assert.equal(team.roster.find(p => p.id === incoming.id).contract.promisedMinutes, 18);
});

test('loan returns use actual borrower minutes, come back fit after the summer and age both players once across a reload', () => {
  const state = loans();
  const injury = { type: 'Heavy knock', severity: 'Knock', gamesRemaining: 1 };
  const managed = state.team.roster.find(p => p.id === incoming.id);
  managed.injury = injury;
  managed.developmentProgress = 56;
  state.history.rivalWorkload = { season: 1, clubs: {},
    injuries: { [out.id]: { clubId: away.id, lastDay: 112, injury } } };
  const score = f => ({ homeTeamId: f.homeTeamId, awayTeamId: f.awayTeamId, winnerTeamId: f.homeTeamId,
    fixtureId: f.id, homeScore: 90, awayScore: 75, topPerformers: [] });
  const regularResults = fixturesForLeague('BSBL', 1).map(score);
  regularResults.find(g => g.homeTeamId === away.id).homeBoxScore = [{
    teamId: away.id, playerId: out.id, playerName: out.name, minutes: 22, points: 12, assists: 1, rebounds: 5,
  }];
  const standings = calculateStandings(clubs, regularResults);
  const playoffResults = [];
  for (let n = 0; n < 3; n++) playoffResults.push(...nextPlayoffStage(standings, playoffResults).map(score));
  const input = { ...reload(state), clubs, regularResults, playoffResults, standings, remainingRegularGames: 0,
    matchInProgress: false, routine: defaultRoutine, season: 1, talentSeed: 57 };
  assert.equal(startNextSeason({ ...input, matchInProgress: true }), null);
  const next = startNextSeason(input);
  assert.ok(next);
  assert.equal(startNextSeason({ ...input, history: next.history }), null);
  const saved = reload(next, 2);
  assert.deepEqual(registrations(saved, out.id, 2), [home.id]);
  assert.deepEqual(registrations(saved, incoming.id, 2), [lender.id]);
  const returned = saved.team.roster.find(p => p.id === out.id);
  const abroad = saved.history.rivalRosters[lender.id].find(p => p.id === incoming.id);
  assert.equal(returned.developmentProgress, developmentAfterGame(out, 22).nextProgress);
  const report = saved.history.transferMarket.moves.find(m => m.playerId === out.id).loanReport;
  assert.equal(report.games, 1);
  assert.equal(report.minutes, 22);
  assert.equal(report.points, 12);
  assert.equal(report.development, developmentAfterGame(out, 22).progressGain);
  assert.equal(report.sessions, undefined);
  assert.equal(abroad.developmentProgress, 56);
  // Both were hurt when the season ended. Both are fit when the next one starts.
  assert.equal(returned.injury ?? null, null);
  assert.equal(abroad.injury ?? null, null);
  assert.equal(rivalInjuryForStaff(saved.history.rivalWorkload, 2, lender.id, incoming.id), null);
  for (const [player, original] of [[returned, out], [abroad, incoming]]) {
    assert.equal(player.loan, undefined);
    assert.equal(player.age, original.age + 1);
    assert.equal(player.contract.yearsRemaining, original.contract.yearsRemaining - 1);
    assert.equal(player.contract.annualWage, original.contract.annualWage);
    assert.equal(player.contract.promisedMinutes, original.contract.promisedMinutes);
    assert.equal(availableMarket(saved.history, saved.team).some(row => row.player.id === player.id), false);
    assert.equal(saved.history.transferMarket.moves.filter(m => m.playerId === player.id).length, 1);
  }
  assert.equal(saved.team.loanedOut, undefined);
  assert.equal(input.team.roster.find(p => p.id === incoming.id).loan.parentId, lender.id);
});

test('external training follows the time left on loan and awards growth exactly once without inventing box scores', () => {
  const context = { ...initial, clubs, round: 12, clock: { day: 0, season: 1, clubGamesPlayed: 11 } };
  const desk = transferDesk(context);
  const pending = registerMove(desk, transferBook(context), member(desk, home.id), member(desk, lender.id), out, 'loan',
    { fee: 12000, minutes: 18 });
  const state = reload(pending);
  const move = state.history.transferMarket.moves[0];
  assert.equal(move.trainingCalendar, 22);
  assert.equal(loanTraining(out, move, 11).sessions, 0);
  const report = loanTraining(out, move, 22);
  assert.equal(report.sessions, 10);
  assert.ok(report.development > 0);
  assert.deepEqual(loanTraining(out, move, 30), report, 'Playoffs cannot extend host training');
  assert.deepEqual(loanTraining(out, move, 22), report);
  assert.ok(loanTraining(out, { ...move, minutes: 28 }, 22).development >= report.development);
  const score = f => ({ homeTeamId: f.homeTeamId, awayTeamId: f.awayTeamId, winnerTeamId: f.homeTeamId,
    fixtureId: f.id, homeScore: 90, awayScore: 75, topPerformers: [] });
  const regularResults = fixturesForLeague('BSBL', 1).map(score);
  const standings = calculateStandings(clubs, regularResults);
  const playoffResults = [];
  for (let n = 0; n < 3; n++) playoffResults.push(...nextPlayoffStage(standings, playoffResults).map(score));
  const input = { ...state, clubs, regularResults, playoffResults, standings, remainingRegularGames: 0,
    matchInProgress: false, routine: defaultRoutine, season: 1, talentSeed: 57 };
  const next = startNextSeason(input);
  assert.ok(next);
  const saved = reload(next, 2);
  const returned = saved.team.roster.find(p => p.id === out.id);
  assert.equal(returned.developmentProgress, report.player.developmentProgress);
  assert.equal(returned.overall, report.player.overall);
  assert.deepEqual(saved.history.transferMarket.moves[0].loanReport, {
    games: 0, minutes: 0, points: 0, sessions: 10, development: report.development,
  });
  assert.equal(startNextSeason({ ...input, history: next.history }), null);
});

test('a signing between fixtures cannot make a second appearance in an unfinished round', () => {
  const context = { ...initial, clubs, round: 2, clock: { day: 0, season: 1, clubGamesPlayed: 1 } };
  const desk = transferDesk(context);
  const loan = registerMove(desk, transferBook(context), member(desk, home.id), member(desk, away.id), out, 'loan',
    { fee: 12000, minutes: 18 });
  const { history } = reload(loan);
  const club = { ...away, roster: history.rivalRosters[away.id] };
  const canPlay = (year, round) => squadForRound(club, history, year, round).roster.some(p => p.id === out.id);
  assert.equal(canPlay(1, 1), false);
  assert.equal(canPlay(1, 2), true);
  assert.equal(canPlay(1, undefined), true, 'Postseason');
  assert.equal(canPlay(2, 1), true, 'Earlier seasons cannot restrict a new registration');
  const swapped = { ...initial.history, completedClubTrades: [{ season: 1, round: 3, rivalId: away.id, outgoingId: out.id }] };
  assert.ok(!squadForRound(club, swapped, 1, 2).roster.some(p => p.id === out.id));
  assert.equal(squadForRound(club, swapped, 1, 3), club);
});

test('returning loan places are protected from long-term offers, draft claims, rival bids and releases', () => {
  const { team, history } = loans();
  const owned = team.roster.filter(p => !p.loan);
  const returning = Array.from({ length: 13 }, (_, i) => ({ ...owned[0], id: 'reserved-' + i,
    contract: { annualWage: 20000, yearsRemaining: 2, status: 'Secure' } }));
  const full = { ...team, roster: returning };
  const candidate = { ...incoming, id: 'new-recruit', role: 'Rotation' };
  const rules = { replacementWageLimit: 2000000 };
  assert.equal(canSubmitFreeAgentOffer(candidate, full, false, rules).approved, true, 'one-year cover can leave at season end');
  assert.equal(canSubmitFreeAgentOffer(candidate, full, false, { ...rules,
    negotiatedTerms: { annualWage: 25000, yearsRemaining: 2, promisedMinutes: 8 } }).approved, false);
  const rights = [{ teamId: team.id, season: 1, number: 1, player: candidate }];
  assert.equal(claimRookie({ ...history, nablRookieRights: rights }, full, candidate.id, 2), null);
  const borrowed = team.roster.find(p => p.loan);
  const short = { ...team, roster: [...owned.slice(0, 8), borrowed] };
  assert.equal(canReleasePlayer(short, owned.find(p => p.role === 'Rotation').id).approved, false);
  const entry = { player: candidate, departure: { club: 'Other', annualWage: 20000, kind: 'Expired' } };
  const rival = { ...lender, roster: returning };
  const rivalHistory = { ...history, rivalRosters: { [lender.id]: returning } };
  assert.ok(getRivalBid(entry, [lender], home, rivalHistory, 1));
  assert.equal(returningTeam(rival, history, team).roster.length, 14);
  assert.equal(getRivalBid(entry, [lender], team, rivalHistory, 1), undefined);
});
