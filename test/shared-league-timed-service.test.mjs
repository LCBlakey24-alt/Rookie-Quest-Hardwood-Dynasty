import assert from 'node:assert/strict';
import {test} from 'node:test';
import {dueSharedLeagueJobs,createSharedLeagueDeadlinePoller} from '../server/sharedLeagueDeadlinePoller.mjs';
import {privateLeaguePoolOptions,privateLeagueLogin,createVerifiedSessionTimeoutPool,createPrivateLeagueRequestGuard,createPrivateLeagueService,verifyPrivateLeagueRole} from '../server/sharedLeaguePrivateService.mjs';
const a='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',b='bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',c='cccccccc-cccc-4ccc-8ccc-cccccccccccc';
const ref='abcdefghijklmnopqrst';
const db={host:'db.'+ref+'.supabase.co',database:'postgres',user:'hardwood_private_login',password:'synthetic-only',ca:'-----BEGIN CERTIFICATE-----\nsynthetic-only\n-----END CERTIFICATE-----'};
const auth={projectRef:ref,projectUrl:'https://'+ref+'.supabase.co',publishableKey:'sb_publishable_synthetic_test_key_123456789',allowedAccountIds:[a],
 fetchImpl:async()=>new Response(JSON.stringify({id:a,is_anonymous:false,email_confirmed_at:'2026-12-01T00:00:00Z',created_at:'2026-12-01T00:00:00Z',aud:'authenticated',user_metadata:{},app_metadata:{}}),{status:200,headers:{'Content-Type':'application/json'}})};
const job=(id,day=12)=>({id,revision:'5',deadline_at:'10000',day:day===null?null:String(day)});
test('metadata-only due query bounds cursor and handles invalid per-world day',async()=>{
 let query;let released=false;
 const pool={async connect(){return {async query(sql,args){query={sql,args};return {rows:[job(a),job(b,null)]}},release(){released=true}}}};
 const rows=await dueSharedLeagueJobs(pool,{now:10000,limit:2,after:{worldId:c,deadlineAt:9000}});
 assert.ok(released);assert.deepEqual(query.args,[10000,9000,c,2]);assert.match(query.sql,/CASE WHEN jsonb_typeof/);assert.match(query.sql,/ORDER BY deadline_at,id LIMIT \$4/);
 assert.deepEqual(rows,[{worldId:a,deadlineAt:10000,revision:5,day:12,valid:true},{worldId:b,deadlineAt:10000,revision:5,day:undefined,valid:false}]);
 await assert.rejects(dueSharedLeagueJobs(pool,{now:10000,limit:33}),/Invalid/);
});
test('failure isolation, rotation, retry cooldown and bounded query backoff',async()=>{
 let now=10000,queryFail=false;const seen=[],metrics=[];
 const pool={async connect(){if(queryFail)throw Error('secret-query-error');return {async query(sql,args){
   if(sql.startsWith('WITH candidates')){const all=[job(a),job(b,null),job(c)];const after=args[2];seen.push(after);return {rows:all.filter(j=>!after||j.id>after).slice(0,args[3])};}
   if(sql.includes('FOR UPDATE')){if(args[0]===a)throw Error('secret-world-error');return {rows:[]};}
   return {rows:[],rowCount:0};
 },release(){}};}};
 const poller=createSharedLeagueDeadlinePoller({pool,advanceExpired(){throw Error('No world loaded');},now:()=>now,batchSize:2,intervalMs:1000,maxBackoffMs:4000,onMetrics:r=>metrics.push(r)});
 assert.equal(poller.status.running,false);
 const first=await poller.pollOnce();assert.equal(first.failed,2);assert.equal(first.scanned,2);
 const second=await poller.pollOnce();assert.equal(second.stale,1);assert.equal(second.failed,0);assert.equal(seen.at(-1),b);
 const third=await poller.pollOnce();assert.equal(third.deferred,2);
 now+=3000;await poller.pollOnce();assert.equal((await poller.pollOnce()).failed,2);
 assert.ok(!JSON.stringify(metrics).includes('secret'));
 queryFail=true;assert.equal((await poller.pollOnce()).queryFailed,true);assert.equal(poller.status.backoffMs,2000);
 await poller.pollOnce();assert.equal(poller.status.backoffMs,4000);await poller.pollOnce();assert.equal(poller.status.backoffMs,4000);
 queryFail=false;await poller.pollOnce();assert.equal(poller.status.backoffMs,1000);
 poller.start();poller.start();assert.equal(poller.status.running,true);await poller.stop();assert.equal(poller.status.running,false);
});
test('one local poll in flight; competing tick cannot overlap',async()=>{
 let release;const gate=new Promise(resolve=>{release=resolve});
 const pool={async connect(){return {async query(){await gate;return {rows:[]}},release(){}}}};
 const poller=createSharedLeagueDeadlinePoller({pool,advanceExpired(){},now:()=>10000});
 const first=poller.pollOnce();assert.equal((await poller.pollOnce()).busy,true);release();assert.equal((await first).scanned,0);
});
test('project-specific DB TLS, least privilege and bounded driver configuration',()=>{
 const opts=privateLeaguePoolOptions(db,ref);
 assert.equal(opts.ssl.rejectUnauthorized,true);assert.equal(opts.max,6);assert.ok(opts.connectionTimeoutMillis&&opts.statement_timeout&&opts.query_timeout>opts.statement_timeout&&opts.lock_timeout<opts.statement_timeout);
 for(const bad of [{host:'db.other.supabase.co'},{user:'postgres'},{user:'hardwood_shared_server'},{password:''},{ca:''},{database:'wrong'}])assert.throws(()=>privateLeaguePoolOptions({...db,...bad},ref),/Reviewed/);
});
test('bounded trusted-peer/global/concurrency limit and backwards clock cannot reset quota',()=>{
 let now=60000;const guard=createPrivateLeagueRequestGuard({now:()=>now,peerLimit:2,globalLimit:3,maxPeers:2,maxInFlight:1});
 assert.equal(guard.enter('').status,403);
 const one=guard.enter('trusted-a');assert.equal(one.status,200);assert.equal(guard.enter('trusted-b').status,503);one.release();one.release();
 guard.enter('trusted-a').release();assert.equal(guard.enter('trusted-a').status,429);
 guard.enter('trusted-b').release();assert.equal(guard.enter('trusted-c').status,429);
 now=0;assert.equal(guard.enter('trusted-b').status,429);
 now=120000;assert.equal(guard.enter('trusted-c').status,200);
});
test('opt-in service denies unsecured/untrusted/rate-limited peers and never starts timer implicitly',async()=>{
 let created=0,ended=0,queries=0;
 class FakePool{constructor(opts){created++;assert.equal(opts.ssl.rejectUnauthorized,true)}on(){}async connect(){return {async query(sql,args){if(sql.includes('FROM pg_roles'))return {rows:[{login:db.user,rolsuper:false,rolbypassrls:false,rolcreaterole:false,rolcreatedb:false,rolreplication:false,server_member:true,provisioner_member:false,world_insert:false,world_delete:false,world_select:true,identity_update:false,ledger_mutation:false}]};queries++;assert.match(sql,/WHERE m\.account_id=\$1/);assert.deepEqual(args,[a,null]);return {rows:[]}},release(){}}}async end(){ended++}}
 const off=createPrivateLeagueService({Pool:FakePool});assert.equal(created,0);assert.equal((await off.handle(new Request('https://beta.invalid/private/worlds'))).status,404);assert.equal(await off.startScheduler(),false);
 const service=createPrivateLeagueService({enabled:true,basePath:'/private',serviceOrigin:'https://beta.invalid',Pool:FakePool,database:db,auth,applyCommand(){},projectWorld(){},advanceExpired(){},rateLimits:{peerLimit:1}});
 const request=()=>new Request('https://beta.invalid/private/worlds',{headers:{Authorization:'Bearer synthetic'}});
 assert.equal((await service.handle(request())).status,403);assert.equal((await service.handle(new Request('http://beta.invalid/private/worlds'),{trustedPeerKey:'peer'})).status,404);assert.equal((await service.handle(new Request('https://different.invalid/private/worlds'),{trustedPeerKey:'peer'})).status,404);assert.equal(queries,0);
 const first=await service.handle(request(),{trustedPeerKey:'peer'});assert.equal(first.status,200);assert.deepEqual(await first.json(),{campaigns:[],nextCursor:null});
 const next=await service.handle(request(),{trustedPeerKey:'peer'});assert.equal(next.status,429);assert.ok(next.headers.get('Retry-After'));assert.equal(queries,1);
 await service.stop();assert.equal(created,1);assert.equal(ended,1);assert.equal((await service.handle(request(),{trustedPeerKey:'peer'})).status,503);assert.equal(await service.startScheduler(),false);
});

test('wrong actual login, missing membership and excessive role privileges fail closed',async()=>{
 const row={login:db.user,rolsuper:false,rolbypassrls:false,rolcreaterole:false,rolcreatedb:false,rolreplication:false,server_member:true,provisioner_member:false,world_insert:false,world_delete:false,world_select:true,identity_update:false,ledger_mutation:false};
 for(const change of [{login:'other'},{server_member:false},{provisioner_member:true},{rolsuper:true},{rolbypassrls:true},{rolcreaterole:true},{rolcreatedb:true},{rolreplication:true},{world_insert:true},{world_delete:true},{world_select:false},{identity_update:true},{ledger_mutation:true}]){
  let released=false;const pool={async connect(){return {async query(){return {rows:[{...row,...change}]}},release(){released=true}}}};
  await assert.rejects(verifyPrivateLeagueRole(pool,db.user),/restricted/);assert.equal(released,true);
 }
 const missing={async connect(){return {async query(){return {rows:[]}},release(){}}}};
 await assert.rejects(verifyPrivateLeagueRole(missing,db.user),/restricted/);
});
test('enabled service requires explicit exact canonical HTTPS origin before creating pool',()=>{
 let created=0;class Pool{constructor(){created++}}
 for(const serviceOrigin of [undefined,'http://beta.invalid','https://beta.invalid/','https://beta.invalid/path','https://user@beta.invalid','https://beta.invalid?x=1','https://beta.invalid#x'])
  assert.throws(()=>createPrivateLeagueService({enabled:true,basePath:'/private',serviceOrigin,Pool,database:db,auth,applyCommand(){},projectWorld(){},advanceExpired(){}}),/canonical HTTPS/);
 assert.equal(created,0);
});

test('explicit official session pooler on 5432 binds username to the configured project; rejects transaction mode and wrong project/role',()=>{
 const session={...db,transport:'session-pooler',host:'aws-0-synthetic-region.pooler.supabase.com',port:5432,user:db.user+'.'+ref};
 const opts=privateLeaguePoolOptions(session,ref);assert.equal(opts.host,session.host);assert.equal(opts.port,5432);assert.equal(opts.user,session.user);assert.equal(opts.ssl.rejectUnauthorized,true);assert.equal(opts.statement_timeout,undefined);assert.equal(opts.query_timeout,20000);
 assert.equal(privateLeagueLogin(session,ref),db.user);
 for(const change of [{port:6543},{port:undefined},{host:'evil.invalid'},{host:'aws-0-synthetic-region.pooler.supabase.com.evil.invalid'},{user:db.user},{user:db.user+'.differentprojectxxxx'},{user:'postgres.'+ref},{user:'hardwood_shared_server.'+ref},{transport:'transaction-pooler'},{transport:'direct'}])
  assert.throws(()=>privateLeaguePoolOptions({...session,...change},ref));
});
test('session pooler composite transport username still verifies the actual base database role',async()=>{
 const session={...db,transport:'session-pooler',host:'aws-0-synthetic-region.pooler.supabase.com',port:5432,user:db.user+'.'+ref};
 let loginChecked=false;
 class Pool{constructor(opts){assert.equal(opts.user,session.user)}on(){}async connect(){return {async query(sql){if(sql.includes('current_setting'))return {rows:[{statement:'15s',lock:'2500ms',idle:'1min'}]};if(sql.includes('FROM pg_roles')){loginChecked=true;return {rows:[{login:db.user,rolsuper:false,rolbypassrls:false,rolcreaterole:false,rolcreatedb:false,rolreplication:false,server_member:true,provisioner_member:false,world_insert:false,world_delete:false,world_select:true,identity_update:false,ledger_mutation:false}]}}return {rows:[]}},release(){}}}async end(){}}
 const service=createPrivateLeagueService({enabled:true,basePath:'/private',serviceOrigin:'https://beta.invalid',Pool,database:session,auth,applyCommand(){},projectWorld(){},advanceExpired(){}});
 const r=await service.handle(new Request('https://beta.invalid/private/worlds',{headers:{Authorization:'Bearer synthetic'}}),{trustedPeerKey:'peer'});
 assert.equal(r.status,200);assert.ok(loginChecked);await service.stop();
});

test('session-mode lease sets and verifies all server timeouts, refuses mismatched settings',async()=>{
 let released=false,queries=[];
 const pool={async connect(){return {async query(sql){queries.push(sql);return sql.includes('current_setting')?{rows:[{statement:'15s',lock:'2.5s',idle:'1min'}]}:{rows:[]}},release(){released=true}}}};
 const c=await createVerifiedSessionTimeoutPool(pool).connect();assert.match(queries[0],/set_config/);assert.match(queries[1],/current_setting/);c.release();assert.equal(released,true);
 let rejected=false;const bad={async connect(){return {async query(sql){return sql.includes('current_setting')?{rows:[{statement:'0',lock:'2500ms',idle:'1min'}]}:{rows:[]}},release(e){rejected=!!e}}}};
 await assert.rejects(createVerifiedSessionTimeoutPool(bad).connect(),/timeout verification failed/);assert.equal(rejected,true);
});
