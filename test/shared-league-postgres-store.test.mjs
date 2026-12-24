import assert from 'node:assert/strict';
import {test} from 'node:test';
import {createServer as createViteServer} from 'vite';
import {createSharedLeaguePostgresStore} from '../server/sharedLeaguePostgresStore.mjs';
import {createSharedLeagueRequestAdapter} from '../server/sharedLeagueRequestAdapter.mjs';
const host='00000000-0000-4000-8000-000000000011',friend='00000000-0000-4000-8000-000000000012',world='00000000-0000-4000-8000-000000000013';
const json=v=>JSON.parse(JSON.stringify(v));
/** Strict query-client fake: models transaction snapshot/rollback, row lock serialization,
 * constraints and row counts. SQL syntax, driver encoding and role grants remain DB tests. */
function mockPool(initial){
 let persisted={world:{id:world,host_id:host,revision:'0',engine_version:String(initial.opening.engineVersion),difficulty:initial.difficulty,phase:initial.phase,snapshot:json(initial)},members:[{account_id:host,club_id:null}],invites:[],receipts:[],fixtures:[]};
 let lock=Promise.resolve(),failure='',writes=0;
 const calls=[];
 return {calls,read:()=>structuredClone(persisted),writes:()=>writes,failNext:sql=>{failure=sql;},async connect(){
  let transaction,unlock,dirty=false,active=false;
  const result=rows=>({rows:structuredClone(rows),rowCount:rows.length});
  const updated=()=>{dirty=true;return {rows:[],rowCount:1};};
  return {async query(sql,p=[]){
   calls.push({sql,p});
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
   if(sql.startsWith('SELECT account_id, action_id,'))return result(transaction.receipts);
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
  const req=async(t,op='',body)=>{const r=await handler(new Request('https://test.invalid/worlds/'+world+(op?'/'+op:''),{method:op?'POST':'GET',headers:{Authorization:'Bearer '+t,...(op?{'Content-Type':'application/json'}:{})},...(op?{body:JSON.stringify(body)}:{})}));return {status:r.status,body:await r.json()};};
  const action=(t,actionId,expectedRevision,command)=>req(t,'action',{actionId,expectedRevision,command});
  const i=await req('h','invite',{expectedRevision:0,expiresInSeconds:60});assert.equal(i.status,201);
  assert.equal(pool.read().invites.length,1);assert.equal(JSON.stringify(pool.read()).includes(i.body.token),false);
  const second=await req('h','invite',{expectedRevision:1,expiresInSeconds:60});assert.equal(second.status,201);
  assert.equal((await req('h','revoke-invite',{expectedRevision:2,token:second.body.token})).status,200);assert.equal(pool.read().invites.length,1);
  assert.equal((await req('f','redeem',{token:i.body.token})).status,200);assert.equal(pool.read().invites[0].redeemed_by,friend);assert.equal(pool.read().members.length,2);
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
  assert.equal((await action('f','day',10,{kind:'day-ready',day,ready:true})).body.duplicate,true);assert.deepEqual(pool.read(),committed);
  // Reject a malformed callback attempting to rewrite a settled result/revision.
  await assert.rejects(store.transact(world,record=>{record.state.lobby.revision++;record.state.settled[0].result.homeScore++;return {response:'bad',next:record};}),/Cannot rewrite settlement/);
  assert.deepEqual(pool.read(),committed);
  assert.ok(pool.calls.filter(c=>c.sql.includes('hardwood_private')).every(c=>c.sql.includes('$1')&&c.p[0]===world));
 }finally{await vite.close();}
});
