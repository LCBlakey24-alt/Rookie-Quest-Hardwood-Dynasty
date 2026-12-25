import assert from 'node:assert/strict';
import {test} from 'node:test';
import {createServer as createViteServer} from 'vite';
import {createSharedLeagueRequestAdapter,createSupabaseIdentityVerifier} from '../server/sharedLeagueRequestAdapter.mjs';

const host='00000000-0000-4000-8000-000000000001',friend='00000000-0000-4000-8000-000000000002',stranger='00000000-0000-4000-8000-000000000003';
const worldId='00000000-0000-4000-8000-000000000004',otherId='00000000-0000-4000-8000-000000000005';
const user=id=>({id,is_anonymous:false,email_confirmed_at:'2026-12-01T00:00:00Z'});
const mockAuth={auth:{async getUser(token){
 const users={host:user(host),friend:user(friend),stranger:user(stranger),guest:{...user(stranger),is_anonymous:true},unconfirmed:{...user(stranger),email_confirmed_at:null}};
 return users[token]?{data:{user:users[token]}}:{error:{message:'invalid'},data:{user:null}};
}}};
// Model serialization and rollback with a single lock and snapshot commit. No database claims.
function memoryStore(initial){
 const rows=new Map(initial);let queue=Promise.resolve(),writes=0;
 return {transact(id,callback){const op=queue.then(()=>{const before=rows.get(id);const result=callback(structuredClone(before));if(result.next){rows.set(id,structuredClone(result.next));writes++;}return result.response;});queue=op.catch(()=>{});return op;},read:id=>structuredClone(rows.get(id)),writes:()=>writes};
}

test('verified request adapter enforces membership, private invitations, exact day/revision and durable-store contract', {timeout:120000},async()=>{
 const vite=await createViteServer({configFile:false,appType:'custom',optimizeDeps:{noDiscovery:true,include:[]},server:{middlewareMode:true,watch:null,ws:false}});
 try{
  const {newSharedWorld,applySharedWorldCommand,projectSharedWorld}=await vite.ssrLoadModule('/src/game/sharedLeagueWorld.ts');
  const state=newSharedWorld(worldId,host,[],11,'balanced-v1',['BSBL']);
  const other=newSharedWorld(otherId,stranger,[],11,'balanced-v1',['BSBL']);
  const store=memoryStore([[worldId,{state,invites:[]}],[otherId,{state:other,invites:[]}]]);
  let time=10_000;
  const deps={verifyIdentity:createSupabaseIdentityVerifier(mockAuth),store,applyCommand:applySharedWorldCommand,projectWorld:projectSharedWorld,now:()=>time};
  let handle=createSharedLeagueRequestAdapter(deps);
  const req=async(token,op='',body,id=worldId,headers={})=>{
   const post=op&&op!=='invites';
   const response=await handle(new Request('https://private-test.invalid/worlds/'+id+(op?'/'+op:''),{method:post?'POST':'GET',headers:{...(token?{Authorization:'Bearer '+token}:{}),...(post?{'Content-Type':'application/json'}:{}),...headers},...(post?{body:JSON.stringify(body)}:{})}));
   return {status:response.status,body:await response.json()};
  };
  const action=(token,actionId,expectedRevision,command)=>req(token,'action',{actionId,expectedRevision,command});
  for(const token of [null,'bad','guest','unconfirmed'])assert.equal((await req(token)).status,401);
  assert.equal((await req('stranger','','',worldId,{'X-Account-Id':host})).status,400);
  assert.equal((await req('friend')).status,404);assert.equal((await req('host','','',otherId)).status,404);
  assert.equal((await req('friend','invite',{expectedRevision:0,expiresInSeconds:60})).status,404);
  const expired=await req('host','invite',{expectedRevision:0,expiresInSeconds:60});assert.equal(expired.status,201);
  assert.equal(JSON.stringify(store.read(worldId)).includes(expired.body.token),false);
  time+=60001;
  const expiredView=await req('host','invites');
  assert.equal(expiredView.status,200);
  assert.deepEqual(expiredView.body,{revision:1,invites:[{inviteId:expired.body.inviteId,expiresAt:expired.body.expiresAt,status:'expired'}]});
  assert.equal((await req('friend','redeem',{token:expired.body.token})).status,404);
  const revoked=await req('host','invite',{expectedRevision:1,expiresInSeconds:60});assert.equal(revoked.status,201);
  // The host could lose the original 201 response. A fresh GET must let them
  // revoke without ever re-exposing a secret/bearer hash.
  const lost=(await req('host','invites')).body;
  assert.deepEqual(lost.invites,[{inviteId:revoked.body.inviteId,expiresAt:revoked.body.expiresAt,status:'pending'}]);
  const persistedHash=store.read(worldId).invites[0].hash;
  for(const secret of [revoked.body.token,persistedHash,friend])assert.equal(JSON.stringify(lost).includes(secret),false);
  assert.equal((await req('friend','invites')).status,404);
  assert.equal((await req('host','invites',undefined,otherId)).status,404);
  assert.equal((await req('host','revoke-invite',{expectedRevision:1,inviteId:lost.invites[0].inviteId})).status,409);
  assert.equal((await req('host','revoke-invite',{expectedRevision:2,inviteId:lost.invites[0].inviteId})).status,200);
  assert.deepEqual((await req('host','invites')).body.invites,[]);
  assert.equal((await req('friend','redeem',{token:revoked.body.token})).status,404);
  assert.equal((await req('friend','redeem',{token:revoked.body.inviteId})).status,404);
  const valid=await req('host','invite',{expectedRevision:3,expiresInSeconds:60});assert.equal(valid.status,201);
  assert.equal((await req('friend','redeem',{token:valid.body.token},otherId)).status,404);
  const beforeRedemption=store.writes();
  const simultaneous=await Promise.all([req('friend','redeem',{token:valid.body.token}),req('friend','redeem',{token:valid.body.token})]);
  assert.ok(simultaneous.every(r=>r.status===200));assert.deepEqual(simultaneous[0].body,simultaneous[1].body);
  assert.equal(store.writes(),beforeRedemption+1);
  assert.equal((await req('stranger','redeem',{token:valid.body.token})).status,404);
  assert.equal((await req('friend','invites')).status,403);
  assert.equal((await req('host','revoke-invite',{expectedRevision:5,inviteId:valid.body.inviteId})).status,404);
  const used=(await req('host','invites')).body;
  assert.equal(used.invites[0].status,'redeemed');
  assert.equal(JSON.stringify(used).includes(friend),false);
  assert.equal(JSON.stringify(used).includes(valid.body.token),false);
  assert.equal((await req('friend','invite',{expectedRevision:5,expiresInSeconds:60})).status,403);
  const h=(await req('host')).body;assert.equal(h.revision,5);assert.equal(h.managers.length,2);
  assert.equal(JSON.stringify(h).includes(friend),false);assert.equal(JSON.stringify(h).includes(valid.body.token),false);
  const [home,away]=h.clubs;
  const claims=await Promise.all([action('host','claim',5,{kind:'claim',clubId:home.id}),action('friend','claim',5,{kind:'claim',clubId:home.id})]);
  assert.deepEqual(claims.map(r=>r.status).sort(),[200,409]);
  const second=claims[0].status===409?'host':'friend';
  assert.equal((await action(second,'claim',6,{kind:'claim',clubId:away.id})).status,200);
  assert.equal((await action('host','ready',7,{kind:'ready',ready:true})).status,200);
  assert.equal((await action('friend','ready',8,{kind:'ready',ready:true})).status,200);
  assert.equal((await action('friend','start',9,{kind:'start'})).status,409);
  assert.equal((await action('host','start',9,{kind:'start'})).status,200);
  assert.equal((await req('host','invite',{expectedRevision:10,expiresInSeconds:60})).status,403);
  assert.equal((await req('host','invites')).status,403);
  time+=60001;handle=createSharedLeagueRequestAdapter(deps);
  const beforeRecovery=store.writes();
  assert.deepEqual((await req('friend','redeem',{token:valid.body.token})).body,(await req('friend')).body);
  assert.equal((await req('stranger','redeem',{token:valid.body.token})).status,404);
  assert.equal(store.writes(),beforeRecovery);
  const day=(await req('host')).body.calendar.day;
  assert.equal((await action('host','spoof',10,{kind:'day-ready',day,ready:true,accountId:friend})).status,409);
  assert.equal((await action('host','day',10,{kind:'day-ready',day,ready:true})).status,200);
  assert.equal(store.read(worldId).state.settled.length,0);
  const before=store.writes();
  const same=await Promise.all([action('friend','day',11,{kind:'day-ready',day,ready:true}),action('friend','day',11,{kind:'day-ready',day,ready:true})]);
  assert.equal(same[0].status,200);assert.equal(same[1].status,200);assert.equal(same.filter(r=>r.body.duplicate).length,1);
  assert.equal(store.writes(),before+1);assert.equal(store.read(worldId).state.calendar.day,day+1);
  const results=store.read(worldId).state.settled;assert.ok(results.length>1);assert.equal(new Set(results.map(f=>f.fixture.game.id)).size,results.length);
  handle=createSharedLeagueRequestAdapter(deps); // new request adapter, same authoritative store
  const a=(await req('host')).body,b=(await req('friend')).body;
  assert.deepEqual(a.results,b.results);assert.equal(a.calendar.day,day+1);
  assert.ok(a.managers.every(m=>!m.matchReady));assert.equal((await action('friend','new-old-day',12,{kind:'day-ready',day,ready:true})).status,409);
  assert.deepEqual(store.read(worldId).state.settled,results);
  assert.equal(store.read(otherId).state.lobby.revision,0);
  // Two different, verified accounts contend for a single-use invitation in a
  // separate world. Only one may win and the primary world is unchanged.
  const primary=store.read(worldId);
  const contested=await req('stranger','invite',{expectedRevision:0,expiresInSeconds:60},otherId);
  assert.equal(contested.status,201);
  const writes=store.writes();
  const claimants=await Promise.all(['host','friend'].map(t=>req(t,'redeem',{token:contested.body.token},otherId)));
  assert.deepEqual(claimants.map(r=>r.status).sort(),[200,404]);
  assert.equal(store.writes(),writes+1);
  assert.equal(store.read(otherId).state.lobby.managers.length,2);
  const winner=claimants[0].status===200?'host':'friend',loser=winner==='host'?'friend':'host';
  assert.equal((await req(winner,'redeem',{token:contested.body.token},otherId)).status,200);
  assert.equal((await req(loser,'redeem',{token:contested.body.token},otherId)).status,404);
  assert.deepEqual(store.read(worldId),primary);
  // The earlier raw-token revoke API remains supported for old clients.
  const legacy=await req('stranger','invite',{expectedRevision:2,expiresInSeconds:60},otherId);
  assert.equal(legacy.status,201);
  assert.equal((await req('stranger','revoke-invite',{expectedRevision:3,token:legacy.body.token},otherId)).status,200);
  assert.equal((await req(loser,'redeem',{token:legacy.body.token},otherId)).status,404);
 }finally{await vite.close();}
});
