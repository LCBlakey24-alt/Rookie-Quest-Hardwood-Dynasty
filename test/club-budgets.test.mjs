import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import { after, test } from 'node:test';
import { createServer } from 'vite';

const vite = await createServer({configFile:false,appType:'custom',optimizeDeps:{noDiscovery:true,include:[]},server:{middlewareMode:true,watch:null,ws:false}});
after(() => vite.close());
const mod = path => vite.ssrLoadModule('/src/' + path + '.ts');
const { competitions, fixturesForLeague } = await mod('data/competitions');
const { gateAmounts, gateReinvestment, runGate } = await mod('game/matchdayFinance');
const { activeClubBudget, openingClubBudget, settleClubBudget } = await mod('game/clubBudgets');
const { baseReplacementWageLimit, establishMarketBaseline, replacementWageLimit, signFromMarket } = await mod('game/freeAgentMarket');
const { canSubmitFreeAgentOffer, getSigningWageLimit } = await mod('game/freeAgents');
const { createEmptyCareerHistory } = await mod('types/careerSave');
const { startBoardEmployment, acceptBoardJob, boardJobCandidates, applyBoardJob } = await mod('game/boardEmployment');
const { startNextSeason } = await mod('game/seasonTransition');
const { calculateStandings } = await mod('game/calculateStandings');
const { nextPlayoffStage } = await mod('game/seasonProgress');
const { defaultRoutine } = await mod('game/managerRoutine');
const { defaultTactics } = await mod('game/tactics');
const { makeLocalSeasonSave, encodeLocalSeasonSave, decodeLocalSeasonSave } = await mod('game/localSave');
const { previewClubAppointment, transferClubOffice } = await mod('game/clubAppointment');
const { getPlayerContract } = await mod('game/contracts');
const bsbl = competitions.BSBL;
const london = bsbl.teams.find(team=>team.name==='London Lionsgate');
const nottingham = bsbl.teams.find(team=>team.name==='Nottingham Outlaws');
const chicago = competitions.NABL.teams.find(team=>team.name==='Chicago Railhawks');
const historyFor = (team,rules=bsbl.id) => establishMarketBaseline({
  ...createEmptyCareerHistory(), competitionRulesId:rules, clubBudgetVersion:1,
},team);

test('every stock offer matches the enforced starting allowance; reputation and ring-fenced markets change the budget', () => {
  for(const league of Object.values(competitions)) for(const team of league.teams) {
    const offer=openingClubBudget(team,league.id);
    const saved=historyFor(team,league.id);
    assert.equal(offer.limit,getSigningWageLimit(team,replacementWageLimit(saved,team)),team.name);
    assert.equal(offer.room,offer.limit-offer.payroll,team.name);
  }
  assert.equal(openingClubBudget(nottingham,bsbl.id).limit,1_656_000);
  assert.equal(openingClubBudget(london,bsbl.id).limit,2_074_000);
  assert.equal(openingClubBudget(chicago,competitions.NABL.id).limit,2_678_000);
  const custom={...london,reputation:55,roster:nottingham.roster};
  assert.equal(openingClubBudget(custom,bsbl.id).limit,getSigningWageLimit(custom,replacementWageLimit(historyFor(custom),custom)));
  assert.ok(openingClubBudget(custom,bsbl.id).limit<openingClubBudget(london,bsbl.id).limit);
});

test('actual offers respect the displayed limit without changing legacy budgets or ratcheting the saved baseline', () => {
  const history=historyFor(london);
  const offer=openingClubBudget(london,bsbl.id);
  const player={...london.roster[0],id:'budget-market-qa',name:'Budget Market QA',overall:62,age:25};
  const terms={annualWage:offer.room,yearsRemaining:1,promisedMinutes:18};
  const options={replacementWageLimit:replacementWageLimit(history,london),negotiatedTerms:terms};
  assert.equal(canSubmitFreeAgentOffer(player,london,false,options).wageLimit,offer.limit);
  assert.equal(canSubmitFreeAgentOffer(player,london,false,options).approved,true);
  assert.equal(canSubmitFreeAgentOffer(player,london,false,{...options,negotiatedTerms:{...terms,annualWage:terms.annualWage+1000}}).approved,false);
  const signed=signFromMarket(london,{...history,freeAgentMarket:[{player}]},player.id,false,18,terms);
  assert.ok(signed);
  assert.equal(signed.history.replacementWageLimit,baseReplacementWageLimit(history,london));
  const legacy=establishMarketBaseline({...createEmptyCareerHistory(),competitionRulesId:bsbl.id},london);
  assert.equal(activeClubBudget(london,legacy),undefined);
  assert.equal(replacementWageLimit(legacy,london),offer.payroll);
});

test('season rollover grants growth and a real wage increase that survive a portable save', () => {
  const history=historyFor(london);
  const score=(f,winnerTeamId)=>({fixtureId:f.id,homeTeamId:f.homeTeamId,awayTeamId:f.awayTeamId,
    homeScore:winnerTeamId===f.homeTeamId?82:78,awayScore:winnerTeamId===f.awayTeamId?82:78,winnerTeamId,topPerformers:[],matchupLabel:'Budget result'});
  const regularResults=fixturesForLeague('BSBL',1).map(f=>score(f,f.awayTeamId===london.id?f.awayTeamId:f.homeTeamId));
  const standings=calculateStandings(bsbl.teams,regularResults,{drawSeed:'813:1'});
  const playoffResults=[];
  for(let i=0;i<10;i++){
    const stage=nextPlayoffStage(standings,playoffResults);
    if(!stage.length)break;
    playoffResults.push(...stage.map(f=>score(f,f.homeTeamId)));
  }
  const next=startNextSeason({season:1,history,team:london,routine:defaultRoutine,standings,regularResults,playoffResults,
    remainingRegularGames:0,matchInProgress:false,clubs:bsbl.teams,talentSeed:813});
  assert.ok(next);
  const first=openingClubBudget(london,bsbl.id);
  const funded=activeClubBudget(next.team,next.history);
  // London win the title they were expected to win: three points of reputation, each worth a set amount of budget.
  assert.equal(next.team.reputation,london.reputation+3);
  assert.equal(funded.base,first.base+3*22000);
  assert.equal(funded.leagueBacking,Math.round(funded.base*.02/1000)*1000);
  assert.equal(funded.performanceBonus,Math.round(funded.base*.04/1000)*1000);
  const raise=3*22000+funded.leagueBacking+funded.performanceBonus;
  assert.equal(replacementWageLimit(next.history,next.team),first.limit+raise);
  const board=startBoardEmployment(next.team,2,22,undefined,replacementWageLimit(next.history,next.team));
  assert.equal(board.wageBudget,first.limit+raise);
  const save=makeLocalSeasonSave([],defaultTactics,[],next.team.id,'Balanced',null,next.team,[],[],813,0,
    {currentSeason:2,careerPhase:'Regular Season',careerHistory:{...next.history,boardEmployment:board}},defaultRoutine);
  const restored=decodeLocalSeasonSave(encodeLocalSeasonSave(save));
  assert.deepEqual(activeClubBudget(restored.selectedTeamState,restored.careerHistory),funded);
  assert.equal(activeClubBudget(nottingham,next.history).performanceBonus,0);
  const changed={...next.history,competitionRulesId:competitions.NABL.id};
  assert.equal(activeClubBudget(chicago,changed).growth,0);
  let capped=next.history;
  for(let i=0;i<10;i++)capped=settleClubBudget(capped,bsbl.id,london.id,standings,regularResults);
  assert.equal(activeClubBudget(london,capped).growth,10);
  const noAward=settleClubBudget(capped,bsbl.id,standings.at(-1).teamId,standings,regularResults.map(g=>({...g,homeScore:100,awayScore:50})));
  assert.equal(activeClubBudget(london,noAward).performanceBonus,0);
  assert.equal(activeClubBudget(london,noAward).growth,10);
  const fixture=fixturesForLeague('BSBL',1).find(f=>f.homeTeamId===london.id);
  const opponent=bsbl.teams.find(team=>team.id===fixture.awayTeamId);
  const gate=runGate(fixture,1,london,opponent,18);
  const withGate=startNextSeason({season:1,history:{...history,matchdayReceipts:[gate]},team:london,routine:defaultRoutine,
    standings,regularResults,playoffResults,remainingRegularGames:0,matchInProgress:false,clubs:bsbl.teams,talentSeed:813});
  const reinvested=gateReinvestment(gateAmounts(gate).net);
  assert.ok(reinvested > 0);
  assert.equal(activeClubBudget(withGate.team,withGate.history).matchdayAllowance,reinvested);
  assert.equal(replacementWageLimit(withGate.history,withGate.team),first.limit+raise+reinvested);
  assert.equal(activeClubBudget(nottingham,withGate.history).matchdayAllowance,0);
});

const former = bsbl.teams.find(team => team.id === 'bristol-breakers');
const evolved = { ...nottingham, roster: nottingham.roster.map((p, i) =>
  i === 0 ? { ...p, contract: { ...getPlayerContract(p, nottingham), annualWage: 113_579 } } : p) };
const clubs = bsbl.teams.map(team => team.id === evolved.id ? evolved : team);
const board = { ...startBoardEmployment(former, 1, 22), wins: 8, played: 22, review: 'Dismissed', outOfWork: true };
const eligible = boardJobCandidates(board, clubs).filter(v => v.fit === 'Realistic').slice(0, 2);
const offers = eligible.reduce((state, v) => applyBoardJob(state, clubs, v.clubId), board);
const offeredHistory = {
  ...historyFor(former), replacementWageLimit: 4_000_000,
  boardEmployment: offers,
  leagueBudgetGrowth: { [bsbl.id]: 4 },
  clubBudgetAward: { rules: bsbl.id, clubId: former.id },
  rivalRosters: { [evolved.id]: evolved.roster },
};
const offeredSave = makeLocalSeasonSave([], defaultTactics, [], former.id, 'Balanced', null, former, [], [], 813, 0,
  {currentSeason:2, careerPhase:'Regular Season', careerHistory:offeredHistory}, defaultRoutine);

test('two comeback offers retain exact evolved payroll and independent hiring budgets after export and reload', () => {
  const { careerHistory: history } = decodeLocalSeasonSave(encodeLocalSeasonSave(offeredSave));
  assert.equal(eligible.length, 2);
  const limits = [];
  for (const vacancy of eligible) {
    const team = clubs.find(t => t.id === vacancy.clubId);
    const quote = previewClubAppointment(history, team, 2, 22);
    assert.equal(quote.payroll + quote.signingRoom, quote.limit);
    const appointment = acceptBoardJob(history.boardEmployment, clubs, team.id, 2, 22, quote.backedCeiling);
    const appointed = transferClubOffice(history, former, team, appointment);
    assert.equal(quote.boardTarget, appointment.wageBudget);
    assert.equal(quote.payroll, appointment.payroll);
    assert.equal(quote.limit, getSigningWageLimit(team, replacementWageLimit(appointed, team)));
    const model = activeClubBudget(team, appointed);
    assert.equal(model.growth, 4);
    assert.equal(model.performanceBonus, 0);
    assert.ok(activeClubBudget(former, appointed).performanceBonus > 0);
    assert.equal(quote.limit, openingClubBudget(team, bsbl.id).base + model.leagueBacking);
    limits.push(quote.limit);
  }
  assert.notEqual(limits[0], limits[1]);
  assert.equal(history.replacementWageLimit, 4_000_000);
  const legacy = previewClubAppointment({ ...history, clubBudgetVersion: undefined }, evolved, 2, 22);
  assert.equal(legacy.backedCeiling, undefined);
  assert.equal(legacy.boardTarget, Math.round(legacy.payroll * 1.06));
});

if (process.env.HARDWOOD_JOB_BUDGET_FIXTURE) {
  writeFileSync(process.env.HARDWOOD_JOB_BUDGET_FIXTURE, JSON.stringify(offeredSave));
}
