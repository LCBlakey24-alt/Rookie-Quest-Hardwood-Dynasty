import assert from 'node:assert/strict';
import {test,after} from 'node:test';
import {createServer} from 'vite';
const vite=await createServer({configFile:false,appType:'custom',optimizeDeps:{noDiscovery:true,include:[]},server:{middlewareMode:true,watch:null,ws:false}});
after(()=>vite.close());
const {createEmptyCareerHistory}=await vite.ssrLoadModule('/src/types/careerSave.ts');
const {teams}=await vite.ssrLoadModule('/src/data/teams.ts');
const {settleWorldSocial,applyRivalryChemistry,rivalryTradeObjection,rivalryPostgame,resolveRivalry}=await vite.ssrLoadModule('/src/game/worldSocial.ts');
const {recordAppointmentWelcome,startGMContact,gmMessages}=await vite.ssrLoadModule('/src/game/gmCommunications.ts');
const {clubConfidence}=await vite.ssrLoadModule('/src/game/clubConfidence.ts');
const {staffMarketRows}=await vite.ssrLoadModule('/src/game/staffMarket.ts');
const {hireStaff,departmentMembers}=await vite.ssrLoadModule('/src/game/staffDepartment.ts');
const [team,opponent]=teams, p=team.roster[0], q=opponent.roster[0], empty=createEmptyCareerHistory();
const rivalry={a:p.id,b:q.id,aName:p.name,bName:q.name,intensity:4,startedSeason:1,lastSeason:1,meetings:0};
const history={...empty,worldSocial:{season:1,settled:[],rivals:[rivalry],stories:[]}};
const game={fixtureId:'fixture-test',homeTeamId:team.id,awayTeamId:opponent.id,homeScore:82,awayScore:80,winnerTeamId:team.id,homeBoxScore:[{playerId:p.id,playerName:p.name,teamId:team.id,teamName:team.name,minutes:30,points:30,rebounds:3,assists:4}],awayBoxScore:[{playerId:q.id,playerName:q.name,teamId:opponent.id,teamName:opponent.name,minutes:28,points:21,rebounds:3,assists:2}]};
test('fixture stories are based on completed participants and idempotent; rivals persist and wins boost morale',()=>{
 const next=settleWorldSocial(history,game,1,'fixture-test',42,{home:team,away:opponent,managedId:team.id,staff:[]});assert.equal(settleWorldSocial(next,game,1,'fixture-test',42),next);assert.ok(next.worldSocial.stories.some(s=>s.kind==='performance'&&s.body.includes('30 points')));assert.ok(next.worldSocial.stories.some(s=>s.kind==='social'));assert.ok(next.worldSocial.stories.some(s=>s.kind==='official'&&s.body.includes('82–80')));assert.equal(next.worldSocial.rivals[0].meetings,1);
 const boosted=rivalryPostgame(team,next,game);assert.ok(boosted.roster[0].morale>=p.morale);assert.equal(rivalryTradeObjection(history,p.id,opponent)!==undefined,true);
 const together={...team,roster:[...team.roster,q]};assert.ok(applyRivalryChemistry(together,history).roster[0].morale<p.morale);
 const reduced=resolveRivalry(history,together,p.id,q.id,'staff',85,1,1);assert.equal(reduced.worldSocial.rivals[0].intensity,2);assert.equal(resolveRivalry(reduced,together,p.id,q.id,'staff',85,1,1),reduced);
});
test('appointment mail and staff messages persist, proactive texts cannot be spammed and replies arrive on next game step',()=>{
 const clock={season:1,day:0,clubGamesPlayed:0};const appointed=recordAppointmentWelcome(empty,team,1);
 assert.equal(recordAppointmentWelcome(appointed,team,1),appointed);assert.ok(gmMessages(appointed,team,clock).some(m=>m.subject===`Welcome to ${team.name}`));assert.ok(gmMessages(appointed,team,clock).some(m=>m.channel==='Texts'&&m.subject==='Welcome to the club'));
 const sent=startGMContact(appointed,team,undefined,clock,p.id,'praise');assert.ok(sent);assert.equal(startGMContact(sent.history,sent.team,undefined,clock,p.id,'praise'),null);assert.ok(gmMessages(sent.history,sent.team,clock).some(m=>m.awaitingOutbound));assert.ok(gmMessages(sent.history,sent.team,{...clock,day:1}).some(m=>m.outboundText&&!m.awaitingOutbound));
 const staff=departmentMembers(undefined)[0];assert.ok(startGMContact(appointed,team,undefined,clock,staff.id,'checkin'));
});
test('staff market has affordable media roles; better staff improve official posts and supporter confidence',()=>{
 const rows=staffMarketRows(team,undefined,{department:'Media',hireableOnly:true});assert.ok(rows.length);const candidate=rows.at(-1).candidate;const hired=hireStaff(team,undefined,candidate.id);assert.ok(departmentMembers(hired).some(s=>s.id===candidate.id));
 const a=settleWorldSocial(empty,game,1,'fixture-test',42,{home:team,away:opponent,managedId:team.id,staff:[]});const b=settleWorldSocial(empty,game,1,'fixture-test',42,{home:team,away:opponent,managedId:team.id,staff:departmentMembers(hired)});
 const baseline=a.worldSocial.stories.find(s=>s.kind==='official'&&s.clubId===team.id),better=b.worldSocial.stories.find(s=>s.kind==='official'&&s.clubId===team.id);assert.ok(better.quality>baseline.quality);assert.ok(clubConfidence(team,b,1,[game],70).supporters>=clubConfidence(team,a,1,[game],70).supporters);
 assert.equal(clubConfidence(team,b,1,[game],70).board,70);
});
