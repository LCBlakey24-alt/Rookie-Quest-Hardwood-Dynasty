import assert from 'node:assert/strict';
import { test } from 'node:test';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createServer as createViteServer } from 'vite';
import { createPrivateLeagueTestService } from '../server/privateLeagueTestService.mjs';

const client=(service,worldId,token)=>{
 const url=service.baseUrl+'/worlds/'+worldId;
 const headers={Authorization:'Bearer '+token,'Content-Type':'application/json'};
 const call=async(path,opts)=>{const response=await fetch(url+path,{headers,...opts});return {status:response.status,body:await response.json()};};
 return {get:()=>call(''),action:(actionId,expectedRevision,command)=>call('/action',{method:'POST',body:JSON.stringify({actionId,expectedRevision,command})})};
};
const readRecord=(dataDir,id)=>JSON.parse(readFileSync(join(dataDir,id+'.json'),'utf8'));
const plan={pace:'Slow',offensiveFocus:'Inside',defensiveStyle:'Zone',reboundingFocus:'Crash Boards',usageFocus:'Bigs'};
const otherPlan={pace:'Fast',offensiveFocus:'Three-Point Heavy',defensiveStyle:'Press',reboundingFocus:'Get Back',usageFocus:'Guards'};
test('actual loopback HTTP private test clients contend, keep plans private, settle once and reconnect after restart', {timeout:180000}, async()=>{
 const dir=mkdtempSync(join(tmpdir(),'hardwood-private-league-'));
 let service;
 try {
  await assert.rejects(createPrivateLeagueTestService({dataDir:dir}),/local test only/);
  service=await createPrivateLeagueTestService({dataDir:dir,allowLocalTest:true});
  await assert.rejects(createPrivateLeagueTestService({dataDir:dir,allowLocalTest:true}),/EEXIST/);
  const testA=service.provisionTestWorld({worldId:'balanced-test',recipe:'balanced-v1',leagues:['BSBL'],seed:2234,mode:'legacy-opener'});
  const testB=service.provisionTestWorld({worldId:'legacy-test',recipe:'legacy',leagues:['BSBL'],seed:2234,mode:'legacy-opener'});
  let recordA=readRecord(dir,'balanced-test'),recordB=readRecord(dir,'legacy-test');
  const fixture=recordA.state.opening.fixtures[0].game;
  const {homeTeamId,awayTeamId}=fixture;
  assert.notEqual(recordA.openingDigest,recordB.openingDigest);
  assert.deepEqual(recordA.state.opening.clubs.map(x=>x.club.id),recordB.state.opening.clubs.map(x=>x.club.id));
  const a=client(service,testA.worldId,testA.hostToken), b=client(service,testA.worldId,testA.friendToken), legacy=client(service,testB.worldId,testB.hostToken);
  assert.equal((await client(service,testA.worldId,testB.hostToken).get()).status,401);
  assert.equal((await client(service,testA.worldId,'arbitrary').get()).status,401);
  assert.equal(recordA.sessions.some(s=>s.digest===testA.hostToken),false);
  assert.equal(JSON.stringify(recordA).includes(testA.hostToken),false);
  const initial=await a.get();assert.equal(initial.status,200);assert.equal(initial.body.own,null);
  assert.equal(initial.body.clubs.every(c=>!Object.hasOwn(c,'roster')),true);
  assert.equal(JSON.stringify(initial.body).includes('synthetic-friend'),false);
  // Two clients send the same claim using the same observed revision: exactly one succeeds.
  const results=await Promise.all([a.action('claim-home',0,{kind:'claim',clubId:homeTeamId}),b.action('claim-home',0,{kind:'claim',clubId:homeTeamId})]);
  assert.deepEqual(results.map(x=>x.status).sort(),[200,409]);
  const homeClient=results[0].status===200?a:b,awayClient=homeClient===a?b:a;
  assert.equal((await awayClient.action('retry-claimed',1,{kind:'claim',clubId:homeTeamId})).status,409);
  const claimed=await awayClient.action('claim-away',1,{kind:'claim',clubId:awayTeamId});assert.equal(claimed.status,200);
  assert.equal((await homeClient.action('claim-home',0,{kind:'claim',clubId:homeTeamId})).body.duplicate,true);
  assert.equal((await homeClient.action('claim-home',2,{kind:'claim',clubId:awayTeamId})).status,409);
  assert.equal((await a.action('ready1',2,{kind:'ready',ready:true})).status,200);
  assert.equal((await b.action('cannot-difficulty',3,{kind:'difficulty',difficulty:'veteran'})).status,409);
  const difficult=await a.action('difficulty',3,{kind:'difficulty',difficulty:'veteran'});assert.equal(difficult.body.view.difficulty,'veteran');
  assert.ok(difficult.body.view.managers.every(m=>!m.lobbyReady));
  assert.equal((await a.action('not-ready',4,{kind:'start'})).status,409);
  assert.equal((await a.action('ready-new',4,{kind:'ready',ready:true})).status,200);
  assert.equal((await b.action('ready-new',5,{kind:'ready',ready:true})).status,200);
  assert.equal((await b.action('unauthorized-start',6,{kind:'start'})).status,409);
  const started=await a.action('start',6,{kind:'start'});
  assert.equal(started.status,200);assert.equal(started.body.view.phase,'match');assert.equal(started.body.view.fixtures.length,1);
  assert.equal((await a.action('late-difficulty',7,{kind:'difficulty',difficulty:'rookie'})).status,409);
  // Host cannot post rival account IDs, custom ratings, extra fields, or a result.
  assert.equal((await a.action('spoof',7,{kind:'tactics',accountId:'synthetic-friend',tactics:otherPlan})).status,409);
  assert.equal((await a.action('forged-result',7,{kind:'settle',homeScore:999})).status,409);
  assert.equal((await a.action('bad-tactics',7,{kind:'tactics',tactics:{...plan,overallBonus:100}})).status,409);
  assert.equal((await homeClient.action('home-plan',7,{kind:'tactics',tactics:plan})).status,200);
  assert.equal((await awayClient.action('away-plan',8,{kind:'tactics',tactics:otherPlan})).status,200);
  assert.deepEqual((await homeClient.get()).body.own.tactics,plan);
  assert.deepEqual((await awayClient.get()).body.own.tactics,otherPlan);
  assert.equal(JSON.stringify((await awayClient.get()).body).includes('Crash Boards'),false);
  assert.equal((await legacy.get()).body.phase,'lobby');assert.equal((await legacy.get()).body.revision,0);
  // Readiness is a separate barrier after tactics. Concurrent readiness requires a fresh revision.
  const simultaneous=await Promise.all([a.action('match-ready',9,{kind:'match-ready',ready:true}),b.action('match-ready',9,{kind:'match-ready',ready:true})]);
  assert.deepEqual(simultaneous.map(x=>x.status).sort(),[200,409]);
  const final=simultaneous[0].status===409?a:b;
  const waiting=await a.get();assert.equal(waiting.body.phase,'match');assert.equal(waiting.body.results.length,0);
  const complete=await final.action('match-ready',10,{kind:'match-ready',ready:true});
  assert.equal(complete.status,200);assert.equal(complete.body.view.phase,'complete');assert.equal(complete.body.view.results.length,1);
  assert.deepEqual((await a.get()).body.results,(await b.get()).body.results);
  const settled=readRecord(dir,testA.worldId);
  assert.equal(settled.state.settled.length,1);assert.deepEqual(settled.state.settled[0].homeTactics,plan);assert.deepEqual(settled.state.settled[0].awayTactics,otherPlan);
  assert.equal(settled.openingDigest,recordA.openingDigest);
  assert.equal(readRecord(dir,testB.worldId).openingDigest,recordB.openingDigest);
  const snapshot=JSON.stringify(settled.state.settled);
  const retry=await final.action('match-ready',10,{kind:'match-ready',ready:true});assert.equal(retry.body.duplicate,true);
  assert.equal(readRecord(dir,testA.worldId).state.lobby.revision,11);
  assert.equal((await final.action('more-match',11,{kind:'match-ready',ready:true})).status,409);
  assert.equal(JSON.stringify(readRecord(dir,testA.worldId).state.settled),snapshot);
  console.log('HTTP shared fixture:',complete.body.view.results[0],'; revision 11, one durable settlement.');
  // Process restart is not a fabricated new fixture. Tokens, receipts, result and opening digest persist.
  await service.close();service=undefined;
  service=await createPrivateLeagueTestService({dataDir:dir,allowLocalTest:true});
  const reA=client(service,testA.worldId,testA.hostToken),reB=client(service,testA.worldId,testA.friendToken);
  assert.deepEqual((await reA.get()).body.results,(await reB.get()).body.results);
  assert.deepEqual((await reA.get()).body.results,complete.body.view.results);
  const reFinal=simultaneous[0].status===409?reA:reB;
  assert.equal((await reFinal.action('match-ready',10,{kind:'match-ready',ready:true})).body.duplicate,true);
  assert.equal(JSON.stringify(readRecord(dir,testA.worldId).state.settled),snapshot);
 }finally{if(service)await service.close();rmSync(dir,{recursive:true,force:true});}
});

test('same IDs across immutable opening recipes remain isolated; difficulty has concrete CPU-only behavior', {timeout:120000},async()=>{
 const vite=await createViteServer({configFile:false,appType:'custom',optimizeDeps:{noDiscovery:true,include:[]},server:{middlewareMode:true,watch:null,ws:false}});
 try{
  const {newSharedWorld,sharedCpuTactics,applySharedWorldCommand}=await vite.ssrLoadModule('/src/game/sharedLeagueWorld.ts');
  const {showOpeningNames,allStockClubs}=await vite.ssrLoadModule('/src/data/competitions.ts');
  const l=newSharedWorld('legacy','h',['f'],5,'legacy',['BSBL','NABL'],'legacy-opener');
  const x=newSharedWorld('balanced','h',['f'],5,'balanced-v1',['BSBL','NABL'],'legacy-opener');
  const lSnapshot=JSON.stringify(l.opening),xSnapshot=JSON.stringify(x.opening);
  assert.notEqual(lSnapshot,xSnapshot);
  const ids=l.opening.clubs.map(c=>c.club.id);
  assert.deepEqual(ids,x.opening.clubs.map(c=>c.club.id));
  showOpeningNames(undefined);showOpeningNames(2,1);showOpeningNames(2);
  assert.equal(JSON.stringify(l.opening),lSnapshot);assert.equal(JSON.stringify(x.opening),xSnapshot);
  assert.notEqual(l.opening.clubs[0].club.roster,allStockClubs.find(c=>c.id===ids[0]).roster);
  let different=0;
  for(const f of x.opening.fixtures.slice(0,50)){
    const h=x.opening.clubs.find(c=>c.club.id===f.game.homeTeamId).club,a=x.opening.clubs.find(c=>c.club.id===f.game.awayTeamId).club;
    if(JSON.stringify(sharedCpuTactics('rookie',h,a,true))!==JSON.stringify(sharedCpuTactics('veteran',h,a,true)))different++;
  }
  assert.ok(different>0,'Veteran does not merely relabel the same CPU tactic');
  let state=x;
  const actions=[['h',{kind:'claim',clubId:x.opening.clubs.find(c=>c.league==='BSBL').club.id}],['f',{kind:'claim',clubId:x.opening.clubs.find(c=>c.league==='NABL').club.id}],['h',{kind:'difficulty',difficulty:'rookie'}],['h',{kind:'ready',ready:true}],['f',{kind:'ready',ready:true}],['h',{kind:'start'}],['h',{kind:'match-ready',ready:true}],['f',{kind:'match-ready',ready:true}]];
  for(const [i,[actor,command]] of actions.entries()){
   const r=applySharedWorldCommand(state,actor,'cross-'+i,state.lobby.revision,command);assert.equal(r.ok,true,r.reason);state=r.state;
  }
  assert.equal(state.phase,'complete');assert.equal(state.settled.length,2);
  assert.deepEqual(new Set(state.settled.map(f=>f.fixture.league)),new Set(['BSBL','NABL']));
  assert.deepEqual(new Set(state.settled.map(f=>f.fixture.rulesId)),new Set(['bsbl-fiba-2026-v1','nabl-pro-v1']));
  assert.equal(JSON.stringify(x.opening),xSnapshot);
  const human=state.lobby.managers.find(m=>m.accountId==='h');
  const match=state.settled.find(f=>f.fixture.game.homeTeamId===human.clubId||f.fixture.game.awayTeamId===human.clubId);
  const humanHome=match.fixture.game.homeTeamId===human.clubId;
  assert.deepEqual(humanHome?match.awayTactics:match.homeTactics,sharedCpuTactics('rookie',null,null,!humanHome));
 }finally{await vite.close();}
});

test('shared daily barrier uses actual dates across leagues, all fixtures, no host bypass and durable readiness', {timeout:180000},async()=>{
 const dir=mkdtempSync(join(tmpdir(),'hardwood-private-calendar-'));
 let service;
 try{
  service=await createPrivateLeagueTestService({dataDir:dir,allowLocalTest:true});
  const world=service.provisionTestWorld({worldId:'calendar-test',recipe:'balanced-v1',leagues:['BSBL','NABL'],seed:55});
  let a=client(service,world.worldId,world.hostToken),b=client(service,world.worldId,world.friendToken);
  const start=(await a.get()).body;
  assert.ok(start.calendar.day<start.calendar.lastDay);
  assert.equal(start.schedule.length,new Set(start.schedule.map(f=>f.league+':'+f.id)).size);
  const openingDay=start.calendar.day, first=start.schedule.filter(f=>f.day===openingDay);
  assert.ok(first.length>1);
  const hClub=first[0].homeTeamId, fClub=start.clubs.find(c=>c.league!==first[0].league).id;
  assert.notEqual(hClub,fClub);
  for(const [i,[c,command]] of [[a,{kind:'claim',clubId:hClub}],[b,{kind:'claim',clubId:fClub}],[a,{kind:'ready',ready:true}],[b,{kind:'ready',ready:true}],[a,{kind:'start'}]].entries()){
   assert.equal((await c.action('start-'+i,i,command)).status,200);
  }
  assert.equal((await a.get()).body.fixtures.length,first.length);
  assert.equal((await a.action('not-day',5,{kind:'match-ready',ready:true})).status,409);
  assert.equal((await a.action('force',5,{kind:'force-day',day:openingDay})).status,409);
  assert.equal((await a.action('yesterday',5,{kind:'day-ready',day:openingDay-1,ready:true})).status,409);
  assert.equal((await a.action('day-a',5,{kind:'day-ready',day:openingDay,ready:true})).status,200);
  assert.equal((await a.action('double',6,{kind:'day-ready',day:openingDay,ready:true})).status,409);
  assert.equal((await a.action('edit-ready',6,{kind:'tactics',tactics:plan})).status,409);
  assert.equal((await b.get()).body.calendar.day,openingDay);
  assert.deepEqual((await b.get()).body.results,[]);
  // Reconnecting is not readiness; the recorded choice survives process restart.
  await service.close();service=undefined;
  service=await createPrivateLeagueTestService({dataDir:dir,allowLocalTest:true});
  a=client(service,world.worldId,world.hostToken);b=client(service,world.worldId,world.friendToken);
  assert.equal((await a.get()).body.own.ready,true);
  assert.equal((await b.get()).body.own.ready,false);
  assert.equal((await b.action('stale',5,{kind:'day-ready',day:openingDay,ready:true})).status,409);
  const after=await b.action('day-b',6,{kind:'day-ready',day:openingDay,ready:true});
  assert.equal(after.status,200);
  assert.equal(after.body.view.calendar.day,openingDay+1);
  assert.equal(after.body.view.results.length,first.length);
  assert.deepEqual(new Set(after.body.view.results.map(f=>f.fixtureId)),new Set(first.map(f=>f.id)));
  assert.ok(after.body.view.managers.every(m=>!m.matchReady));
  assert.deepEqual((await a.get()).body.results,after.body.view.results);
  assert.equal((await b.action('day-b',6,{kind:'day-ready',day:openingDay,ready:true})).body.duplicate,true);
  assert.equal((await b.action('old-day-new-revision',7,{kind:'day-ready',day:openingDay,ready:true})).status,409);
  const second=Math.min(...start.schedule.filter(f=>f.day>openingDay).map(f=>f.day));
  assert.ok(second>openingDay+1,'test includes fixture-free dates');
  const firstOtherLeague=Math.min(...start.schedule.filter(f=>f.league!==first[0].league).map(f=>f.day));
  const through=Math.max(second,firstOtherLeague);
  let date=openingDay+1,revision=7;
  while(date<=through){
    const opening=(await a.get()).body;
    const expected=start.schedule.filter(f=>f.day===date).length;
    const replies=await Promise.all([a.action('next-'+date,revision,{kind:'day-ready',day:date,ready:true}),b.action('next-'+date,revision,{kind:'day-ready',day:date,ready:true})]);
    assert.deepEqual(replies.map(r=>r.status).sort(),[200,409]);
    assert.equal((await a.get()).body.calendar.day,date);
    const retryClient=replies[0].status===409?a:b;
    const advanced=await retryClient.action('next-'+date,revision+1,{kind:'day-ready',day:date,ready:true});
    assert.equal(advanced.status,200);
    assert.equal(advanced.body.view.calendar.day,date+1);
    assert.equal(advanced.body.view.results.length,opening.results.length+expected);
    revision+=2;date++;
  }
  const stable=await a.get();assert.deepEqual(stable.body.results,(await b.get()).body.results);
  assert.equal(stable.body.results.length,new Set(stable.body.results.map(f=>f.league+':'+f.fixtureId)).size);
  assert.deepEqual(new Set(stable.body.results.map(f=>f.league)),new Set(['BSBL','NABL']));
  const disk=readRecord(dir,world.worldId);
  assert.equal(disk.state.settled.length,stable.body.results.length);
  assert.equal(disk.state.calendar.day,date);
  console.log('Shared calendar dates advanced:',date-openingDay,'authoritative settled games:',disk.state.settled.length);
 }finally{if(service)await service.close();rmSync(dir,{recursive:true,force:true});}
});

test('a third linked manager blocks date settlement even when host and opponent are ready', {timeout:120000},async()=>{
 const vite=await createViteServer({configFile:false,appType:'custom',optimizeDeps:{noDiscovery:true,include:[]},server:{middlewareMode:true,watch:null,ws:false}});
 try{
  const {newSharedWorld,applySharedWorldCommand}=await vite.ssrLoadModule('/src/game/sharedLeagueWorld.ts');
  let state=newSharedWorld('three','h',['f','g'],19,'balanced-v1',['BSBL']);
  let id=0;
  const act=(actor,command)=>{const result=applySharedWorldCommand(state,actor,'three-'+(id++),state.lobby.revision,command);assert.equal(result.ok,true,result.reason);state=result.state;};
  for(const [i,actor] of ['h','f','g'].entries()){act(actor,{kind:'claim',clubId:state.opening.clubs[i].club.id});act(actor,{kind:'ready',ready:true});}
  act('h',{kind:'start'});
  const day=state.calendar.day, due=state.managedFixtures.length;
  act('h',{kind:'day-ready',day,ready:true});act('f',{kind:'day-ready',day,ready:true});
  assert.equal(state.calendar.day,day);assert.equal(state.settled.length,0);
  act('h',{kind:'day-ready',day,ready:false});act('g',{kind:'day-ready',day,ready:true});
  assert.equal(state.calendar.day,day);assert.equal(state.settled.length,0);
  act('h',{kind:'day-ready',day,ready:true});assert.equal(state.calendar.day,day+1);assert.equal(state.settled.length,due);assert.ok(state.plans.every(p=>!p.ready));
 }finally{await vite.close();}
});
