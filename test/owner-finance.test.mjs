import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { createServer } from 'vite';

const vite = await createServer({ configFile:false, appType:'custom', optimizeDeps:{noDiscovery:true,include:[]},
  server:{ middlewareMode:true,watch:null,ws:false } });
after(() => vite.close());
const mod = name => vite.ssrLoadModule('/src/' + name + '.ts');
const { competitions, fixturesForLeague } = await mod('data/competitions');
const { createEmptyCareerHistory } = await mod('types/careerSave');
const { closeOwnerFinance, ownerFinanceLetters, ownerScoutingGrant, ownerLetterBody } = await mod('game/ownerFinance');
const { scoutingAllowance } = await mod('game/regionalScouting');
const { gmMessages, readGMMessage, hasReadGMMessage } = await mod('game/gmCommunications');
const { startNextSeason } = await mod('game/seasonTransition');
const { defaultRoutine } = await mod('game/managerRoutine');
const { getTeamAnnualWages } = await mod('game/contracts');
const { activeClubBudget } = await mod('game/clubBudgets');
const { runGate, gateAmounts } = await mod('game/matchdayFinance');
const { calculateStandings } = await mod('game/calculateStandings');
const { nextPlayoffStage } = await mod('game/seasonProgress');
const { defaultTactics } = await mod('game/tactics');
const { makeLocalSeasonSave, encodeLocalSeasonSave, decodeLocalSeasonSave } = await mod('game/localSave');

const league = competitions.BSBL;
const [team,rival] = league.teams;
const fixtures = fixturesForLeague('BSBL',1);
const fixture = fixtures.find(f => f.homeTeamId === team.id && f.awayTeamId === rival.id);
const gate = runGate(fixture, 1, team, rival, 18);
const payroll = getTeamAnnualWages(team);
const transfer = { season:1, game:4, playerId:'yesterday', playerName:'Yesterday Player', kind:'permanent',
  from:team.id, to:rival.id, fromName:team.name, toName:rival.name, annualWage:90000, fee:42000, minutes:18 };
const before = { ...createEmptyCareerHistory(), clubBudgetVersion:1, competitionRulesId:league.id,
  boardEmployment:{ clubId:team.id, season:1, targetWins:8, wageBudget:payroll + 100000 },
  matchdayReceipts:[gate], transferMarket:{ version:1, clubId:team.id, season:1, serial:0, bids:[], calls:{}, races:[], moves:[transfer,transfer] } };

test('annual statement preserves partial receipts; controlled allocations do not add a second wage grant', () => {
  const after = { ...before, matchdayWageAward:{ clubId:team.id,amount:1000 } };
  const baseline = scoutingAllowance(team,after,2);
  const history = closeOwnerFinance({ before,after,closingTeam:team,nextTeam:team,season:1,wins:10,dismissed:false });
  const [letter] = ownerFinanceLetters(history);
  assert.equal(letter.gate.fixtures,1);
  assert.equal(letter.gate.net,gateAmounts(gate).net);
  assert.deepEqual(letter.transfer,{ received:42000,paid:0,moves:1 });
  assert.equal(letter.closingPayroll,payroll);
  assert.equal(letter.gateWageBonus,1000);
  assert.equal(letter.decision,'approved');
  assert.ok(letter.arenaGrant > 0 && letter.scoutingGrant > 0);
  assert.equal(history.arenas[team.id].balance,85000 + letter.arenaGrant);
  assert.deepEqual(activeClubBudget(team,history),activeClubBudget(team,after));
  assert.equal(scoutingAllowance(team,history,2).limit,baseline.limit + letter.scoutingGrant);
  assert.equal(ownerScoutingGrant(history,team.id,3),0);
  assert.equal(ownerScoutingGrant(history,rival.id,2),0);
  assert.strictEqual(closeOwnerFinance({ before,after:history,closingTeam:team,nextTeam:team,season:1,wins:10,dismissed:false }),history);
  assert.match(ownerLetterBody(letter,n=>String(n)),/not total profit or loss/);
  assert.match(ownerLetterBody(letter,n=>String(n)),/No previous comparable owner statement/);
  assert.equal(history.matchdayReceipts, after.matchdayReceipts);
  assert.equal(history.transferMarket, after.transferMarket);
});

test('legacy, losing-target, and overspending outcomes cannot mint unrestricted cash', () => {
  const run = (data, wins) => ownerFinanceLetters(closeOwnerFinance({
    before:data,after:data,closingTeam:team,nextTeam:team,season:1,wins,dismissed:false,
  }))[0];
  const full=run(before,8), reduced=run(before,7), legacy=run({...before,clubBudgetVersion:undefined},8);
  const tight=run({...before,boardEmployment:{...before.boardEmployment,wageBudget:payroll-1}},8);
  assert.equal(full.arenaGrant + full.scoutingGrant, 2 * (reduced.arenaGrant + reduced.scoutingGrant));
  assert.equal(legacy.decision,'no-board-budget');
  assert.equal(legacy.arenaGrant+legacy.scoutingGrant,0);
  assert.equal(tight.decision,'over-budget');
  assert.equal(tight.arenaGrant+tight.scoutingGrant,0);
  assert.equal(ownerScoutingGrant({ownerFinance:[{...full,scoutingGrant:100000},null]},team.id,2),0);
  assert.deepEqual(ownerFinanceLetters(createEmptyCareerHistory()),[]);
});

test('second annual letter compares opening allocations and a reserves-first owner grants less without moving wage funds', () => {
  const close = (data, season) => closeOwnerFinance({
    before: { ...data,boardEmployment:{...before.boardEmployment,season} },
    after:data,closingTeam:team,nextTeam:team,season,wins:10,dismissed:false,
  });
  const yearOne=close(before,1);
  const first=ownerFinanceLetters(yearOne)[0];
  const next=ownerFinanceLetters(close(yearOne,2)).at(-1);
  assert.deepEqual(next.prior,{ signingLimit:first.nextWageLimit,arenaGrant:first.arenaGrant,scoutingGrant:first.scoutingGrant });
  assert.match(ownerLetterBody(next,String),/Compared with the Season 2 allocations/);
  const funded = (priority) => close({...yearOne,ownerFinance:[{...first,priority}]},2);
  const reserves=ownerFinanceLetters(funded('Reserves first')).at(-1);
  const facilities=ownerFinanceLetters(funded('Facilities first')).at(-1);
  assert.equal(reserves.nextWageLimit,facilities.nextWageLimit);
  assert.ok(reserves.arenaGrant + reserves.scoutingGrant < facilities.arenaGrant + facilities.scoutingGrant);
  assert.match(ownerLetterBody(reserves,String),/No reserve balance is tracked/);
});

test('completed season emits exactly one saved board email after rollover and not before', () => {
  const score=(f,winnerTeamId)=>({fixtureId:f.id,homeTeamId:f.homeTeamId,awayTeamId:f.awayTeamId,
    homeScore:winnerTeamId===f.homeTeamId?82:78,awayScore:winnerTeamId===f.awayTeamId?82:78,winnerTeamId,topPerformers:[],matchupLabel:'Budget result'});
  const regularResults=fixtures.map(f=>score(f,f.awayTeamId===team.id?f.awayTeamId:f.homeTeamId));
  const standings=calculateStandings(league.teams,regularResults,{drawSeed:'813:1'});
  const playoffResults=[];
  for(let i=0;i<10;i++){
    const stage=nextPlayoffStage(standings,playoffResults);
    if(!stage.length)break;
    playoffResults.push(...stage.map(f=>score(f,f.homeTeamId)));
  }
  const args={season:1,history:before,team,routine:defaultRoutine,standings,regularResults,playoffResults,
    remainingRegularGames:0,matchInProgress:false,talentSeed:813};
  const next=startNextSeason(args);
  assert.ok(next);
  assert.equal(startNextSeason({...args,history:next.history}),null);
  const [row]=ownerFinanceLetters(next.history);
  assert.equal(row.season,1);
  const clock={season:2,day:0,clubGamesPlayed:0};
  assert.equal(gmMessages(next.history,next.team,{...clock,season:1}).filter(m=>m.id.startsWith('owner-finance:')).length,0);
  const save=makeLocalSeasonSave([],defaultTactics,[],next.team.id,'Balanced',null,next.team,[],[],813,0,
    {currentSeason:next.season,careerPhase:'Regular Season',careerHistory:next.history},defaultRoutine);
  const roundTrip=decodeLocalSeasonSave(encodeLocalSeasonSave(save)).careerHistory;
  const letters=gmMessages(roundTrip,next.team,clock,undefined,n=>String(n)).filter(m=>m.id.startsWith('owner-finance:'));
  assert.equal(letters.length,1);
  assert.match(letters[0].subject,/financial review and new budget/);
  assert.match(letters[0].body,/42000 received/);
  const seen=readGMMessage(roundTrip,letters[0].id);
  assert.equal(hasReadGMMessage(seen,letters[0].id),true);
  assert.equal(gmMessages(seen,rival,clock).some(m=>m.id.startsWith('owner-finance:')),false);
});
