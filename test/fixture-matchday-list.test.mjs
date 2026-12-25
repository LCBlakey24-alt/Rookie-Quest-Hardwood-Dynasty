import assert from 'node:assert/strict';
import { test, after } from 'node:test';
import { createServer } from 'vite';
const vite=await createServer({configFile:false,appType:'custom',optimizeDeps:{noDiscovery:true,include:[]},server:{middlewareMode:true,watch:null,ws:false}});
after(()=>vite.close());
const mod=name=>vite.ssrLoadModule('/src/game/'+name+'.ts');
const {matchdayListLimit,selectFixtureRotation,completeMatchdayRotation,validMatchdayRotation}=await mod('matchdayList');
const {BSBL_RULES,NABL_RULES,COLLEGE_RULES}=await mod('competitionRules');
const {competitions,leagueKeys}=await vite.ssrLoadModule('/src/data/competitions.ts');
const {createDefaultRotation,getTotalRotationMinutes,regulationRotationMinutes}=await mod('rotation');
const {startMatch,finishMatch}=await mod('simulateGame');
const {startLiveCoaching,tickLiveCoaching,liveTime,eligibleLivePlayers,setLiveFive,finishLiveCoaching}=await mod('liveCoaching');
const {restorePendingMatch}=await mod('managedMatch');
const {defaultRoutine}=await mod('managerRoutine');
const {createSeededRng}=await mod('rng');
const {applyPostGameDevelopment}=await mod('playerDevelopment');
const {applyPostGameCondition}=await mod('playerCondition');
const teamOf=(base,size=16)=>({...base,roster:Array.from({length:size},(_,i)=>({...base.roster[i%base.roster.length],id:base.id+'-test-'+i,overall:70-i%6,injury:undefined,developmentProgress:0}))});
const old=(key,size)=>teamOf(competitions[key].teams[0],size);
const cloned=v=>JSON.parse(JSON.stringify(v));
const ids=rows=>new Set(rows.map(row=>row.playerId));
test('all 290 clubs use only their competition matchday ceiling; no inferred nationality or contract changes',()=>{
 let count=0;
 for(const key of leagueKeys){
  const rules=competitions[key].id;
  assert.equal(matchdayListLimit(rules),key==='NABL'?15:12);
  for(const base of competitions[key].teams){
   const team=teamOf(base);
   const before=cloned(team), planned=createDefaultRotation(team), saved=cloned(planned);
   const selected=selectFixtureRotation(team,planned,rules);
   assert.equal(selected.length,matchdayListLimit(rules),team.id);
   assert.equal(getTotalRotationMinutes(selected),5*regulationRotationMinutes(team),team.id);
   assert.equal(selected.filter(p=>p.isStarter).length,5,team.id);
   assert.ok(planned.filter(p=>p.isStarter).every(p=>ids(selected).has(p.playerId)),team.id);
   assert.deepEqual(cloned(team),before); assert.deepEqual(planned,saved);
   count++;
  }
 }
 assert.equal(count,290);
 assert.equal(matchdayListLimit(COLLEGE_RULES.id),undefined);
 assert.equal(matchdayListLimit(undefined),undefined);
 assert.equal(matchdayListLimit('unknown'),undefined);
});
test('fit ranked bench wins selection ahead of injured or rested players; original under-cap rotation untouched',()=>{
 const team=old('BSBL',14), plan=createDefaultRotation(team);
 const bench=plan.filter(p=>!p.isStarter).sort((a,b)=>a.benchOrder-b.benchOrder);
 const omitted=bench.at(-1), injured=bench[0], rested=bench[1];
 team.roster.find(p=>p.id===injured.playerId).injury={type:'Knee',severity:'Major',gamesRemaining:2};
 const selected=selectFixtureRotation(team,plan,BSBL_RULES.id,{[rested.playerId]:0});
 assert.ok(!ids(selected).has(injured.playerId));
 assert.ok(!ids(selected).has(rested.playerId));
 assert.ok(ids(selected).has(omitted.playerId));
 const healthy=old('BSBL',12), small=createDefaultRotation(healthy);
 assert.equal(selectFixtureRotation(healthy,small,BSBL_RULES.id),small);
 assert.equal(selectFixtureRotation(team,plan,undefined),plan);
});
test('new fixture lists freeze at tip-off and Quick Sim and Coach Live agree; no excluded player substitution or scoring',()=>{
 const home=old('BSBL',14), away=teamOf(competitions.BSBL.teams[1],14);
 const options={competitionRulesId:BSBL_RULES.id,onCourtFatigue:true,homeWorkload:{}};
 const quick=startMatch(home,away,{...options,rng:createSeededRng(42)});
 const fast=finishMatch(quick,createSeededRng(91));
 assert.equal(quick.matchdayListVersion,1);
 const match=startMatch(home,away,{...options,tipOffOnly:true,rng:createSeededRng(42)});
 const rng=createSeededRng(42);
 const dressed=ids(match.home.rotation);
 assert.equal(dressed.size,12); assert.equal(match.home.team.roster.length,14);
 let live=startLiveCoaching(match,'home');
 const reserve=home.roster.find(p=>!dressed.has(p.id)).id;
 assert.ok(!eligibleLivePlayers(match,live).some(p=>p.id===reserve));
 assert.equal(setLiveFive(match,live,[reserve,...match.home.rotation.slice(0,4).map(p=>p.playerId)]),live);
 for(let n=0;n<100&&!liveTime(live).finished;n++){
   live=tickLiveCoaching(match,live,rng);
   assert.ok(live.periods.every(p=>p.homeBoxScore.every(r=>dressed.has(r.playerId))));
   if(n===5){
     const pending={fixtureId:'frozen',playoff:false,preparedRoutine:defaultRoutine,match,live};
     assert.ok(restorePendingMatch(cloned(pending),home.id,[]));
     assert.equal(restorePendingMatch({...pending,match:{...match,home:{...match.home,rotation:[...match.home.rotation,{playerId:reserve,isStarter:false,minutes:0,benchOrder:20}]}}},home.id,[]),null);
     live=cloned(live);
   }
 }
 assert.ok(liveTime(live).finished);
 const result=finishLiveCoaching(match,live);
 assert.ok(result.homeBoxScore.every(row=>dressed.has(row.playerId)));
 // Match parity uses the same single stream at tip-off and finish.
 const qRng=createSeededRng(42), whole=finishMatch(startMatch(home,away,{...options,rng:qRng}),qRng);
 assert.equal(result.homeScore,whole.homeScore);assert.equal(result.awayScore,whole.awayScore);
 assert.equal(fast.homeBoxScore.length<=12,true);
 const full=completeMatchdayRotation(home,match.home.rotation);
 const row=full.find(row=>row.playerId===reserve); assert.equal(row.minutes,0);
 const development=applyPostGameDevelopment(home,full);assert.equal(development.changes.find(p=>p.playerId===reserve).minutes,0);
 const condition=applyPostGameCondition(home,full,'Balanced'); assert.equal(condition.changes.find(p=>p.playerId===reserve).minutes,0);
 assert.equal(development.team.roster.length,14);
});
test('legacy pending match keeps former list while new NABL and FIBA use distinct ceilings',()=>{
 const home=old('BSBL',14), away=teamOf(competitions.BSBL.teams[1],14);
 const legacy=startMatch(home,away,{tipOffOnly:true});
 assert.equal(legacy.matchdayListVersion,undefined);assert.equal(legacy.home.rotation.length,14);
 const pending={fixtureId:'legacy',playoff:false,preparedRoutine:defaultRoutine,match:{...legacy,competitionRulesId:BSBL_RULES.id}};
 assert.ok(restorePendingMatch(cloned(pending),home.id,[]));
 assert.equal(restorePendingMatch({...pending,match:{...pending.match,matchdayListVersion:1}},home.id,[]),null);
 assert.ok(!validMatchdayRotation(home,legacy.home.rotation,BSBL_RULES.id));
 const nba=old('NABL',17);
 const plan=createDefaultRotation(nba);
 assert.equal(selectFixtureRotation(nba,plan,NABL_RULES.id).length,15);
 assert.equal(selectFixtureRotation(nba,plan,BSBL_RULES.id).length,12);
});

test('Solo Career featured player reserves a legal place without changing GM selection or selecting an unavailable player',()=>{
 const team=old('BSBL',16), plan=createDefaultRotation(team);
 const original=selectFixtureRotation(team,plan,BSBL_RULES.id);
 const omitted=plan.find(row=>!ids(original).has(row.playerId)).playerId;
 const selected=selectFixtureRotation(team,plan,BSBL_RULES.id,undefined,omitted);
 assert.equal(selected.length,12); assert.ok(ids(selected).has(omitted));
 assert.equal(getTotalRotationMinutes(selected),200);
 const unavailable=selectFixtureRotation(team,plan,BSBL_RULES.id,{[omitted]:0},omitted);
 assert.ok(!ids(unavailable).has(omitted));
 assert.deepEqual(selectFixtureRotation(team,plan,BSBL_RULES.id),original);
});
