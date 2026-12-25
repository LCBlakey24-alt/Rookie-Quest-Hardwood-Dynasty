import assert from 'node:assert/strict';
import {after,test} from 'node:test';
import {createServer} from 'vite';
const vite=await createServer({configFile:false,appType:'custom',optimizeDeps:{noDiscovery:true,include:[]},server:{middlewareMode:true,watch:null,ws:false}});
after(()=>vite.close());
const {newSharedWorld,applySharedWorldCommand:apply,projectSharedWorld}=await vite.ssrLoadModule('/src/game/sharedLeagueWorld.ts');
test('fixture-only ready, pause, two-sided legal controls, independent play and exactly-once persisted results',()=>{
 let s=newSharedWorld('test-world','a',['b','c'],42,'balanced-v1',['BSBL']);let n=0,at=1000;
 const cmd=(actor,command,ok=true)=>{const r=apply(s,actor,'action-'+(++n),s.lobby.revision,command,at);assert.equal(r.ok,ok,r.reason);if(ok)s=r.state;return r};
 const first=s.opening.fixtures.find(f=>f.game.round===1), unrelated=s.opening.fixtures.find(f=>f.game.round===1&&f.game.id!==first.game.id);
 cmd('a',{kind:'claim',clubId:first.game.homeTeamId});cmd('b',{kind:'claim',clubId:first.game.awayTeamId});cmd('c',{kind:'claim',clubId:unrelated.game.homeTeamId});
 cmd('a',{kind:'fixture-live',enabled:true});cmd('a',{kind:'timed-days',enabled:true},false);
 for(const id of ['a','b','c'])cmd(id,{kind:'ready',ready:true});
 cmd('a',{kind:'start'});
 const day=s.calendar.day,key=s.headsUp[0].key;
 assert.equal(s.headsUp.length,1);
 assert.ok(s.settled.some(f=>f.fixture.game.id!==first.game.id&&f.fixture.game.id!==unrelated.game.id));
 cmd('c',{kind:'fixture-ready',fixture:key},false);
 cmd('a',{kind:'fixture-ready',fixture:key});
 assert.equal(s.headsUp[0].phase,'waiting');
 cmd('a',{kind:'fixture-step',fixture:key},false);
 cmd('b',{kind:'fixture-ready',fixture:key});
 assert.equal(s.headsUp[0].phase,'playing');
 cmd('a',{kind:'day-ready',day,ready:true},false);
 const originalDue=s.headsUp[0].nextStepAt;
 cmd('a',{kind:'fixture-clock',fixture:key,due:originalDue},false);
 cmd('a',{kind:'fixture-step',fixture:key},false);
 at+=4000;
 const preTick=s.lobby.revision,receiptCount=s.receipts.length;
 cmd('a',{kind:'fixture-clock',fixture:key,due:originalDue});
 assert.equal(s.receipts.length,receiptCount);
 assert.equal(apply(s,'b','same-due',preTick,{kind:'fixture-clock',fixture:key,due:originalDue},at).ok,false);
 cmd('b',{kind:'fixture-clock',fixture:key,due:originalDue},false);
 assert.equal(projectSharedWorld(s,'a').liveFixtures[0].clock.total,1);
 assert.deepEqual(projectSharedWorld(s,'a').liveFixtures[0].clock,projectSharedWorld(s,'b').liveFixtures[0].clock);
 assert.deepEqual(projectSharedWorld(s,'c').liveFixtures,[]);
 cmd('b',{kind:'fixture-clock',fixture:key,due:s.headsUp[0].nextStepAt},false);
 cmd('b',{kind:'fixture-pause',fixture:key});
 assert.equal(s.headsUp[0].phase,'paused');assert.equal(s.headsUp[0].nextStepAt,null);at+=20000;cmd('a',{kind:'fixture-clock',fixture:key,due:originalDue},false);
 cmd('c',{kind:'day-ready',day,ready:true});
 assert.ok(s.settled.some(f=>f.fixture.game.id===unrelated.game.id));assert.equal(s.calendar.day,day);
 const h=s.headsUp[0].match.home.rotation.filter(p=>p.minutes>0).slice(0,5).map(p=>p.playerId);
 const a=s.headsUp[0].match.away.rotation.filter(p=>p.minutes>0).slice(0,5).map(p=>p.playerId);
 cmd('b',{kind:'fixture-five',fixture:key,five:h},false);
 cmd('a',{kind:'fixture-five',fixture:key,five:h});cmd('b',{kind:'fixture-five',fixture:key,five:a});
 const tactics={pace:'Fast',offensiveFocus:'Transition',defensiveStyle:'Press',usageFocus:'Guards',reboundingFocus:'Get Back'};
 cmd('b',{kind:'fixture-tactics',fixture:key,tactics});
 assert.deepEqual(s.headsUp[0].match.away.tactics,tactics);
 assert.notDeepEqual(s.headsUp[0].match.home.tactics,tactics);
 assert.deepEqual(projectSharedWorld(s,'b').liveFixtures[0].own.tactics,tactics);
 assert.notDeepEqual(projectSharedWorld(s,'a').liveFixtures[0].own.tactics,tactics);
 cmd('a',{kind:'fixture-resume',fixture:key});cmd('a',{kind:'fixture-five',fixture:key,five:h},false);
 s=JSON.parse(JSON.stringify(s));assert.equal(s.headsUp[0].phase,'paused');
 cmd('b',{kind:'fixture-resume',fixture:key});assert.equal(s.headsUp[0].phase,'playing');
 const stale=apply(s,'a','stale',s.lobby.revision-1,{kind:'fixture-pause',fixture:key},at);
 assert.equal(stale.ok,false);assert.equal(stale.state,s);
 for(let i=0;i<2;i++){
  cmd('b',{kind:'fixture-pause',fixture:key});cmd('a',{kind:'fixture-resume',fixture:key});cmd('b',{kind:'fixture-resume',fixture:key});
 }
 cmd('b',{kind:'fixture-pause',fixture:key},false);
 const lastDue=s.headsUp[0].nextStepAt;
 at+=60000;cmd('a',{kind:'fixture-clock',fixture:key,due:lastDue});
 assert.equal(projectSharedWorld(s,'a').liveFixtures[0].clock.total,2);
 assert.equal(s.headsUp[0].nextStepAt,at+4000);
 const clockReceipts=s.receipts.length;
 for(let i=0;i<100&&s.headsUp[0].phase!=='complete';i++){at+=4000;cmd(i%2?'a':'b',{kind:'fixture-clock',fixture:key,due:s.headsUp[0].nextStepAt});}
 assert.equal(s.receipts.length,clockReceipts);
 assert.equal(s.headsUp[0].phase,'complete');
 const result=s.settled.find(f=>f.fixture.game.id===first.game.id).result;
 assert.notEqual(result.homeScore,result.awayScore);assert.ok(result.homeBoxScore.length>=5);assert.ok(result.awayBoxScore.length>=5);
 const receipt=s.receipts.at(-1);
 const replay=apply(s,receipt.actorId,receipt.actionId,0,JSON.parse(receipt.signature),at);
 assert.equal(replay.duplicate,true);assert.equal(replay.state,s);
 // Prior command receipt cannot double settle regardless of reconnect/stale revision.
 assert.equal(s.settled.filter(x=>x.fixture.game.id===first.game.id).length,1);
 cmd('a',{kind:'fixture-step',fixture:key},false);
 cmd('a',{kind:'day-ready',day,ready:true});cmd('b',{kind:'day-ready',day,ready:true});
 assert.equal(s.calendar.day,day+1);assert.equal(s.settled.filter(x=>x.fixture.game.id===first.game.id).length,1);
});

test('four managers: separate live fixture clocks, one pause cannot hold another game but shared date waits',()=>{
 let s=newSharedWorld('independent','a',['b','c','d'],42,'balanced-v1',['BSBL']),at=100000,n=0;
 const cmd=(actor,command,ok=true)=>{const r=apply(s,actor,'ind-'+(++n),s.lobby.revision,command,at);assert.equal(r.ok,ok,r.reason);if(ok)s=r.state;return r};
 const [one,two]=s.opening.fixtures.filter(f=>f.game.round===1);
 for(const [actor,clubId] of [['a',one.game.homeTeamId],['b',one.game.awayTeamId],['c',two.game.homeTeamId],['d',two.game.awayTeamId]])cmd(actor,{kind:'claim',clubId});
 cmd('a',{kind:'fixture-live',enabled:true});
 for(const actor of ['a','b','c','d'])cmd(actor,{kind:'ready',ready:true});
 cmd('a',{kind:'start'});
 const key1=projectSharedWorld(s,'a').liveFixtures[0].fixture,key2=projectSharedWorld(s,'c').liveFixtures[0].fixture,day=s.calendar.day;
 for(const [actor,fixture] of [['a',key1],['b',key1],['c',key2],['d',key2]])cmd(actor,{kind:'fixture-ready',fixture});
 cmd('a',{kind:'fixture-pause',fixture:key1});
 const tick=(actor,key)=>{const f=s.headsUp.find(f=>f.key===key);at=Math.max(at,f.nextStepAt);cmd(actor,{kind:'fixture-clock',fixture:key,due:f.nextStepAt});};
 for(let i=0;i<100&&s.headsUp.find(f=>f.key===key2).phase==='playing';i++)tick('c',key2);
 assert.equal(s.headsUp.find(f=>f.key===key2).phase,'complete');
 assert.equal(s.headsUp.find(f=>f.key===key1).phase,'paused');
 assert.equal(projectSharedWorld(s,'a').liveFixtures[0].clock.total,0);
 cmd('c',{kind:'day-ready',day,ready:true});cmd('d',{kind:'day-ready',day,ready:true});
 assert.equal(s.calendar.day,day);cmd('a',{kind:'day-ready',day,ready:true},false);
 cmd('a',{kind:'fixture-resume',fixture:key1});cmd('b',{kind:'fixture-resume',fixture:key1});
 for(let i=0;i<100&&s.headsUp.find(f=>f.key===key1).phase==='playing';i++)tick('a',key1);
 assert.equal(s.headsUp.find(f=>f.key===key1).phase,'complete');
 cmd('a',{kind:'day-ready',day,ready:true});cmd('b',{kind:'day-ready',day,ready:true});
 assert.equal(s.calendar.day,day+1);
 assert.equal(s.settled.filter(f=>f.fixture.game.id===one.game.id).length,1);
 assert.equal(s.settled.filter(f=>f.fixture.game.id===two.game.id).length,1);
});
test('over 1024 actual clock ticks across a serialized multi-manager calendar with no clock receipts', {timeout:180000},()=>{
 const ids=Array.from({length:10},(_,i)=>'manager-'+i);
 let s=newSharedWorld('soak',ids[0],ids.slice(1),42,'balanced-v1',['BSBL']),at=100000,n=0,ticks=0;
 const cmd=(actor,command)=>{const r=apply(s,actor,'soak-'+(++n),s.lobby.revision,command,at);assert.equal(r.ok,true,r.reason);s=r.state;return r};
 const clubs=s.opening.clubs.slice(0,ids.length);
 for(const [i,c] of clubs.entries())cmd(ids[i],{kind:'claim',clubId:c.club.id});
 cmd(ids[0],{kind:'fixture-live',enabled:true});
 for(const actor of ids)cmd(actor,{kind:'ready',ready:true});
 cmd(ids[0],{kind:'start'});
 const actorFor=club=>ids[clubs.findIndex(c=>c.club.id===club)];
 for(let day=0;day<120&&ticks<1025&&s.phase==='match';day++){
  for(const f of s.headsUp??[]){
   const fixture=s.managedFixtures.find(x=>x.league+':'+x.game.id===f.key);
   assert.ok(fixture);
   const home=actorFor(fixture.game.homeTeamId),away=actorFor(fixture.game.awayTeamId);assert.ok(home&&away);
   cmd(home,{kind:'fixture-ready',fixture:f.key});cmd(away,{kind:'fixture-ready',fixture:f.key});
   const receipts=s.receipts.length;
   for(let minute=0;minute<100;minute++){
    const session=s.headsUp.find(x=>x.key===f.key);
    if(session.phase!=='playing')break;
    at=Math.max(at,session.nextStepAt);
    cmd(home,{kind:'fixture-clock',fixture:f.key,due:session.nextStepAt});ticks++;
    assert.equal(s.receipts.length,receipts);
    if(ticks%100===0)s=JSON.parse(JSON.stringify(s));
   }
   assert.equal(s.headsUp.find(x=>x.key===f.key).phase,'complete');
  }
  if(ticks>=1025)break;
  const current=s.calendar.day;
  for(const actor of ids)cmd(actor,{kind:'day-ready',day:current,ready:true});
 }
 assert.ok(ticks>=1025,'actual ticks: '+ticks);
 assert.ok(s.receipts.length<1024);
 console.log('Clock soak:',ticks,'authoritative minutes;',s.receipts.length,'manager receipts;',s.settled.length,'settlements');
});

test('active clock at existing player receipt cap; manual legacy snapshots do not switch mid-fixture',()=>{
 let s=newSharedWorld('cap','a',['b'],42,'balanced-v1',['BSBL']),at=100000,n=0;
 const cmd=(actor,command,ok=true)=>{const r=apply(s,actor,'cap-'+(++n),s.lobby.revision,command,at);assert.equal(r.ok,ok,r.reason);if(ok)s=r.state;return r};
 const f=s.opening.fixtures[0].game;
 cmd('a',{kind:'claim',clubId:f.homeTeamId});cmd('b',{kind:'claim',clubId:f.awayTeamId});cmd('a',{kind:'fixture-live',enabled:true});cmd('a',{kind:'ready',ready:true});cmd('b',{kind:'ready',ready:true});cmd('a',{kind:'start'});
 const key=s.headsUp[0].key;
 cmd('a',{kind:'fixture-ready',fixture:key});cmd('b',{kind:'fixture-ready',fixture:key});
 const old=structuredClone(s);delete old.headsUp[0].nextStepAt;
 at+=1000;const manual=apply(old,'a','legacy-step',old.lobby.revision,{kind:'fixture-step',fixture:key},at);
 assert.equal(manual.ok,true);assert.equal(manual.state.headsUp[0].nextStepAt,undefined);
 const due=s.headsUp[0].nextStepAt;
 // Simulate the already-full prior management receipt ledger.
 while(s.receipts.length<1024)s.receipts.push({actorId:'a',actionId:'filled-'+s.receipts.length,signature:'{}'});
 at=due;
 cmd('b',{kind:'fixture-clock',fixture:key,due});
 assert.equal(s.receipts.length,1024);assert.equal(projectSharedWorld(s,'a').liveFixtures[0].clock.total,1);
 cmd('a',{kind:'fixture-pause',fixture:key},false);
});
