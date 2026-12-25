import assert from 'node:assert/strict';
import {test,after} from 'node:test';
import {createServer} from 'vite';
const vite=await createServer({configFile:false,appType:'custom',optimizeDeps:{noDiscovery:true,include:[]},server:{middlewareMode:true,watch:null,ws:false}});
after(()=>vite.close());
const economy=await vite.ssrLoadModule('/src/game/leagueEconomyReference.ts');
const {competitions,openingWorldClubSnapshot}=await vite.ssrLoadModule('/src/data/competitions.ts');
const {getPlayerContract,getTeamAnnualWages}=await vite.ssrLoadModule('/src/game/contracts.ts');
const {getSigningWageLimit,validContractTerms}=await vite.ssrLoadModule('/src/game/freeAgents.ts');
const {economyReference,referenceGameUnitRange,gameUnitsToLocalMinor,auditLeaguePayroll,nblCapScenario,slbNetPaymentGuide,hypotheticalOrdinaryOpsPayroll}=economy;
const ops=economyReference('OPS'), nba=economyReference('NABL'), slb=economyReference('BSBL');
test('real published references stay in native minor units; unsupported markets fail closed',()=>{
 assert.equal(ops.teamCapMinor,216735892);
 assert.equal(ops.teamFloorMinor,195064253);
 assert.equal(ops.ordinaryPlayerMinimumMinor,8294837);
 assert.deepEqual(ops.marqueeCapChargeMinor,[26756009,35674834,44593503,53512173]);
 assert.equal(nba.teamCapMinor,16496100000);
 assert.equal(nba.teamFloorMinor,14846500000);
 assert.equal(nba.model,'soft-cap-with-exceptions');
 assert.equal(nba.ordinaryPlayerMinimumMinor,null,'missing official current scale is not invented');
 assert.equal(nba.historicalMinimum.referenceSeason,'2025–26');
 assert.equal(slb.teamCapMinor,null);assert.equal(slb.ordinaryPlayerMinimumMinor,null);
 assert.deepEqual(slb.grossGuideMinor,[101895000,139020000]);
 assert.deepEqual(slb.netDeclaredThresholdsMinor,[50000000,80000000]);
 assert.equal(economyReference('JPL'),undefined);
 assert.equal(economyReference('IBL'),undefined);
 assert.equal(economyReference('constructor'),undefined);
});
test('fixed game conversion is explicit; no rounding over cap or under minimum',()=>{
 const nblCap=referenceGameUnitRange(ops.teamCapMinor,'AUD');
 const nblMin=referenceGameUnitRange(ops.ordinaryPlayerMinimumMinor,'AUD');
 assert.equal(nblCap.localMinorPerGameUnit,195);
 assert.equal(nblCap.exact,false);
 assert.ok(gameUnitsToLocalMinor(nblCap.lowerGameUnits,'AUD')<=ops.teamCapMinor);
 assert.ok(gameUnitsToLocalMinor(nblMin.upperGameUnits,'AUD')>=ops.ordinaryPlayerMinimumMinor);
 assert.equal(referenceGameUnitRange(nba.teamCapMinor,'USD').lowerGameUnits,131968800);
 assert.equal(gameUnitsToLocalMinor(220000,'AUD'),42900000);
 assert.throws(()=>referenceGameUnitRange(-1,'AUD'));
 assert.throws(()=>gameUnitsToLocalMinor(12.5,'GBP'));
});
test('read-only payroll audit matches actual stock contracts without claiming cap compliance',t=>{
 for(const league of ['BSBL','NABL','OPS']){
  const clubs=openingWorldClubSnapshot('balanced-v1',[league]).map(x=>x.club);
  const before=JSON.stringify(clubs),audit=auditLeaguePayroll(league,clubs);
  assert.equal(audit.capChargeKnown,false);
  assert.ok(audit.medianPlayerAnnualGameUnits>0&&audit.medianClubAnnualGameUnits>0);
  for(const row of audit.clubs){
   const club=clubs.find(c=>c.id===row.clubId);
   assert.equal(row.annualCashGameUnits,getTeamAnnualWages(club));
   assert.equal(row.generatedContracts+row.explicitContracts,row.registeredPlayers);
   assert.deepEqual(row.wages,club.roster.map(p=>getPlayerContract(p,club).annualWage));
  }
  assert.equal(JSON.stringify(clubs),before);
  t.diagnostic(JSON.stringify({recipe:'balanced-v1',league,medianPlayer:audit.medianPlayerAnnualGameUnits,medianTeam:audit.medianClubAnnualGameUnits,clubs:audit.clubs.length}));
 }
 const other=auditLeaguePayroll('JPL',competitions.JPL.teams);
 assert.equal(other.reference,null);assert.ok(other.clubs.every(r=>r.annualCashLocalMinor===null));
});
test('ordinary and marquee charge scenarios keep cash and cap numbers separate; unknowns remain unknown',()=>{
 const rows=[{id:'a',kind:'ordinary',annualCashMinor:42900000,capChargeMinor:45000000},
 {id:'b',kind:'marquee',annualCashMinor:130000000,assumedEligible:true,slot:1}];
 const ledger=nblCapScenario(rows);
 assert.equal(ledger.knownCashMinor,172900000);assert.equal(ledger.knownCapMinor,71756009);
 assert.equal(ledger.referenceComparison,'at-or-below-reference-cap');
 assert.equal(ledger.cashComparison,'cash-below-reference-floor');
 const unknown=nblCapScenario([...rows,{id:'c',kind:'ordinary',annualCashMinor:null,capChargeMinor:null}]);
 assert.equal(unknown.unknownCash,1);assert.equal(unknown.unknownCap,1);
 assert.equal(unknown.referenceComparison,'incomplete');assert.equal(unknown.cashComparison,'incomplete');
 assert.throws(()=>nblCapScenario([...rows,{id:'d',kind:'marquee',annualCashMinor:10,slot:1,assumedEligible:true}]));
 assert.throws(()=>nblCapScenario([{id:'x',kind:'marquee',annualCashMinor:10,slot:2,assumedEligible:false}]));
 assert.throws(()=>nblCapScenario([{id:'x',kind:'ordinary',annualCashMinor:-1,capChargeMinor:0}]));
});
test('SLB guide requires net declared player payments; no payroll cap or nationality inference',()=>{
 assert.equal(slbNetPaymentGuide(null),null);
 assert.deepEqual([49999999,50000000,80000000,80000001].map(n=>slbNetPaymentGuide(n).nonNationalGameGuide),[6,5,5,4]);
 assert.throws(()=>slbNetPaymentGuide(-1));
});
test('counterfactual ordinary OPS allocation has legal-unit envelope and deterministic value variety; never changes contracts',()=>{
 const stock=competitions.OPS.teams[0];
 const prior=JSON.stringify(stock);
 // Fictional study only: stripped commitments on a disposable copy, not a saved real career.
 const team={...stock,roster:stock.roster.map(({contract,nextSeasonContract,loan,...p})=>p),loanedOut:undefined};
 const preview=hypotheticalOrdinaryOpsPayroll(team);
 assert.equal(preview.kind,'hypothetical-ordinary-ops');
 assert.ok(preview.targetLocalMinor>=ops.teamFloorMinor&&preview.targetLocalMinor<=ops.teamCapMinor);
 assert.equal(preview.rows.reduce((s,r)=>s+r.annualGameUnits,0),preview.targetGameUnits);
 assert.ok(preview.rows.every(r=>r.annualLocalMinor>=ops.ordinaryPlayerMinimumMinor&&r.annualGameUnits%1000===0));
 assert.deepEqual(hypotheticalOrdinaryOpsPayroll(team),preview);
 assert.equal(JSON.stringify(stock),prior);
 // Equal skill/role players do not all cost the same; a promising starter can be a bargain.
 const example={...team,roster:Array.from({length:12},(_,i)=>({...team.roster[0],id:'synthetic-'+i,overall:75,potential:80,role:'Rotation'}))};
 assert.ok(new Set(hypotheticalOrdinaryOpsPayroll(example).rows.map(r=>r.annualGameUnits)).size>1);
 const signed={...team,roster:team.roster.map((p,i)=>i===0?{...p,contract:{annualWage:20000,yearsRemaining:2,status:'Secure'}}:p)};
 assert.throws(()=>hypotheticalOrdinaryOpsPayroll(signed),/unsigned fictional roster/);
 assert.equal(signed.roster[0].contract.annualWage,20000);
 assert.throws(()=>hypotheticalOrdinaryOpsPayroll(team,preview.ceilingGameUnits+1000));
 assert.throws(()=>hypotheticalOrdinaryOpsPayroll({...team,roster:Array.from({length:32},(_,i)=>({...team.roster[0],id:'too-many-'+i}))},preview.floorGameUnits));
 // The existing game's constraints remain intentionally unchanged; the study is not a released economy.
 assert.equal(validContractTerms({annualWage:1001000,yearsRemaining:1,promisedMinutes:8}),false);
 assert.ok(getSigningWageLimit(stock)>0);
});
