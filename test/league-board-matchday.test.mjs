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
const { CurrencyContext } = await vite.ssrLoadModule('/src/components/useCurrency.ts');
const { currencyFor } = await load('game/currency');
const { clubArena } = await load('data/clubCulture');

/** Renders a panel the way the app does: inside the career's display currency, the league's own by default. */
const renderIn = (league, element) => renderToStaticMarkup(createElement(CurrencyContext.Provider, { value: currencyFor('league', league).code }, element));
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

test('every club in every league gets a board brief that survives a save round trip and reads in its league’s currency', () => {
  for (const league of leagueKeys) for (const club of competitions[league].teams) {
    const total = clubGames(league, club.id).length;
    const board = startBoardEmployment(club, 1, total);
    assert.equal(board.totalGames, total);
    assert.ok(board.targetWins >= 1 && board.targetWins <= total, `${league} ${club.id} target`);
    // Stored on one scale, written in pounds; the display currency is applied when the letter is shown.
    assert.match(board.ledger[0].message, /£\d/, `${league} ${club.id} stored brief`);
    const { symbol, boardLetter } = currencyFor('league', league);
    const shown = boardLetter(board.ledger[0].message);
    assert.ok(shown.includes(symbol), `${league} ${club.id} shown in ${symbol}`);
    if (symbol !== '£') assert.doesNotMatch(shown, /£/, `${league} ${club.id} no pounds`);
    assert.deepEqual(normaliseBoardEmployment(JSON.parse(JSON.stringify(board))), board, `${league} ${club.id} restore`);
  }
});

test('a board letter written in finance units by the December 2026 candidate still reads as money', () => {
  const euro = currencyFor('league', 'FPL');
  assert.equal(euro.boardLetter('Player payroll is 12,000 FU above the board ceiling. Get it to 1,000,000 FU or below.'),
    `Player payroll is ${euro.exact(12_000)} above the board ceiling. Get it to ${euro.exact(1_000_000)} or below.`);
  assert.equal(currencyFor('league', 'BSBL').boardLetter('annual player wage ceiling £1,590,000.'), 'annual player wage ceiling £1,590,000.');
  assert.equal(euro.boardLetter('12 wins from 30 games; no amounts here.'), '12 wins from 30 games; no amounts here.');
});

test('a board outside the BSBL warns about wages, dismisses at season close and offers a job in the same league', () => {
  const team = { ...competitions.NABL.teams[0], reputation: 86 };
  const rival = competitions.NABL.teams[1];
  const total = clubGames('NABL', team.id).length;
  const games = (count, wins) => Array.from({ length: count }, (_, i) => ({ fixtureId: `n-${i}`, homeTeamId: team.id, awayTeamId: rival.id,
    winnerTeamId: i < wins ? team.id : rival.id }));
  const overspent = { ...startBoardEmployment(team, 1, total), wageBudget: getTeamAnnualWages(team) - 200_000 };
  const notice = reviewBoardEmployment(overspent, team, games(10, 6), false).ledger.find(row => row.kind === 'Wage warning');
  assert.match(notice.message, /£200,000 above the board ceiling/);
  assert.match(currencyFor('league', 'NABL').boardLetter(notice.message), /\$250,000 above the board ceiling/);

  const brief = startBoardEmployment(team, 1, total);
  const warned = reviewBoardEmployment(brief, team, games(40, 4), false);
  assert.ok(warned.ledger.some(row => row.kind === 'Warning'));
  const closed = reviewBoardEmployment(warned, team, games(total, 10), true);
  assert.equal(closed.review, 'Dismissed');
  assert.equal(closed.outOfWork, true);
  const vacancies = boardJobCandidates(closed, competitions.NABL.teams);
  assert.ok(vacancies.length > 0 && vacancies.every(v => competitions.NABL.teams.some(t => t.id === v.clubId)));
  const rescue = vacancies.find(v => v.rescue);
  const club = competitions.NABL.teams.find(t => t.id === rescue.clubId);
  const hired = acceptBoardJob(applyBoardJob(closed, competitions.NABL.teams, rescue.clubId), competitions.NABL.teams, rescue.clubId, 2,
    clubGames('NABL', club.id).length);
  assert.equal(hired.clubId, club.id);
  assert.match(hired.ledger[0].message, /£\d/);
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
    boardEmployment: startBoardEmployment(managed, 1, total) };
  const input = { season: 1, team: managed, history, regularResults, playoffResults, standings, remainingRegularGames: 0,
    matchInProgress: false, routine: defaultRoutine, talentSeed: 813, clubs };
  assert.equal(startNextSeason(input), null);
  const next = startNextSeason({ ...input, dismissed: true });
  assert.ok(next);
  assert.equal(next.season, 2);
  assert.ok(next.team.roster.length >= 8);
  assert.equal(next.team.roster[0].id, managed.roster[0].id);
});

test('matchday, board and job-centre panels outside the BSBL show the league’s currency, the league and the club’s arena', () => {
  const club = competitions.FPL.teams[0];
  const { fixture, opponent } = firstHomeGate('FPL', club);
  const options = [12, 18, 26].map(price => runGate(fixture, 1, club, opponent, price, 1, 0, 'FPL'));
  const history = { ...createEmptyCareerHistory(), competitionRulesId: competitions.FPL.id, clubBudgetVersion: 1 };
  const matchday = renderIn('FPL', createElement(MatchdayFinancePanel, { history, season: 1, team: club,
    options, currentPrice: 18, locked: false, onPrice: () => {},
    forecast: price => runGate(fixture, 1, club, opponent, price, 1, 0, 'FPL') }));
  assert.match(matchday, /€20\.70 per ticket/);
  assert.match(matchday, /Custom ticket price/);
  assert.match(matchday, /Projected [\d,]+ of [\d,]+ seats/);
  assert.match(matchday, /up to €40,250/);
  assert.match(matchday, /Unpriced games use €20\.70/);
  assert.ok(matchday.includes(clubArena(club)), 'names the club’s arena, or its city');
  assert.doesNotMatch(matchday, /£| FU/);
  const nabl = competitions.NABL.teams[0];
  const nablGate = firstHomeGate('NABL', nabl);
  const big = renderIn('NABL', createElement(MatchdayFinancePanel, { history: { ...history, competitionRulesId: competitions.NABL.id },
    season: 1, team: nabl, options: [runGate(nablGate.fixture, 1, nabl, nablGate.opponent, 18, 1, 0, 'NABL')],
    currentPrice: 18, locked: false, onPrice: () => {},
    forecast: price => runGate(nablGate.fixture, 1, nabl, nablGate.opponent, price, 1, 0, 'NABL') }));
  assert.match(big, /\d{1,2},\d{3} parking spaces/);
  assert.match(big, /\$22\.50 per ticket/);

  const board = startBoardEmployment(club, 1, clubGames('FPL', club.id).length);
  const panel = renderIn('FPL', createElement(BoardEmploymentPanel, { board, clubName: club.name }));
  assert.match(panel.replace(/<\/?b>/g, ''), /Player wages: €[\d,]+ \/ €[\d,]+ per year/);
  assert.match(panel, /annual player wage ceiling €[\d,]+/);
  assert.doesNotMatch(panel, /£| FU/);

  const other = competitions.FPL.teams.find(({ id }) => id !== club.id);
  const centre = renderIn('FPL', createElement(EmploymentJobCentre, { board: { ...board, review: 'Dismissed', outOfWork: true },
    vacancies: [{ clubId: other.id, teamName: other.name, description: 'Rebuild brief.' }], teams: competitions.FPL.teams,
    formerClub: club.name, nextSeason: 2, league: competitions.FPL.title,
    onApply: () => {}, onAccept: () => {}, onMenu: () => {}, onExport: () => {} }));
  assert.match(centre, new RegExp(`Season 2 · ${competitions.FPL.title}`));
  assert.match(centre, /gm-job-card[^>]*style="[^"]*--club-accent[^>]*><header>.*?<img[^>]*src="[^"]+"/s, 'a vacancy shows its club’s colours and crest');
  assert.ok(centre.includes(`Apply to ${other.name}`));
  assert.doesNotMatch(centre, /British league|£| FU/);
});
