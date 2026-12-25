import assert from 'node:assert/strict';
import {test,after} from 'node:test';
import {createServer} from 'vite';
const vite=await createServer({configFile:false,appType:'custom',optimizeDeps:{noDiscovery:true,include:[]},server:{middlewareMode:true,watch:null,ws:false}});
after(()=>vite.close());
const {greekEliteOpeningClubs}=await vite.ssrLoadModule('/src/data/greekElite.ts');
const {newGreekEliteTrial,greekEliteSchedule,greekEliteOverview,settleGreekEliteRound,replayGreekEliteTrial}=await vite.ssrLoadModule('/src/game/greekEliteCompetition.ts');
const {competitions}=await vite.ssrLoadModule('/src/data/competitions.ts');
const seed=20261225,clubs=greekEliteOpeningClubs(seed),schedule=greekEliteSchedule(seed);
test('16 original new fictional clubs, unique 192 players and 30-round home/away fixtures; senior league untouched',()=>{
 assert.equal(clubs.length,16);assert.equal(new Set(clubs.map(c=>c.id)).size,16);
 assert.equal(new Set(clubs.map(c=>c.name)).size,16);
 assert.equal(new Set(clubs.flatMap(c=>c.roster.map(p=>p.id))).size,192);
 assert.equal(new Set(clubs.flatMap(c=>c.roster.map(p=>p.name))).size,192);
 assert.equal(competitions.HBL.teams.length,14);
 assert.ok(clubs.every(c=>!competitions.HBL.teams.some(t=>t.id===c.id)));
 assert.deepEqual(greekEliteOpeningClubs(seed),clubs);
 assert.ok(clubs.every(c=>c.roster.every(p=>p.age>=18)));
 assert.equal(schedule.length,240);assert.equal(new Set(schedule.map(f=>f.id)).size,240);
 for(const c of clubs){
  assert.equal(schedule.filter(f=>f.homeTeamId===c.id).length,15);
  assert.equal(schedule.filter(f=>f.awayTeamId===c.id).length,15);
  for(const other of clubs.filter(t=>t.id!==c.id)){
   assert.equal(schedule.filter(f=>f.homeTeamId===c.id&&f.awayTeamId===other.id).length,1);
  }
 }
 for(let round=1;round<=30;round++){
  const fixtures=schedule.filter(f=>f.round===round);
  assert.equal(fixtures.length,8);
  assert.equal(new Set(fixtures.flatMap(f=>[f.homeTeamId,f.awayTeamId])).size,16);
 }
});
test('240 actual FIBA-engine matches, table/round idempotency, resumed exact trail, fail closed at promotion boundary',t=>{
 const stock=JSON.stringify(competitions.HBL.teams);
 let state=newGreekEliteTrial(seed);
 assert.throws(()=>settleGreekEliteRound(state,2));
 for(let round=1;round<=30;round++){
  assert.equal(greekEliteOverview(state).next.length,8);
  state=settleGreekEliteRound(state,round);
  assert.equal(settleGreekEliteRound(state,round),state);
  if(round===15)state=JSON.parse(JSON.stringify(state));
 }
 const o=greekEliteOverview(state);
 assert.equal(o.state,'postseason-rules-required');assert.equal(o.championId,null);
 assert.deepEqual(o.promotedClubIds,[]);assert.deepEqual(o.relegatedClubIds,[]);
 assert.equal(o.verifiedPromotionPlaces,2);assert.equal(o.verifiedRelegationPlaces,4);
 assert.equal(o.next.length,0);assert.equal(o.regularLeaderId,o.standings[0].clubId);
 assert.equal(state.results.length,240);
 assert.equal(o.standings.reduce((n,r)=>n+r.points,0),720);
 assert.equal(o.standings.reduce((n,r)=>n+r.wins,0),240);
 assert.equal(o.standings.reduce((n,r)=>n+r.difference,0),0);
 assert.ok(o.standings.every(r=>r.played===30&&r.wins+r.losses===30));
 assert.ok(state.results.every(g=>g.quarterScores.length===4&&g.homeScore!==g.awayScore&&g.homeBoxScore?.length>0&&g.awayBoxScore?.length>0));
 assert.ok(state.results.every(g=>Math.abs(g.homeBoxScore.reduce((n,p)=>n+p.minutes,0)-200-(g.overtimePeriods?.length??0)*25)<=5));
 assert.throws(()=>settleGreekEliteRound(state,31));
 assert.equal(JSON.stringify(state),JSON.stringify(replayGreekEliteTrial(seed,30)));
 assert.throws(()=>greekEliteOverview({...state,results:[{...state.results[0],fixtureId:'wrong'},...state.results.slice(1)]}));
 assert.equal(JSON.stringify(competitions.HBL.teams),stock);
 t.diagnostic('240 actual matches, regular leader '+o.regularLeaderId+' '+o.standings[0].wins+'-'+o.standings[0].losses+'; promotion withheld');
});
