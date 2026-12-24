import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { createServer } from 'vite';
const vite = await createServer({configFile:false,appType:'custom',optimizeDeps:{noDiscovery:true,include:[]},server:{middlewareMode:true,watch:null,ws:false}});
after(() => vite.close());
const load = path => vite.ssrLoadModule('/src/' + path + '.ts');
const { confirmTicketPrice, gateAmounts, gateReinvestment, gateTotals, nextHomeGate, readGateLedger,
  rollMatchdaySeason, runGate, settleGate, ticketPriceFor } = await load('game/matchdayFinance');
const { activeClubBudget } = await load('game/clubBudgets');
const { createEmptyCareerHistory } = await load('types/careerSave');
const { competitions } = await load('data/competitions');
const { saveFanConsultation } = await load('game/fanFeed');
const { makeLocalSeasonSave, encodeLocalSeasonSave, decodeLocalSeasonSave } = await load('game/localSave');
const { defaultRoutine } = await load('game/managerRoutine');
const { defaultTactics } = await load('game/tactics');
const bsbl = competitions.BSBL;
const club = bsbl.teams.find(team => team.id === 'bristol-breakers');
const london = bsbl.teams.find(team => team.id === 'london-lionsgate');
const nottingham = bsbl.teams.find(team => team.id === 'nottingham-outlaws');
const opponent = { ...nottingham, reputation: 70 };
const history = { ...createEmptyCareerHistory(), competitionRulesId: bsbl.id, clubBudgetVersion: 1 };
const fixture = { id:'fixture-1',homeTeamId:club.id,awayTeamId:opponent.id,round:1 };
const key = { season:1,clubId:club.id,fixtureId:fixture.id };

test('with the same teams, cheap tickets fill more seats but medium tickets earn more; higher demand can justify premium', () => {
  const gates = [12,18,26].map(price => runGate(fixture, 1, club, opponent, price));
  assert.deepEqual(gates.map(g => g.attendance), [1950,1600,980]);
  assert.deepEqual(gates.map(g => gateAmounts(g).income), [23400,28800,25480]);
  assert.deepEqual(gates.map(g => gateAmounts(g).net), [18399,23760,20068]);
  const premier = { ...club, reputation: 95 };
  const marquee = { ...opponent, reputation: 95 };
  assert.ok(gateAmounts(runGate(fixture,1,premier,marquee,26)).net > gateAmounts(runGate(fixture,1,premier,marquee,18)).net);
});

test('parking is a venue split; away games and neutral games earn nothing for the managed club', () => {
  const home = team => runGate({ ...fixture, homeTeamId: team.id, awayTeamId: club.id },1,team,club,18);
  assert.equal(gateAmounts(home(london)).parking, 0);
  assert.equal(gateAmounts(home(nottingham)).parking, gateAmounts(home(nottingham)).parkingGross);
  const bristol = runGate(fixture,1,club,opponent,18);
  assert.equal(gateAmounts(bristol).parking * 2, gateAmounts(bristol).parkingGross);
  assert.equal(runGate(fixture,1,opponent,club,18),undefined);
  assert.equal(runGate({ ...fixture,neutralVenue:true },1,club,opponent,18),undefined);
  assert.equal(nextHomeGate([{ ...fixture,neutralVenue:true },fixture],club.id),fixture);
});

test('fan consultation never sets a ticket price, selection is fixture-scoped, and the same receipt cannot pay twice', () => {
  const consultation = saveFanConsultation(history,{ ticket:26,parking:'regular',event:'regular' },1);
  assert.equal(ticketPriceFor(consultation.matchdayTicket,key),18);
  assert.equal(confirmTicketPrice(consultation,fixture,1,club.id,'old-id',12),consultation);
  assert.equal(confirmTicketPrice(consultation,fixture,1,club.id,fixture.id,12,fixture.id),consultation);
  const plan = confirmTicketPrice(consultation,fixture,1,club.id,fixture.id,12);
  assert.equal(ticketPriceFor(plan.matchdayTicket,key),12);
  assert.equal(ticketPriceFor(plan.matchdayTicket,{ ...key,season:2 }),18);
  const gate = runGate(fixture,1,club,opponent,12);
  const ledger = settleGate(undefined,gate);
  assert.equal(settleGate(ledger,{ ...gate,price:26 }),ledger);
  const save = makeLocalSeasonSave([],defaultTactics,[],club.id,'Balanced',null,club,[],[],813,0,
    {currentSeason:1,careerPhase:'Regular Season',careerHistory:{ ...plan, matchdayReceipts: ledger }},defaultRoutine);
  const restored = decodeLocalSeasonSave(encodeLocalSeasonSave(save));
  assert.deepEqual(readGateLedger(restored.careerHistory),ledger);
  assert.deepEqual(readGateLedger({...history,matchdayReceipts:[{ ...gate,attendance:99_999 },gate,gate]}),ledger);
});

test('reinvestment is one season, never negative, capped, club-scoped, and preserves legacy budgets', () => {
  const gate = runGate(fixture,1,club,opponent,18);
  const ledger = Array.from({ length: 11 },(_,i) => ({ ...gate, fixtureId: `fixture-${i}` }));
  const withReceipts = { ...history, matchdayReceipts: ledger };
  const rolled = rollMatchdaySeason(withReceipts,1,club.id);
  assert.equal(gateReinvestment(-10),0);
  assert.equal(rolled.matchdayWageAward.amount,35_000);
  assert.equal(gateReinvestment(gateTotals([gate]).net),3564);
  assert.equal(activeClubBudget(club,rolled).modelLimit,activeClubBudget(club,withReceipts).modelLimit+35_000);
  assert.equal(activeClubBudget(opponent,rolled).matchdayAllowance,0);
  assert.equal(rollMatchdaySeason(rolled,2,club.id).matchdayWageAward,undefined);
  assert.equal(rollMatchdaySeason({...withReceipts,clubBudgetVersion:undefined},1,club.id).matchdayWageAward,undefined);
});

test('custom whole-pound ticket prices survive the ledger, react to demand and remain bounded', () => {
  const custom = 21;
  const plan = confirmTicketPrice(history,fixture,1,club.id,fixture.id,custom);
  assert.equal(ticketPriceFor(plan.matchdayTicket,key),custom);
  for (const invalid of [0,-5,151,Infinity,NaN,12.5,'21']) {
    assert.equal(confirmTicketPrice(history,fixture,1,club.id,fixture.id,invalid),history);
    assert.equal(runGate(fixture,1,club,opponent,invalid),undefined);
  }
  const low = runGate(fixture,1,club,opponent,custom,1,0,'BSBL',0);
  const high = runGate(fixture,1,club,opponent,custom,1,0,'BSBL',1);
  assert.ok(high.attendance > low.attendance);
  assert.equal(gateAmounts(high).income, high.attendance*custom);
  assert.ok(runGate(fixture,1,club,opponent,150).attendance < high.attendance / 10);
  const ledger = settleGate(undefined,low);
  assert.equal(settleGate(ledger,high),ledger);
  const save = makeLocalSeasonSave([],defaultTactics,[],club.id,'Balanced',null,club,[],[],813,0,
    {currentSeason:1,careerPhase:'Regular Season',careerHistory:{ ...plan, matchdayReceipts:ledger }},defaultRoutine);
  const restored = decodeLocalSeasonSave(encodeLocalSeasonSave(save));
  assert.equal(ticketPriceFor(restored.careerHistory.matchdayTicket,key),custom);
  assert.deepEqual(readGateLedger(restored.careerHistory),ledger);
});

test('relative attendance changes with fictional league prestige and club reputation', () => {
  const price = 21;
  const basic = runGate(fixture,1,club,opponent,price,1,0,'BSBL');
  const major = runGate(fixture,1,club,opponent,price,1,0,'NABL');
  const popular = runGate(fixture,1,{...club,reputation:95},opponent,price);
  assert.ok(major.attendance/major.seats > basic.attendance/basic.seats);
  assert.ok(popular.attendance/basic.seats > basic.attendance/basic.seats);
});

test('adding seats does not attract fans; it can admit existing demand above a sold-out capacity', () => {
  const base=runGate(fixture,1,club,opponent,18);
  const bigger=runGate(fixture,1,club,opponent,18,2,650);
  assert.ok(bigger.seats>base.seats);
  assert.equal(bigger.interestedFans,base.interestedFans);
  assert.equal(bigger.attendance,base.attendance);
  assert.equal(gateAmounts(bigger).income,gateAmounts(base).income);
  assert.ok(gateAmounts(bigger).net<gateAmounts(base).net);
  const soldOut=runGate(fixture,1,{...club,reputation:95},{...opponent,reputation:95},12);
  const expanded=runGate(fixture,1,{...club,reputation:95},{...opponent,reputation:95},12,2,650);
  assert.ok(soldOut.interestedFans>soldOut.seats);
  assert.equal(expanded.interestedFans,soldOut.interestedFans);
  assert.equal(expanded.attendance,expanded.interestedFans);
  assert.ok(expanded.attendance>soldOut.attendance);
});

test('historical settled receipts retain old attendance and net without claiming unavailable demand data', () => {
  const { demandVersion, interestedFans, ...legacy } = runGate(fixture,1,club,opponent,18,2);
  legacy.attendance = legacy.seats;
  const newGate=runGate({...fixture,id:'next-match'},1,club,opponent,18,2);
  const ledger=[legacy,newGate];
  assert.deepEqual(readGateLedger({...history,matchdayReceipts:ledger}),ledger);
  assert.deepEqual(readGateLedger({...history,matchdayReceipts:[{...newGate,attendance:newGate.attendance+1}]}),[]);
  assert.strictEqual(settleGate(ledger,{...newGate,attendance:newGate.attendance}),ledger);
  assert.equal(gateTotals(ledger).net,gateAmounts(legacy).net+gateAmounts(newGate).net);
});
