import assert from 'node:assert/strict';
import {test,after} from 'node:test';
import {createServer} from 'vite';
const vite=await createServer({configFile:false,appType:'custom',optimizeDeps:{noDiscovery:true,include:[]},server:{middlewareMode:true,watch:null,ws:false}});
after(()=>vite.close());
const {competitions,fixturesForLeague,leagueKeys}=await vite.ssrLoadModule('/src/data/competitions.ts');
const {enrollMarketTrial,applyMarketTrial,encodeMarketTrial,decodeMarketTrial,marketTrialPayroll,marketTrialReadiness,supportedMarketTrialV2}=await vite.ssrLoadModule('/src/game/marketTrialCareer.ts');
const {nationalKeyForRules}=await vite.ssrLoadModule('/src/data/nationalFormats.ts');
const {nationalPostseason}=await vite.ssrLoadModule('/src/game/nationalPostseason.ts');
const {europePostseason}=await vite.ssrLoadModule('/src/game/europePostseason.ts');
const {calculateStandings}=await vite.ssrLoadModule('/src/game/calculateStandings.ts');
const {getChampion}=await vite.ssrLoadModule('/src/game/playoffs.ts');
const {decodeLocalSeasonSave}=await vite.ssrLoadModule('/src/game/localSave.ts');
const before=JSON.stringify(competitions);
const enroll=(league,seed=90)=>enrollMarketTrial({optIn:'private-engine-trial-v2',league,seed,managedIndex:0});
function stock(s,rows){
 const ids=new Map(s.clubs.map(c=>[c.team.id,c.sourceId]));
 return rows.map(g=>({fixtureId:g.id,homeTeamId:ids.get(g.homeId),awayTeamId:ids.get(g.awayId),winnerTeamId:ids.get(g.winnerId),homeScore:g.homeScore,awayScore:g.awayScore,matchupLabel:'Trial',topPerformers:[],summary:'Actual score'}));
}
test('scope is explicit: 14 independent professional formats, three blocked for actual draft/pyramid financial coupling',()=>{
 assert.deepEqual(leagueKeys.filter(k=>!supportedMarketTrialV2.includes(k)).sort(),['IB2','IBL','NABL']);
 for(const key of ['IB2','IBL','NABL'])assert.throws(()=>enroll(key),/supported/);
 const old=enrollMarketTrial({optIn:'private-engine-trial-v1',league:'BSBL',seed:90,managedIndex:0});
 assert.deepEqual(decodeMarketTrial(encodeMarketTrial(old)),old);
 assert.throws(()=>applyMarketTrial(old,{kind:'postseason'}),/not available/);
 assert.equal(JSON.stringify(competitions),before);
});
for(const league of supportedMarketTrialV2)test('actual native regular-season + postseason '+league,t=>{
 let state=enroll(league);
 const pristine=JSON.stringify(state);
 const regularFixtures=fixturesForLeague(league,1);
 assert.throws(()=>applyMarketTrial(state,{kind:'postseason'}),/not available/);
 assert.equal(JSON.stringify(state),pristine);
 state=applyMarketTrial(state,{kind:'regular-season'});
 assert.equal(state.games.length,regularFixtures.length);
 assert.equal(state.phase,'playoffs');
 assert.throws(()=>applyMarketTrial(state,{kind:'settle-season'}),/postseason/);
 state=applyMarketTrial(state,{kind:'postseason'});
 assert.equal(state.phase,'offseason');
 assert.ok(state.championId&&state.postseason.length>=3);
 assert.equal(new Set(state.postseason.map(g=>g.id)).size,state.postseason.length);
 const regular=stock(state,state.games),post=stock(state,state.postseason);
 const standings=calculateStandings(state.clubs.map(c=>({...c.team,id:c.sourceId})),regular,{drawSeed:state.seed+':'+state.season});
 const rules=competitions[league].id,key=nationalKeyForRules(rules);
 const result=key?nationalPostseason(key,standings,post):league==='ECL'?europePostseason(rules,standings,post):null;
 const champion=result?result.champion:getChampion(standings,post);
 assert.equal(champion.standing.teamId,state.clubs.find(c=>c.team.id===state.championId).sourceId);
 if(result)assert.equal(result.next.length,0);
 if(league==='BSBL')assert.equal(state.postseason.length,7);
 const next=applyMarketTrial(state,{kind:'settle-season'});
 assert.equal(next.season,2);assert.equal(next.archive[0].championId,state.championId);
 assert.deepEqual(next.archive[0].postseason,state.postseason);
 assert.equal(next.archive[0].stockStandings.length,state.clubs.length);
 assert.ok(marketTrialPayroll(next).every(x=>x.register.years.every(y=>y.room>=0)));
 assert.ok(next.clubs.every(c=>c.team.roster.length>=8&&c.team.roster.length<=14));
 const ids=[...next.clubs.flatMap(c=>c.team.roster.map(p=>p.id)),...next.market.map(x=>x.player.id)];
 assert.equal(new Set(ids).size,ids.length);
 const shortfalls=marketTrialReadiness(next).filter(r=>r.referenceShortfall>0);
 if(shortfalls.length)assert.throws(()=>applyMarketTrial(next,{kind:'regular-season'}),/floor not met/);
 if(league==='BSBL'){
  const encoded=encodeMarketTrial(next);
  assert.equal(decodeLocalSeasonSave(encoded),null);
  assert.deepEqual(decodeMarketTrial(encoded),next);
 }
 t.diagnostic(JSON.stringify({league,regular:state.games.length,postseason:state.postseason.length,clubs:state.clubs.length,champion:champion.standing.teamId,season:next.season,
  aiRenewals:next.changes.filter(x=>x.kind==='renewed').length,aiSignings:next.changes.filter(x=>x.kind==='signed').length,shortfalls}));
 assert.equal(JSON.stringify(competitions),before);
});
