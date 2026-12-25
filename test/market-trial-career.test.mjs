import assert from 'node:assert/strict';
import {test,after} from 'node:test';
import {createServer} from 'vite';
const vite=await createServer({configFile:false,appType:'custom',optimizeDeps:{noDiscovery:true,include:[]},server:{middlewareMode:true,watch:null,ws:false}});
after(()=>vite.close());
const {competitions,fixturesForLeague,marketTrialOpeningClubs}=await vite.ssrLoadModule('/src/data/competitions.ts');
const {enrollMarketTrial,applyMarketTrial,trialDemand,encodeMarketTrial,decodeMarketTrial,marketTrialPayroll,marketTrialReadiness}=await vite.ssrLoadModule('/src/game/marketTrialCareer.ts');
const {decodeLocalSeasonSave}=await vite.ssrLoadModule('/src/game/localSave.ts');
const {policyOffer}=await vite.ssrLoadModule('/src/game/marketFinancialPolicy.ts');
const {getTeamAnnualWages}=await vite.ssrLoadModule('/src/game/contracts.ts');
const initial=JSON.stringify(competitions);
const enroll=(league,seed=120)=>enrollMarketTrial({optIn:'private-engine-trial-v1',league,seed,managedIndex:0});
function coherent(s){
 const rosterIds=s.clubs.flatMap(c=>c.team.roster.map(p=>p.id)),marketIds=s.market.map(a=>a.player.id);
 assert.equal(new Set([...rosterIds,...marketIds]).size,rosterIds.length+marketIds.length);
 for(const x of marketTrialPayroll(s)){
  assert.equal(x.payroll,x.register.years[0].cash);
  assert.ok(x.register.years.every(y=>y.room>=0));
 }
 assert.ok(s.clubs.every(c=>c.team.roster.length>=8&&c.team.roster.length<=14));
}
test('separate explicit enrollment and valid replayable policy; public old save codec refuses trial',()=>{
 assert.throws(()=>enrollMarketTrial({league:'BSBL',seed:120,managedIndex:0}),/Explicit/);
 assert.throws(()=>enroll('NABL'),/supported/);
 const s=enroll('BSBL');
 assert.equal(marketTrialOpeningClubs('BSBL')[0].roster.length,12);
 assert.equal(JSON.stringify(competitions),initial);
 assert.equal(decodeLocalSeasonSave(encodeMarketTrial(s)),null);
 assert.deepEqual(decodeMarketTrial(encodeMarketTrial(s)),s);
 const payload=JSON.parse(encodeMarketTrial(s));
 payload.policyManifest[0].annualLimit*=2;
 assert.throws(()=>decodeMarketTrial(JSON.stringify(payload)),/manifest mismatch/);
 assert.throws(()=>decodeMarketTrial(JSON.stringify({...payload,version:2})),/Unsupported/);
 coherent(s);
});
test('actual managed demand → offer → immutable signing and explicit renewal, then AI settlement of complete British regular-season schedule',t=>{
 let s=enroll('BSBL');
 const original=JSON.stringify(s);
 const row=s.clubs[0];
 const candidate=s.market.find(a=>policyOffer(a.player,row.team,trialDemand(s,a.player.id),{policy:row.policy}).approved);
 assert.ok(candidate,'at least one actual affordable agent');
 const terms=trialDemand(s,candidate.player.id);
 assert.throws(()=>applyMarketTrial(s,{kind:'sign',playerId:candidate.player.id,terms:{...terms,annualWage:terms.annualWage-1000}}),/demand|bounds/);
 assert.equal(JSON.stringify(s),original);
 s=applyMarketTrial(s,{kind:'sign',playerId:candidate.player.id,terms});
 assert.equal(s.clubs[0].team.roster.at(-1).contract.annualWage,terms.annualWage);
 assert.equal(s.market.some(x=>x.player.id===candidate.player.id),false);
 assert.throws(()=>applyMarketTrial(s,{kind:'sign',playerId:candidate.player.id,terms}),/unavailable/);
 const beforePay=getTeamAnnualWages(s.clubs[0].team);
 s=applyMarketTrial(s,{kind:'regular-season'});
 assert.equal(s.games.length,fixturesForLeague('BSBL',1).length);
 assert.equal(getTeamAnnualWages(s.clubs[0].team),beforePay);
 assert.equal(s.phase,'offseason');coherent(s);
 let renewal;
 for(const player of s.clubs[0].team.roster){
  const offer=trialDemand(s,player.id,true);
  if(!offer)continue;
  try{renewal={id:player.id,terms:offer,state:applyMarketTrial(s,{kind:'renew',playerId:player.id,terms:offer})};break;}catch{}
 }
 assert.ok(renewal,'an actual future affordable term accepted');
 s=renewal.state;
 const player=s.clubs[0].team.roster.find(p=>p.id===renewal.id);
 assert.equal(player.nextSeasonContract.annualWage,renewal.terms.annualWage);
 assert.equal(getTeamAnnualWages(s.clubs[0].team),beforePay);
 const prior=JSON.stringify(s);
 const next=applyMarketTrial(s,{kind:'settle-season'});
 assert.equal(JSON.stringify(s),prior);assert.equal(next.season,2);
 assert.equal(next.clubs[0].team.roster.find(p=>p.id===renewal.id).contract.annualWage,renewal.terms.annualWage);
 assert.equal(next.archive[0].fixtures.length,s.games.length);
 assert.ok(next.changes.some(c=>c.clubId!==next.clubs[0].team.id&&c.kind==='renewed'));
 coherent(next);
 const restored=decodeMarketTrial(encodeMarketTrial(next));assert.deepEqual(restored,next);
 t.diagnostic(JSON.stringify({league:'BSBL',actualFixtures:next.archive[0].fixtures.length,managedSigning:terms.annualWage,renewedWage:renewal.terms.annualWage,aiChanges:next.changes.filter(c=>c.clubId!==next.clubs[0].team.id).length,season:next.season}));
});
test('actual OPS and LPL league-format regular seasons, AI transfers from expired/intake pool, rollover and ledger coherent',t=>{
 for(const league of ['OPS','LPL']){
  let s=enroll(league,441);
  assert.throws(()=>applyMarketTrial(s,{kind:'settle-season'}),/must be completed/);
  s=applyMarketTrial(s,{kind:'regular-season'});
  assert.equal(s.games.length,fixturesForLeague(league,1).length);
  assert.equal(new Set(s.games.map(x=>x.id)).size,s.games.length);
  assert.ok(s.games.every(g=>g.homeScore>0&&g.awayScore>0&&g.homeScore!==g.awayScore));
  const next=applyMarketTrial(s,{kind:'settle-season'});
  coherent(next);assert.equal(next.season,2);
  assert.ok(next.archive[0].cash.every(x=>x.operatingSurplus>=0&&x.charge===(league==='OPS'?x.payroll:null)));
  const shortfalls=marketTrialReadiness(next).filter(x=>x.referenceShortfall>0);if(shortfalls.length)assert.throws(()=>applyMarketTrial(next,{kind:'regular-season'}),/floor not met/);
  t.diagnostic(JSON.stringify({league,actualFixtures:next.archive[0].fixtures.length,clubs:next.clubs.length,aiRenewals:next.changes.filter(c=>c.kind==='renewed').length,aiSignings:next.changes.filter(c=>c.kind==='signed').length,season:next.season,shortfalls}));
 }
 assert.equal(JSON.stringify(competitions),initial);
});
