import assert from 'node:assert/strict';
import {test,after} from 'node:test';
import {createServer} from 'vite';
const vite=await createServer({configFile:false,appType:'custom',optimizeDeps:{noDiscovery:true,include:[]},server:{middlewareMode:true,watch:null,ws:false}});
after(()=>vite.close());
const {developmentClubs}=await vite.ssrLoadModule('/src/data/developmentLeague.ts');
const {nablClubs}=await vite.ssrLoadModule('/src/data/nabl.ts');
const {developmentTipoff,developmentRegular,developmentOverview,developmentShowcaseField,developmentTable,newDevelopmentSeason,simulateDevelopmentStage}=await vite.ssrLoadModule('/src/game/developmentCompetition.ts');
const {developmentRegistrationCheck,developmentMayCallUp,developmentMayRecall,developmentMayActivateTwoWay,assignmentFreesParentSlot}=await vite.ssrLoadModule('/src/game/developmentRegistration.ts');
const clubs=developmentClubs(20261225,1);
const involved=(f,id)=>f.homeTeamId===id||f.awayTeamId===id;
function uniqueRounds(list){
 const seen=new Set();
 for(const f of list)for(const id of [f.homeTeamId,f.awayTeamId]){
  const key=f.round+':'+id;assert.ok(!seen.has(key),'double-booked '+key);seen.add(key);
 }
}
test('31 fictional teams, all 30 affiliate links plus independent; balanced odd-region and regular round slots',()=>{
 assert.equal(clubs.length,31);assert.equal(new Set(clubs.map(c=>c.id)).size,31);
 assert.deepEqual(clubs.filter(c=>c.parentClubId).map(c=>c.parentClubId).sort(),nablClubs.map(c=>c.id).sort());
 assert.equal(clubs.filter(c=>c.parentClubId===null).length,1);
 assert.deepEqual(['Central','East','South','West'].map(r=>clubs.filter(c=>c.region===r).length),[8,8,8,7]);
 assert.deepEqual(['East','West'].map(r=>clubs.filter(c=>c.conference===r).length),[16,15]);
 assert.equal(new Set(clubs.flatMap(c=>c.roster.map(p=>p.id))).size,310);
 assert.ok(clubs.every(c=>c.roster.every(p=>p.age>=18)));
 assert.deepEqual(developmentClubs(20261225,1),clubs);
 const tip=developmentTipoff(clubs,1),regular=developmentRegular(clubs,1),byId=new Map(clubs.map(c=>[c.id,c]));
 assert.equal(tip.length,217);assert.equal(regular.length,527);
 assert.ok(tip.every(f=>byId.get(f.homeTeamId).region===byId.get(f.awayTeamId).region));
 for(const c of clubs){
  assert.equal(tip.filter(f=>f.homeTeamId===c.id).length,7);
  assert.equal(tip.filter(f=>f.awayTeamId===c.id).length,7);
  assert.equal(regular.filter(f=>f.homeTeamId===c.id).length,17);
  assert.equal(regular.filter(f=>f.awayTeamId===c.id).length,17);
 }
 uniqueRounds(tip);uniqueRounds(regular);
});
test('actual approximate pro-engine simulation: complete regional/showcase season reset, top 8 each conference and finals',t=>{
 let state=newDevelopmentSeason(20261225,1);
 assert.equal(developmentTable(clubs,state.games,'regular').every(r=>r.played===0),true);
 state=simulateDevelopmentStage(state);
 assert.equal(state.games.length,217);
 assert.equal(developmentTable(clubs,state.games,'regular').every(r=>r.played===0),true);
 const field=developmentShowcaseField(clubs,state.games);
 assert.equal(field.length,8);
 const table=developmentTable(clubs,state.games,'tipoff');
 for(const region of ['Central','East','South','West'])assert.ok(field.includes(table.find(r=>r.club.region===region).club.id));
 let passes=0;
 while(developmentOverview(state).next.length&&passes++<20)state=simulateDevelopmentStage(state);
 const end=developmentOverview(state);
 assert.equal(end.phase,'Complete');assert.ok(end.showcaseChampion&&end.champion);
 assert.equal(end.playoffField.length,16);
 assert.ok(state.games.every(g=>Number.isInteger(g.homeScore)&&Number.isInteger(g.awayScore)&&g.homeScore!==g.awayScore&&g.winnerId===(g.homeScore>g.awayScore?g.fixture.homeTeamId:g.fixture.awayTeamId)));
 assert.equal(new Set(state.games.map(g=>g.fixture.id)).size,state.games.length);
 for(const c of clubs){
  assert.equal(state.games.filter(g=>g.fixture.countsRegular&&involved(g.fixture,c.id)).length,36);
  assert.equal(state.games.filter(g=>g.fixture.stage.startsWith('showcase')&&g.fixture.countsRegular&&involved(g.fixture,c.id)).length,2);
 }
 assert.equal(state.games.filter(g=>g.fixture.stage==='showcase-final'&&g.fixture.countsRegular===false).length,1);
 assert.equal(state.games.filter(g=>g.fixture.countsRegular).length,558);
 const postseason=state.games.filter(g=>g.fixture.stage.startsWith('playoff'));
 assert.equal(postseason.filter(g=>g.fixture.stage==='playoff-first').length,8);
 assert.equal(postseason.filter(g=>g.fixture.stage==='playoff-semi').length,4);
 assert.equal(postseason.filter(g=>g.fixture.stage==='playoff-conference').length,2);
 assert.ok([2,3].includes(postseason.filter(g=>g.fixture.stage==='playoff-final').length));
 const g=state.games[0];assert.ok(g.homeBox.length>0&&g.awayBox.length>0&&g.homeBox.reduce((n,p)=>n+p.minutes,0)>=240);
 assert.equal(simulateDevelopmentStage(state),state);
 assert.deepEqual(simulateDevelopmentStage(newDevelopmentSeason(20261225,1)).games.slice(0,1),state.games.slice(0,1));
 t.diagnostic(JSON.stringify({games:state.games.length,tipoff:217,regular:558,showcaseFinal:1,postseason:postseason.length,cup:end.showcaseChampion,champion:end.champion}));
});
test('assignment, affiliate and two-way restrictions are separate from open league-contract call-up',()=>{
 const club=clubs.find(c=>c.parentClubId),parent=club.parentClubId,other=nablClubs.find(c=>c.id!==parent).id;
 const r={playerId:'p1',clubId:club.id,age:20,kind:'league-contract',draftEligible:false};
 assert.equal(developmentRegistrationCheck(r,club,[]),null);
 assert.equal(developmentMayCallUp(r,other),true);
 assert.equal(developmentMayCallUp({...r,draftEligible:true},other),false);
 assert.ok(developmentRegistrationCheck({...r,age:17},club,[]));
 assert.ok(developmentRegistrationCheck(r,club,[r]));
 const assignment={...r,kind:'assignment',parentId:parent,standardContract:true,serviceYears:2};
 assert.equal(developmentRegistrationCheck(assignment,club,[]),null);
 assert.equal(developmentMayCallUp(assignment,other),false);
 assert.equal(developmentMayRecall(assignment,parent),true);assert.equal(developmentMayRecall(assignment,other),false);
 assert.equal(assignmentFreesParentSlot,false);
 assert.ok(developmentRegistrationCheck({...assignment,serviceYears:4},club,[]));
 assert.equal(developmentRegistrationCheck({...assignment,serviceYears:4,assignmentConsent:true},club,[]),null);
 const two={...r,kind:'two-way',parentId:parent,serviceYears:2,twoWayActiveGames:49};
 assert.equal(developmentRegistrationCheck(two,club,[]),null);
 assert.equal(developmentMayActivateTwoWay(two,parent),true);
 assert.equal(developmentMayActivateTwoWay({...two,twoWayActiveGames:50},parent),false);
 assert.equal(developmentMayActivateTwoWay(two,parent,true),false);
 assert.ok(developmentRegistrationCheck(two,club,[1,2,3].map(i=>({...two,playerId:'x'+i}))));
 assert.ok(developmentRegistrationCheck({...two,serviceYears:4},club,[]));
 assert.equal(developmentRegistrationCheck({...two,serviceYears:4,twoWaySpecialFourthYearVerified:true},club,[]),null);
 assert.ok(developmentRegistrationCheck({...r,kind:'affiliate-player',parentId:parent},club,[1,2,3,4].map(i=>({...r,kind:'affiliate-player',parentId:parent,playerId:'x'+i}))));
});
