import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createServer } from 'vite';
const vite = await createServer({configFile:false,appType:'custom',optimizeDeps:{noDiscovery:true,include:[]},server:{middlewareMode:true,watch:null,ws:false}});
after(() => vite.close());
const load = path => vite.ssrLoadModule('/src/' + path + '.ts');
const { competitions, leagueKeys, fixturesForLeague } = await load('data/competitions');
const { runGate, normaliseGateReceipt, settleGate, rollMatchdaySeason, gateAmounts } = await load('game/matchdayFinance');
const { arenaCapacity } = await load('game/arenaOperations');
const { activeClubBudget } = await load('game/clubBudgets');
const { startBoardEmployment, reviewBoardEmployment, normaliseBoardEmployment, boardJobCandidates, applyBoardJob, acceptBoardJob } = await load('game/boardEmployment');
const { getTeamAnnualWages } = await load('game/contracts');
const { createEmptyCareerHistory } = await load('types/careerSave');
const { calculateStandings } = await load('game/calculateStandings');
const { nationalPostseason } = await load('game/nationalPostseason');
const { startNextSeason } = await load('game/seasonTransition');
const { defaultRoutine } = await load('game/managerRoutine');
const { MatchdayFinancePanel } = await vite.ssrLoadModule('/src/components/MatchdayFinancePanel.tsx');
const { BoardEmploymentPanel, EmploymentJobCentre } = await vite.ssrLoadModule('/src/components/BoardEmploymentPanel.tsx');

const unitsFor = league => league === 'BSBL' ? 'GBP' : 'FU';
const clubGames = (league, clubId) => fixturesForLeague(league, 1).filter(f => f.homeTeamId === clubId || f.awayTeamId === clubId);
const firstHomeGate = (league, club) => {
  const fixture = clubGames(league, club.id).find(f => f.homeTeamId === club.id && !f.neutralVenue);
  return { fixture, opponent: competitions[league].teams.find(t => t.id === fixture.awayTeamId) };
};

test('every club in every league prices its own home gate at its own venue capacity and the receipt is accepted once', () => {
  for (const league of leagueKeys) for (const club of competitions[league].teams) {
    const { fixture, opponent } = firstHomeGate(league, club);
    const gate = runGate(fixture, 1, club, opponent, 18, 1, 0, league);
    assert.equal(gate.seats, arenaCapacity(club, league, 1, 0), `${league} ${club.id} seats`);
    assert.ok(normaliseGateReceipt(gate), `${league} ${club.id} receipt`);
    const once = settleGate(undefined, gate);
    assert.equal(settleGate(once, gate), once, `${league} ${club.id} paid once`);
    // The largest developed bowl (Championship arena, top seating) is still a valid receipt.
    assert.ok(normaliseGateReceipt(runGate(fixture, 1, { ...club, reputation: 99 }, opponent, 26, 10, 13_450, league)), `${league} ${club.id} max`);
  }
  const nabl = competitions.NABL.teams[0];
  const { fixture, opponent } = firstHomeGate('NABL', nabl);
  assert.ok(runGate(fixture, 1, nabl, opponent, 18, 1, 0, 'NABL').seats > runGate(fixture, 1, nabl, opponent, 18).seats,
    'an NABL arena seats more than the BSBL default');
  assert.equal(runGate({ ...fixture, neutralVenue: true }, 1, nabl, opponent, 18, 1, 0, 'NABL'), undefined);
});

test('matchday surplus funds next season’s wage allowance in every league on the club budget, and only there', () => {
  for (const league of leagueKeys) {
    const club = competitions[league].teams[0];
    const { fixture, opponent } = firstHomeGate(league, club);
    const gate = runGate(fixture, 1, club, opponent, 18, 1, 0, league);
    const history = { ...createEmptyCareerHistory(), competitionRulesId: competitions[league].id, clubBudgetVersion: 1,
      matchdayReceipts: Array.from({ length: 6 }, (_, i) => ({ ...gate, fixtureId: `${fixture.id}-${i}` })) };
    const rolled = rollMatchdaySeason(history, 1, club.id);
    assert.ok(gateAmounts(gate).net > 0, `${league} profitable gate`);
    assert.ok(rolled.matchdayWageAward.amount > 0, `${league} award`);
    assert.equal(activeClubBudget(club, rolled).matchdayAllowance, rolled.matchdayWageAward.amount, `${league} allowance`);
    assert.equal(rollMatchdaySeason({ ...history, clubBudgetVersion: undefined }, 1, club.id).matchdayWageAward, undefined, `${league} legacy`);
  }
});

test('every club in every league gets a board brief in its league’s units that survives a save round trip', () => {
  for (const league of leagueKeys) for (const club of competitions[league].teams) {
    const total = clubGames(league, club.id).length;
    const board = startBoardEmployment(club, 1, total, undefined, undefined, unitsFor(league));
    assert.equal(board.totalGames, total);
    assert.ok(board.targetWins >= 1 && board.targetWins <= total, `${league} ${club.id} target`);
    assert.match(board.ledger[0].message, league === 'BSBL' ? /£/ : / FU/, `${league} ${club.id} units`);
    if (league !== 'BSBL') assert.doesNotMatch(board.ledger[0].message, /£/);
    assert.deepEqual(normaliseBoardEmployment(JSON.parse(JSON.stringify(board))), board, `${league} ${club.id} restore`);
  }
});

test('a board outside the BSBL writes wage notices in FU, warns, dismisses at season close and offers a job in the same league', () => {
  const team = { ...competitions.NABL.teams[0], reputation: 86 };
  const rival = competitions.NABL.teams[1];
  const total = clubGames('NABL', team.id).length;
  const games = (count, wins) => Array.from({ length: count }, (_, i) => ({ fixtureId: `n-${i}`, homeTeamId: team.id, awayTeamId: rival.id,
    winnerTeamId: i < wins ? team.id : rival.id }));
  const overspent = { ...startBoardEmployment(team, 1, total, undefined, undefined, 'FU'), wageBudget: getTeamAnnualWages(team) - 200_000 };
  const notice = reviewBoardEmployment(overspent, team, games(10, 6), false, { units: 'FU' }).ledger.find(row => row.kind === 'Wage warning');
  assert.match(notice.message, /FU above the board ceiling/);
  assert.doesNotMatch(notice.message, /£/);

  const brief = startBoardEmployment(team, 1, total, undefined, undefined, 'FU');
  const warned = reviewBoardEmployment(brief, team, games(40, 4), false, { units: 'FU' });
  assert.ok(warned.ledger.some(row => row.kind === 'Warning'));
  const closed = reviewBoardEmployment(warned, team, games(total, 10), true, { units: 'FU' });
  assert.equal(closed.review, 'Dismissed');
  assert.equal(closed.outOfWork, true);
  const vacancies = boardJobCandidates(closed, competitions.NABL.teams);
  assert.ok(vacancies.length > 0 && vacancies.every(v => competitions.NABL.teams.some(t => t.id === v.clubId)));
  const rescue = vacancies.find(v => v.rescue);
  const club = competitions.NABL.teams.find(t => t.id === rescue.clubId);
  const hired = acceptBoardJob(applyBoardJob(closed, competitions.NABL.teams, rescue.clubId), competitions.NABL.teams, rescue.clubId, 2,
    clubGames('NABL', club.id).length, undefined, 'FU');
  assert.equal(hired.clubId, club.id);
  assert.match(hired.ledger[0].message, / FU/);
  assert.equal(hired.appointments.at(-1).formerClubId, team.id);
});

test('a GM dismissed outside the BSBL can leave a short roster behind; an employed GM cannot', () => {
  const league = 'FPL';
  const clubs = competitions[league].teams;
  const base = clubs[0];
  const managed = { ...base, roster: base.roster.map((p, i) => ({ ...p, age: 25,
    contract: { annualWage: 55_000, yearsRemaining: i < 4 ? 2 : 1, status: i < 4 ? 'Secure' : 'Expiring' } })) };
  const rules = competitions[league].id;
  const score = (f, winnerTeamId) => ({ fixtureId: f.id, homeTeamId: f.homeTeamId, awayTeamId: f.awayTeamId,
    homeScore: winnerTeamId === f.homeTeamId ? 86 : 75, awayScore: winnerTeamId === f.awayTeamId ? 86 : 75,
    winnerTeamId, competitionRulesId: rules, topPerformers: [], matchupLabel: 'Test data' });
  const regularResults = fixturesForLeague(league, 1).map(f => score(f, f.homeTeamId === managed.id ? f.awayTeamId : f.homeTeamId));
  const standings = calculateStandings(clubs, regularResults, { drawSeed: 'league-board:1' });
  const playoffResults = [];
  for (let i = 0; i < 30; i++) {
    const stage = nationalPostseason(league, standings, playoffResults);
    if (!stage.next.length) break;
    playoffResults.push(...stage.next.map(f => score(f, f.homeTeamId)));
  }
  const total = clubGames(league, managed.id).length;
  const history = { ...createEmptyCareerHistory(), competitionRulesId: rules,
    boardEmployment: startBoardEmployment(managed, 1, total, undefined, undefined, 'FU') };
  const input = { season: 1, team: managed, history, regularResults, playoffResults, standings, remainingRegularGames: 0,
    matchInProgress: false, routine: defaultRoutine, talentSeed: 813, clubs };
  assert.equal(startNextSeason(input), null);
  const next = startNextSeason({ ...input, dismissed: true });
  assert.ok(next);
  assert.equal(next.season, 2);
  assert.ok(next.team.roster.length >= 8);
  assert.equal(next.team.roster[0].id, managed.roster[0].id);
});

test('matchday, board and job-centre panels outside the BSBL show finance units, the league and the club’s city', () => {
  const club = competitions.FPL.teams[0];
  const { fixture, opponent } = firstHomeGate('FPL', club);
  const options = [12, 18, 26].map(price => runGate(fixture, 1, club, opponent, price, 1, 0, 'FPL'));
  const history = { ...createEmptyCareerHistory(), competitionRulesId: competitions.FPL.id, clubBudgetVersion: 1 };
  const matchday = renderToStaticMarkup(createElement(MatchdayFinancePanel, { history, season: 1, clubId: club.id, city: club.city,
    options, currentPrice: 18, locked: false, onPrice: () => {}, units: true }));
  assert.match(matchday, /18 FU per ticket/);
  assert.match(matchday, /up to 35,000 FU/);
  assert.match(matchday, /Unpriced games use 18 FU/);
  assert.match(matchday, new RegExp(club.city));
  const nabl = competitions.NABL.teams[0];
  const nablGate = firstHomeGate('NABL', nabl);
  const big = renderToStaticMarkup(createElement(MatchdayFinancePanel, { history: { ...history, competitionRulesId: competitions.NABL.id },
    season: 1, clubId: nabl.id, city: nabl.city, options: [runGate(nablGate.fixture, 1, nabl, nablGate.opponent, 18, 1, 0, 'NABL')],
    currentPrice: 18, locked: false, onPrice: () => {}, units: true }));
  assert.match(big, /\d{1,2},\d{3} parking spaces/);
  assert.doesNotMatch(matchday, /£/);

  const board = startBoardEmployment(club, 1, clubGames('FPL', club.id).length, undefined, undefined, 'FU');
  const panel = renderToStaticMarkup(createElement(BoardEmploymentPanel, { board, clubName: club.name, units: true }));
  assert.match(panel, / FU \/ /);
  assert.doesNotMatch(panel, /£/);

  const centre = renderToStaticMarkup(createElement(EmploymentJobCentre, { board: { ...board, review: 'Dismissed', outOfWork: true },
    vacancies: [], formerClub: club.name, nextSeason: 2, league: competitions.FPL.title, units: true,
    onApply: () => {}, onAccept: () => {}, onMenu: () => {}, onExport: () => {} }));
  assert.match(centre, new RegExp(`Season 2 · ${competitions.FPL.title}`));
  assert.doesNotMatch(centre, /British league|£/);
});
