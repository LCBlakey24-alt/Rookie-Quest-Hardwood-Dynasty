import assert from 'node:assert/strict';
import {test} from 'node:test';
import {createServer as createViteServer} from 'vite';
import {createSharedLeaguePostgresStore} from '../server/sharedLeaguePostgresStore.mjs';
import {createSharedLeagueRequestAdapter,createSharedLeagueDeadlineProcessor} from '../server/sharedLeagueRequestAdapter.mjs';
const host='00000000-0000-4000-8000-000000000011',friend='00000000-0000-4000-8000-000000000012',world='00000000-0000-4000-8000-000000000013';
const json=v=>JSON.parse(JSON.stringify(v));
/** Strict query-client fake: models transaction snapshot/rollback, row lock serialization,
 * constraints and row counts. SQL syntax, driver encoding and role grants remain DB tests. */
function mockPool(initial,{recordCalls=true}={}){
 let persisted={world:{id:world,host_id:host,revision:String(initial.lobby.revision),engine_version:String(initial.opening.engineVersion),difficulty:initial.difficulty,phase:initial.phase,snapshot:json(initial)},members:initial.lobby.managers.map(m=>({account_id:m.accountId,club_id:m.clubId??null})),invites:[],receipts:initial.receipts.map((r,i)=>({account_id:r.actorId,action_id:r.actionId,signature:r.signature,revision:String(i+1)})),fixtures:[]};
 let lock=Promise.resolve(),failure='',writes=0;
 const calls=[];
 return {calls,read:()=>structuredClone(persisted),writes:()=>writes,failNext:sql=>{failure=sql;},async connect(){
  let transaction,unlock,dirty=false,active=false;
  const result=rows=>({rows:structuredClone(rows),rowCount:rows.length});
  const updated=()=>{dirty=true;return {rows:[],rowCount:1};};
  return {async query(sql,p=[]){
   if(recordCalls)calls.push({sql,p});
   if(sql==='BEGIN'){active=true;return result([]);}
   assert.ok(active,'statement outside transaction');
   if(sql.includes('FOR UPDATE')){assert.equal(sql,'SELECT id, host_id, revision, engine_version, difficulty, phase, snapshot FROM hardwood_private.worlds WHERE id=$1 FOR UPDATE');const previous=lock;lock=new Promise(ok=>{unlock=ok;});await previous;transaction=structuredClone(persisted);return result(p[0]===world?[transaction.world]:[]);}
   assert.ok(transaction,'world row must be locked first');
   if(sql==='COMMIT'){if(dirty){persisted=transaction;writes++;}active=false;unlock();unlock=undefined;return result([]);}
   if(sql==='ROLLBACK'){active=false;unlock();unlock=undefined;return result([]);}
   assert.equal(p[0],world,'parameterized world selector');
   if(failure&&sql.startsWith(failure)){failure='';throw new Error('injected transaction failure');}
   if(sql.startsWith('SELECT account_id, club_id'))return result(transaction.members);
   if(sql.startsWith('SELECT token_hash,'))return result(transaction.invites);
   if(sql.startsWith('SELECT account_id, action_id,')){
    if(sql.includes('account_id=$2'))return result(transaction.receipts.filter(r=>r.account_id===p[1]&&r.action_id===p[2]));
    if(sql.includes('LIMIT 128'))return result([...transaction.receipts].sort((a,b)=>Number(b.revision)-Number(a.revision)).slice(0,128));
    return result(transaction.receipts);
   }
   if(sql.startsWith('SELECT season, league,'))return result(transaction.fixtures);
   if(sql.startsWith('INSERT INTO hardwood_private.memberships')){assert.ok(!transaction.members.some(m=>m.account_id===p[1]||p[2]&&m.club_id===p[2]));transaction.members.push({account_id:p[1],club_id:p[2]});return updated();}
   if(sql.startsWith('UPDATE hardwood_private.memberships')){const r=transaction.members.find(m=>m.account_id===p[1]);assert.ok(r);assert.ok(!transaction.members.some(m=>m.account_id!==p[1]&&p[2]&&m.club_id===p[2]));r.club_id=p[2];return updated();}
   if(sql.startsWith('INSERT INTO hardwood_private.invites')){assert.ok(!transaction.invites.some(i=>i.token_hash===p[1]));transaction.invites.push({token_hash:p[1],expires_at:p[2],redeemed_by:null,redeemed_at:null});return updated();}
   if(sql.startsWith('UPDATE hardwood_private.invites')){const i=transaction.invites.find(i=>i.token_hash===p[1]&&!i.redeemed_by);assert.ok(i);i.redeemed_by=p[2];i.redeemed_at=p[3];return updated();}
   if(sql.startsWith('DELETE FROM hardwood_private.invites')){const i=transaction.invites.findIndex(i=>i.token_hash===p[1]&&!i.redeemed_by);assert.ok(i>=0);transaction.invites.splice(i,1);return updated();}
   if(sql.startsWith('INSERT INTO hardwood_private.action_receipts')){assert.ok(!transaction.receipts.some(r=>r.account_id===p[1]&&r.action_id===p[2]));transaction.receipts.push({account_id:p[1],action_id:p[2],signature:p[3],revision:String(p[4])});return updated();}
   if(sql.startsWith('INSERT INTO hardwood_private.fixture_settlements')){assert.ok(!transaction.fixtures.some(f=>f.season===p[1]&&f.league===p[2]&&f.fixture_id===p[3]));transaction.fixtures.push({season:p[1],league:p[2],fixture_id:p[3],result:JSON.parse(p[4])});return updated();}
   if(sql.startsWith('UPDATE hardwood_private.worlds')){if(Number(transaction.world.revision)!==p[6])return {rows:[],rowCount:0};transaction.world={...transaction.world,revision:String(p[1]),engine_version:p[2],difficulty:p[3],phase:p[4],snapshot:JSON.parse(p[5])};return updated();}
   throw new Error('Unexpected SQL '+sql);
  },release(){assert.equal(active,false,'connection released with open transaction');}};
 }};
}

test('Postgres store query contract atomically mirrors membership, invite, receipt, fixtures and revision; rolls back partial settlement', {timeout:120000},async()=>{
 const vite=await createViteServer({configFile:false,appType:'custom',optimizeDeps:{noDiscovery:true,include:[]},server:{middlewareMode:true,watch:null,ws:false}});
 try{
  const {newSharedWorld,applySharedWorldCommand,projectSharedWorld}=await vite.ssrLoadModule('/src/game/sharedLeagueWorld.ts');
  const state=newSharedWorld(world,host,[],117,'balanced-v1',['BSBL']);
  const pool=mockPool(state),store=createSharedLeaguePostgresStore(pool);
  const deps={verifyIdentity:async t=>({accountId:t==='h'?host:friend}),store,applyCommand:applySharedWorldCommand,projectWorld:projectSharedWorld,now:()=>100000};
  let handler=createSharedLeagueRequestAdapter(deps);
  const req=async(t,op='',body)=>{const post=op&&op!=='invites';const r=await handler(new Request('https://test.invalid/worlds/'+world+(op?'/'+op:''),{method:post?'POST':'GET',headers:{Authorization:'Bearer '+t,...(post?{'Content-Type':'application/json'}:{})},...(post?{body:JSON.stringify(body)}:{})}));return {status:r.status,body:await r.json()};};
  const action=(t,actionId,expectedRevision,command)=>req(t,'action',{actionId,expectedRevision,command});
  const i=await req('h','invite',{expectedRevision:0,expiresInSeconds:60});assert.equal(i.status,201);
  assert.equal(pool.read().invites.length,1);assert.equal(JSON.stringify(pool.read()).includes(i.body.token),false);
  const second=await req('h','invite',{expectedRevision:1,expiresInSeconds:60});assert.equal(second.status,201);
  const current=(await req('h','invites')).body;
  assert.deepEqual(current.invites.map(x=>x.inviteId),[i.body.inviteId,second.body.inviteId]);
  const beforeList=pool.writes();
  assert.equal((await req('h','revoke-invite',{expectedRevision:2,inviteId:current.invites[1].inviteId})).status,200);assert.equal(pool.read().invites.length,1);
  assert.equal(pool.writes(),beforeList+1);
  const beforeRedeem=pool.read(),redeemWrites=pool.writes();
  pool.failNext('UPDATE hardwood_private.worlds');
  assert.equal((await req('f','redeem',{token:i.body.token})).status,503);
  assert.deepEqual(pool.read(),beforeRedeem);assert.equal(pool.writes(),redeemWrites);
  const joined=await Promise.all([req('f','redeem',{token:i.body.token}),req('f','redeem',{token:i.body.token})]);
  assert.ok(joined.every(x=>x.status===200));assert.deepEqual(joined[0].body,joined[1].body);
  assert.equal(pool.writes(),redeemWrites+1);assert.equal(pool.read().invites[0].redeemed_by,friend);assert.equal(pool.read().members.length,2);
  const clubs=(await req('h')).body.clubs;
  const claim=await Promise.all([action('h','c',4,{kind:'claim',clubId:clubs[0].id}),action('f','c',4,{kind:'claim',clubId:clubs[0].id})]);
  assert.deepEqual(claim.map(r=>r.status).sort(),[200,409]);
  const other=claim[0].status===409?'h':'f';assert.equal((await action(other,'c',5,{kind:'claim',clubId:clubs[1].id})).status,200);
  assert.equal((await action('h','r',6,{kind:'ready',ready:true})).status,200);
  assert.equal((await action('f','r',7,{kind:'ready',ready:true})).status,200);
  assert.equal((await action('h','start',8,{kind:'start'})).status,200);
  const day=(await req('h')).body.calendar.day;
  assert.equal((await action('h','day',9,{kind:'day-ready',day,ready:true})).status,200);
  const before=pool.read(),writes=pool.writes();
  // Last-ready creates receipts and settlements, but failed final CAS write must roll all back.
  pool.failNext('UPDATE hardwood_private.worlds');
  const failed=await action('f','day',10,{kind:'day-ready',day,ready:true});assert.equal(failed.status,503);
  assert.deepEqual(pool.read(),before);assert.equal(pool.writes(),writes);
  assert.ok(pool.calls.some(c=>c.sql==='ROLLBACK'));
  const done=await Promise.all([action('f','day',10,{kind:'day-ready',day,ready:true}),action('f','day',10,{kind:'day-ready',day,ready:true})]);
  assert.ok(done.every(r=>r.status===200));assert.equal(done.filter(r=>r.body.duplicate).length,1);assert.equal(pool.writes(),writes+1);
  const committed=pool.read();assert.ok(committed.fixtures.length>1);assert.equal(committed.world.revision,'11');assert.equal(committed.world.snapshot.calendar.day,day+1);
  assert.equal(committed.fixtures.length,committed.world.snapshot.settled.length);assert.equal(committed.receipts.length,committed.world.snapshot.receipts.length);
  handler=createSharedLeagueRequestAdapter({...deps,store:createSharedLeaguePostgresStore(pool)});
  assert.deepEqual((await req('h')).body.results,(await req('f')).body.results);
  assert.deepEqual((await req('f','redeem',{token:i.body.token})).body,(await req('f')).body);
  assert.deepEqual(pool.read(),committed);
  assert.equal((await action('f','day',10,{kind:'day-ready',day,ready:true})).body.duplicate,true);assert.deepEqual(pool.read(),committed);
  // Reject a malformed callback attempting to rewrite a settled result/revision.
  await assert.rejects(store.transact(world,record=>{record.state.lobby.revision++;record.state.settled[0].result.homeScore++;return {response:'bad',next:record};}),/Cannot rewrite settlement/);
  assert.deepEqual(pool.read(),committed);
  assert.ok(pool.calls.filter(c=>c.sql.includes('hardwood_private')).every(c=>c.sql.includes('$1')&&c.p[0]===world));
 }finally{await vite.close();}
});

test('authenticated private manager contacts are isolated, atomic and retry safe; host cannot read rivals or change their blocks', {timeout:120000},async()=>{
 const vite=await createViteServer({configFile:false,appType:'custom',optimizeDeps:{noDiscovery:true,include:[]},server:{middlewareMode:true,watch:null,ws:false}});
 try{
  const {newSharedWorld,applySharedWorldCommand,projectSharedWorld}=await vite.ssrLoadModule('/src/game/sharedLeagueWorld.ts');
  const rival='00000000-0000-4000-8000-000000000014',outsider='00000000-0000-4000-8000-000000000015';
  const state=newSharedWorld(world,host,[],77,'balanced-v1',['BSBL']);
  const pool=mockPool(state),store=createSharedLeaguePostgresStore(pool);
  const sessions={h:host,f:friend,r:rival,x:outsider};
  const deps={verifyIdentity:async t=>sessions[t]?{accountId:sessions[t]}:null,store,applyCommand:applySharedWorldCommand,projectWorld:projectSharedWorld,now:()=>100000};
  let handler=createSharedLeagueRequestAdapter(deps);
  const req=async(t,op='',body)=>{const r=await handler(new Request('https://test.invalid/worlds/'+world+(op?'/'+op:''),{method:op?'POST':'GET',headers:{Authorization:'Bearer '+t,...(op?{'Content-Type':'application/json'}:{})},...(op?{body:JSON.stringify(body)}:{})}));return {status:r.status,body:await r.json()};};
  const action=(t,actionId,expectedRevision,command)=>req(t,'action',{actionId,expectedRevision,command});
  const rev=()=>Number(pool.read().world.revision);
  const act=async(t,id,c,status=200)=>{const r=await action(t,id,rev(),c);assert.equal(r.status,status,JSON.stringify(r.body));return r.body;};
  for(const t of ['f','r']){
   const i=await req('h','invite',{expectedRevision:rev(),expiresInSeconds:60});assert.equal(i.status,201);
   assert.equal((await req(t,'redeem',{token:i.body.token})).status,200);
  }
  const clubs=(await req('h')).body.clubs;
  for(const [i,t] of ['h','f','r'].entries())assert.equal((await act(t,'claim',{kind:'claim',clubId:clubs[i].id})).view.own.clubId,clubs[i].id);
  const msg=(toClubId,text,channel='phone')=>({kind:'send-message',toClubId,channel,text});
  await act('f','before-start',msg(clubs[2].id,'Hello'),409);
  assert.equal((await req('f')).body.managerContact,null);
  for(const t of ['h','f','r'])await act(t,'ready',{kind:'ready',ready:true});
  await act('h','start',{kind:'start'});
  assert.equal((await req('x')).status,404);
  await act('x','unauthorised',msg(clubs[2].id,'No'),404);
  await act('f','invalid-spoof',{...msg(clubs[2].id,'No'),accountId:host},409);
  await act('f','invalid-cpu',msg(clubs[3].id,'No'),409);
  await act('f','invalid-self',msg(clubs[1].id,'No'),409);
  await act('f','invalid-empty',msg(clubs[2].id,'   '),409);
  await act('f','invalid-control',msg(clubs[2].id,'bad\u0000text'),409);
  await act('f','invalid-length',msg(clubs[2].id,'x'.repeat(501)),409);
  const day=(await req('h')).body.calendar.day;
  await act('f','day-ready',{kind:'day-ready',day,ready:true});
  const before=pool.read(),writes=pool.writes(),revision=rev();
  pool.failNext('UPDATE hardwood_private.worlds');
  const command=msg(clubs[2].id,'Discuss a friendly next season?');
  assert.equal((await action('f','message',revision,command)).status,503);
  assert.deepEqual(pool.read(),before);assert.equal(pool.writes(),writes);
  const attempts=await Promise.all([action('f','message',revision,command),action('f','message',revision,command)]);
  assert.ok(attempts.every(r=>r.status===200));assert.equal(attempts.filter(r=>r.body.duplicate).length,1);
  assert.equal(pool.writes(),writes+1);assert.equal(pool.read().world.snapshot.managerMessages.length,1);
  assert.equal((await action('f','message',revision,msg(clubs[2].id,'Different'))).status,409);
  assert.equal((await action('r','stale',revision,msg(clubs[1].id,'Stale'))).status,409);
  handler=createSharedLeagueRequestAdapter({...deps,store:createSharedLeaguePostgresStore(pool)});
  const f=(await req('f')).body,r=(await req('r')).body,h=(await req('h')).body;
  assert.deepEqual(f.managerContact.messages,r.managerContact.messages);
  assert.equal(f.managerContact.messages[0].text,command.text);
  assert.equal(f.managerContact.messages[0].day,day);
  assert.equal(f.managerContact.messages[0].fromClubId,clubs[1].id);
  assert.ok(f.own.ready);assert.equal(f.calendar.day,day);assert.deepEqual(f.results,[]);
  assert.deepEqual(h.managerContact.messages,[]);
  for(const id of [host,friend,rival,outsider])assert.equal(JSON.stringify(r).includes(id),false);
  await act('r','reply',msg(clubs[1].id,'Sounds good','email'));
  assert.equal((await req('f')).body.managerContact.messages.length,2);
  const block={kind:'block-manager',clubId:clubs[1].id,blocked:true};
  await act('r','block',block);
  assert.deepEqual((await req('r')).body.managerContact.blockedClubIds,[clubs[1].id]);
  assert.deepEqual((await req('f')).body.managerContact.blockedClubIds,[]);
  assert.deepEqual((await req('h')).body.managerContact.blockedClubIds,[]);
  await act('f','blocked',msg(clubs[2].id,'Cannot reach you'),409);
  await act('r','blocked-reply',msg(clubs[1].id,'Cannot reach you'),409);
  await act('r','unblock',{...block,blocked:false});
  for(let n=1;n<=7;n++)await act('f','limit'+n,msg(clubs[2].id,'Message '+n));
  await act('f','over-limit',msg(clubs[2].id,'One too many'),409);
  const messages=pool.read().world.snapshot.managerMessages;
  // Existing locked store also enforces immutable private message history.
  await assert.rejects(store.transact(world,record=>{record.state.lobby.revision++;record.state.managerMessages[0].text='tampered';return {response:'bad',next:record};}),/Cannot rewrite private messages/);
  assert.deepEqual(pool.read().world.snapshot.managerMessages,messages);
  await assert.rejects(store.transact(world,record=>{record.state.lobby.revision++;const a=record.state.lobby.managers.find(m=>m.accountId===friend),b=record.state.lobby.managers.find(m=>m.accountId===rival);[a.clubId,b.clubId]=[b.clubId,a.clubId];return {response:'bad',next:record};}),/Cannot change started world ownership/);
  await act('r','day-ready',{kind:'day-ready',day,ready:true});
  assert.equal((await req('h')).body.calendar.day,day);
  await act('h','day-ready',{kind:'day-ready',day,ready:true});
  assert.equal((await req('r')).body.calendar.day,day+1);
  assert.ok((await req('f')).body.results.length>0);
  await act('f','new-day',msg(clubs[2].id,'A new day'));
  assert.equal((await req('f')).body.managerContact.messages.at(-1).day,day+1);
  assert.deepEqual((await req('h')).body.managerContact.messages,[]);
 }finally{await vite.close();}
});


test('timed deadline worker uses server clock, locked exact day and revision; rolls back deadline and settlement together', {timeout:120000},async()=>{
 const vite=await createViteServer({configFile:false,appType:'custom',optimizeDeps:{noDiscovery:true,include:[]},server:{middlewareMode:true,watch:null,ws:false}});
 try{
  const {newSharedWorld,applySharedWorldCommand,projectSharedWorld,advanceExpiredSharedWorld}=await vite.ssrLoadModule('/src/game/sharedLeagueWorld.ts');
  const pool=mockPool(newSharedWorld(world,host,[],89,'balanced-v1',['BSBL'])),store=createSharedLeaguePostgresStore(pool);
  let clock=100000;
  const deps={verifyIdentity:async t=>t==='h'?{accountId:host}:t==='f'?{accountId:friend}:null,store,applyCommand:applySharedWorldCommand,projectWorld:projectSharedWorld,now:()=>clock};
  const handler=createSharedLeagueRequestAdapter(deps);
  const worker=createSharedLeagueDeadlineProcessor({store,advanceExpired:advanceExpiredSharedWorld,now:()=>clock});
  const req=async(t,op='',body)=>{const r=await handler(new Request('https://test.invalid/worlds/'+world+(op?'/'+op:''),{method:op?'POST':'GET',headers:{Authorization:'Bearer '+t,...(op?{'Content-Type':'application/json'}:{})},...(op?{body:JSON.stringify(body)}:{})}));return {status:r.status,body:await r.json()};};
  const rev=()=>Number(pool.read().world.revision);
  const act=async(t,actionId,command,status=200)=>{const r=await req(t,'action',{actionId,expectedRevision:rev(),command});assert.equal(r.status,status,JSON.stringify(r.body.error));return r.body.view;};
  assert.equal((await worker(world)).advanced,false);
  const invite=await req('h','invite',{expectedRevision:0,expiresInSeconds:60});assert.equal(invite.status,201);
  assert.equal((await req('f','redeem',{token:invite.body.token})).status,200);
  const clubs=(await req('h')).body.clubs;
  await act('h','claim-h',{kind:'claim',clubId:clubs[0].id});await act('f','claim-f',{kind:'claim',clubId:clubs[1].id});
  await act('f','cannot-set',{kind:'timed-days',enabled:true},409);
  await act('h','five-min',{kind:'timed-days',enabled:true,minutes:5});
  await act('h','ready-h',{kind:'ready',ready:true});await act('f','ready-f',{kind:'ready',ready:true});
  const started=await act('h','start',{kind:'start'});
  const day=started.calendar.day,deadlineAt=started.timedDays.deadlineAt;
  assert.equal(deadlineAt,clock+300000);
  const stale={revision:started.revision,day,deadlineAt};
  await act('h','day-h',{kind:'day-ready',day,ready:true});
  const job={revision:rev(),day,deadlineAt};
  const before=pool.read(),writes=pool.writes();
  clock=deadlineAt-1;assert.equal((await worker(world,job)).advanced,false);
  clock=deadlineAt;assert.equal((await worker(world,stale)).advanced,false);
  await act('f','late',{kind:'day-ready',day,ready:true},409);
  await act('h','forged-tick',{kind:'deadline-tick',expectedDeadline:deadlineAt},409);
  assert.deepEqual(pool.read(),before);assert.equal(pool.writes(),writes);
  pool.failNext('UPDATE hardwood_private.worlds');
  await assert.rejects(worker(world,job),/injected transaction failure/);
  assert.deepEqual(pool.read(),before);assert.equal(pool.writes(),writes);
  const contended=await Promise.all([worker(world,job),worker(world,job)]);
  assert.equal(contended.filter(x=>x.advanced).length,1);assert.equal(pool.writes(),writes+1);
  const after=pool.read();assert.equal(Number(after.world.revision),job.revision+1);
  assert.equal(after.world.snapshot.calendar.day,day+1);
  assert.equal(after.world.snapshot.timedDays.deadlineAt,clock+300000);
  assert.equal(after.world.snapshot.timedDays.lastAdvance.reason,'deadline');
  assert.ok(after.fixtures.length>0);assert.equal(after.fixtures.length,after.world.snapshot.settled.length);
  assert.ok(after.world.snapshot.plans.every(p=>!p.ready));
  const reopened=createSharedLeagueDeadlineProcessor({store:createSharedLeaguePostgresStore(pool),advanceExpired:advanceExpiredSharedWorld,now:()=>clock});
  assert.equal((await reopened(world,job)).advanced,false);
  assert.equal((await reopened(world)).advanced,false);
  assert.deepEqual(pool.read(),after);
  assert.deepEqual((await req('h')).body.results,(await req('f')).body.results);
  await assert.rejects(store.transact(world,record=>{record.state.lobby.revision++;record.state.timedDays.deadlineAt++;return {response:'bad',next:record};}),/Cannot change current deadline/);
 }finally{await vite.close();}
});

test('versioned cache migrates the full legacy ledger, ancient retry, cache tamper, conflict and rollback', {timeout:120000},async()=>{
 const vite=await createViteServer({configFile:false,appType:'custom',optimizeDeps:{noDiscovery:true,include:[]},server:{middlewareMode:true,watch:null,ws:false}});
 try{
  const {newSharedWorld,applySharedWorldCommand,projectSharedWorld}=await vite.ssrLoadModule('/src/game/sharedLeagueWorld.ts');
  let initial=newSharedWorld(world,host,[friend],42,'balanced-v1',['BSBL']);
  const history=(actor,id,command)=>{const r=applySharedWorldCommand(initial,actor,id,initial.lobby.revision,command,100000);assert.equal(r.ok,true,r.reason);initial=r.state;};
  history(host,'old-claim',{kind:'claim',clubId:initial.opening.clubs[0].club.id});
  history(friend,'old-friend',{kind:'claim',clubId:initial.opening.clubs[1].club.id});
  for(let i=2;i<1024;i++)history(host,'old-'+i,{kind:'ready',ready:i%2===0});
  assert.equal(initial.receipts.length,1024);
  const pool=mockPool(initial,{recordCalls:false});
  const deps={verifyIdentity:async t=>t==='h'?{accountId:host}:t==='f'?{accountId:friend}:null,store:createSharedLeaguePostgresStore(pool),applyCommand:applySharedWorldCommand,projectWorld:projectSharedWorld,now:()=>100000};
  let handler=createSharedLeagueRequestAdapter(deps),view;
  const request=async(token,id,revision,command)=>{const r=await handler(new Request('https://test.invalid/worlds/'+world+'/action',{method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify({actionId:id,expectedRevision:revision,command})}));return {status:r.status,body:await r.json()};};
  const cmd=async(token,id,command)=>{const r=await request(token,id,view?.revision??initial.lobby.revision,command);assert.equal(r.status,200,JSON.stringify(r.body).slice(0,200));view=r.body.view;return r};
  await cmd('h','new-1025',{kind:'ready',ready:true});
  const before=pool.read();
  assert.equal(before.world.snapshot.receiptPolicy,'ledger-v1');
  assert.equal(before.world.snapshot.receipts.length,128);
  assert.equal(before.receipts.length,1025);
  assert.ok(!before.world.snapshot.receipts.some(r=>r.actionId==='old-2'));
  handler=createSharedLeagueRequestAdapter({...deps,store:createSharedLeaguePostgresStore(pool)});
  assert.equal(applySharedWorldCommand(before.world.snapshot,host,'untrusted-cache',view.revision,{kind:'ready',ready:false},100000).ok,false);
  const writes=pool.writes();
  const retry=await request('h','old-2',2,{kind:'ready',ready:true});
  assert.equal(retry.status,200);assert.equal(retry.body.duplicate,true);
  assert.equal((await request('h','old-2',view.revision,{kind:'ready',ready:false})).status,409);
  assert.equal(pool.writes(),writes);assert.deepEqual(pool.read(),before);
  await cmd('f','new-friend-ready',{kind:'ready',ready:true});await cmd('h','new-start',{kind:'start'});
  const day=view.calendar.day;
  await cmd('h','new-day-a',{kind:'day-ready',day,ready:true});
  const pre=pool.read();
  // Failure after receipt/settlement insert must roll back. Concurrent same-ID
  // submissions resolve once, despite the recent cache having rolled.
  pool.failNext('UPDATE hardwood_private.worlds');
  const pending={kind:'day-ready',day,ready:true};
  assert.equal((await request('f','new-day-b',view.revision,pending)).status,503);
  assert.deepEqual(pool.read(),pre);
  const pair=await Promise.all([request('f','new-day-b',view.revision,pending),request('f','new-day-b',view.revision,pending)]);
  assert.ok(pair.every(r=>r.status===200));assert.equal(pair.filter(r=>r.body.duplicate===true).length,1);
  assert.equal(pair[0].body.view.calendar.day,day+1);
  assert.equal(pool.read().receipts.length,pre.receipts.length+1);
  assert.equal(pool.read().world.snapshot.receipts.length,128);
  await assert.rejects(deps.store.transact(world,record=>{record.state.lobby.revision++;delete record.state.receiptPolicy;return {response:'bad',next:record};}),/Cannot downgrade receipt policy/);
  await assert.rejects(deps.store.transact(world,record=>{record.state.lobby.revision++;record.state.receipts[0].signature='forged';return {response:'bad',next:record};}),/Invalid action receipt append/);
  console.log('Bounded receipt migration:',pool.read().receipts.length,'immutable receipts; cache',pool.read().world.snapshot.receipts.length);
 }finally{await vite.close();}
});

test('actual season date progression crosses 1024 explicit actions with bounded snapshot and immutable retry map', {timeout:120000},async()=>{
 const vite=await createViteServer({configFile:false,appType:'custom',optimizeDeps:{noDiscovery:true,include:[]},server:{middlewareMode:true,watch:null,ws:false}});
 try{
  const {newSharedWorld,applySharedWorldCommand,projectSharedWorld,parseWorldCommand}=await vite.ssrLoadModule('/src/game/sharedLeagueWorld.ts');
  const ids=Array.from({length:10},(_,i)=>'manager-'+i),ledger=new Map();
  let state=newSharedWorld('soak-world',ids[0],ids.slice(1),42,'balanced-v1',['BSBL']),n=0;
  const invoke=(actor,actionId,revision,command)=>applySharedWorldCommand(state,actor,actionId,revision,command,100000,{actorId:actor,actionId,receipt:ledger.get(actor+':'+actionId)??null});
  const cmd=(actor,command,actionId='season-'+(++n))=>{const r=invoke(actor,actionId,state.lobby.revision,command);assert.equal(r.ok,true,r.reason);assert.equal(r.duplicate,undefined);state=r.state;ledger.set(actor+':'+actionId,{actorId:actor,actionId,signature:JSON.stringify(parseWorldCommand(command))});assert.ok(state.receipts.length<=128)};
  const clubs=state.opening.clubs.slice(0,10);
  for(const [i,c] of clubs.entries())cmd(ids[i],{kind:'claim',clubId:c.club.id});
  for(const actor of ids)cmd(actor,{kind:'ready',ready:true});
  cmd(ids[0],{kind:'start'});
  const original={kind:'tactics',tactics:{...projectSharedWorld(state,ids[0]).own.tactics,pace:'Slow'}};
  const startRevision=state.lobby.revision;
  cmd(ids[0],original,'ancient-tactics');
  let days=0;
  while(state.phase==='match'&&n<1050){
   const day=state.calendar.day;
   for(const actor of ids)cmd(actor,{kind:'day-ready',day,ready:true});
   state=JSON.parse(JSON.stringify(state));
   days++;
  }
  assert.ok(ledger.size>1024);assert.ok(days>=100);assert.equal(state.receipts.length,128);
  assert.ok(!state.receipts.some(r=>r.actionId==='ancient-tactics'));
  const before=state;
  const retry=invoke(ids[0],'ancient-tactics',startRevision,original);
  assert.equal(retry.ok,true);assert.equal(retry.duplicate,true);assert.equal(retry.state,before);
  const conflict=invoke(ids[0],'ancient-tactics',state.lobby.revision,{...original,tactics:{...original.tactics,pace:'Fast'}});
  assert.equal(conflict.ok,false);assert.equal(conflict.state,before);
  console.log('Actual season:',days,'days;',ledger.size,'explicit receipts;',state.settled.length,'fixtures;',state.receipts.length,'snapshot receipts');
 }finally{await vite.close();}
});
