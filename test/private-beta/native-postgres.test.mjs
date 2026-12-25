/** Private QA only. Requires an EMPTY disposable local PostgreSQL database;
 * no production URL, service key, real user or public listener is accepted. */
import assert from 'node:assert/strict';
import {test} from 'node:test';
import {createServer} from 'node:http';
import {randomBytes,randomUUID} from 'node:crypto';
import {mkdtempSync,readFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {isAbsolute,join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {build} from 'vite';
import {createSharedLeaguePostgresStore} from '../../server/sharedLeaguePostgresStore.mjs';
import {createSharedLeagueRequestAdapter,createSupabaseIdentityVerifier} from '../../server/sharedLeagueRequestAdapter.mjs';

const enabled=process.env.HC_NATIVE_PRIVATE_QA==='1';
const host=randomUUID(),friend=randomUUID(),outsider=randomUUID(),world=randomUUID();
const plan={pace:'Slow',offensiveFocus:'Inside',defensiveStyle:'Zone',reboundingFocus:'Crash Boards',usageFocus:'Bigs'};
const otherPlan={pace:'Fast',offensiveFocus:'Three-Point Heavy',defensiveStyle:'Press',reboundingFocus:'Get Back',usageFocus:'Guards'};
const sqlFile=name=>readFileSync(new URL('../../db/hardwood/'+name,import.meta.url),'utf8');

test('compiled shared league through HTTP and native PostgreSQL: atomic day, privacy, rollback and reconnect', {skip:!enabled,timeout:180000},async()=>{
 const entry=process.env.HC_NATIVE_PG_MODULE;
 assert.ok(entry&&isAbsolute(entry),'Set HC_NATIVE_PG_MODULE to a pinned local node-postgres ESM entry');
 const {default:pg}=await import(pathToFileURL(entry).href);
 const db={host:'127.0.0.1',port:5432,database:'hardwood_disposable_ci',user:'postgres',password:'hardwood-ci-test-only',ssl:false,connectionTimeoutMillis:5000};
 const root=new pg.Pool({...db,max:2});
 const tmp=mkdtempSync(join(tmpdir(),'hardwood-native-private-'));
 let pool,server,failNext=false;
 const closeServer=async()=>{
  if(server){const s=server;server=undefined;await new Promise((ok,fail)=>{s.close(e=>e?fail(e):ok());s.closeAllConnections();});}
 };
 try{
  // Refuse any existing application/auth schema: never overwrite an existing DB.
  const check=await root.query("SELECT current_database() AS db,to_regnamespace('hardwood_private') AS private_schema,to_regnamespace('auth') AS auth_schema");
  assert.deepEqual(check.rows[0],{db:'hardwood_disposable_ci',private_schema:null,auth_schema:null});
  await root.query(`CREATE ROLE anon; CREATE ROLE authenticated; CREATE SCHEMA auth;
   CREATE TABLE auth.users(id uuid PRIMARY KEY);
   CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$SELECT NULLIF(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
   CREATE FUNCTION auth.jwt() RETURNS jsonb LANGUAGE sql STABLE AS $$SELECT COALESCE(NULLIF(current_setting('request.jwt.claims',true),'')::jsonb,'{}'::jsonb)$$;`);
  await root.query('INSERT INTO auth.users(id) VALUES($1),($2),($3)',[host,friend,outsider]);
  await root.query(sqlFile('account-foundation.sql'));
  await root.query(sqlFile('shared-league-server-role.sql'));
  await root.query("CREATE ROLE hardwood_ci_client LOGIN PASSWORD 'hardwood-ci-role-test-only' NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS");
  await root.query('GRANT hardwood_shared_server TO hardwood_ci_client');
  // Build the real fixture engine, without Vite dev loader or public assets.
  await build({configFile:false,publicDir:false,logLevel:'warn',build:{ssr:'src/game/sharedLeagueWorld.ts',outDir:tmp,emptyOutDir:true}});
  const {newSharedWorld,applySharedWorldCommand,projectSharedWorld}=await import(pathToFileURL(join(tmp,'sharedLeagueWorld.js')).href);
  const state=newSharedWorld(world,host,[],31,'balanced-v1',['BSBL','NABL']);
  // Use a dedicated checked-out client for the atomic operator seed.
  const seed=await root.connect();
  try{
   await seed.query('BEGIN');
   await seed.query('INSERT INTO hardwood_private.worlds(id,host_id,revision,engine_version,difficulty,phase,snapshot) VALUES($1,$2,0,$3,$4,$5,$6::jsonb)',[world,host,String(state.opening.engineVersion),state.difficulty,state.phase,JSON.stringify(state)]);
   await seed.query('INSERT INTO hardwood_private.memberships(world_id,account_id) VALUES($1,$2)',[world,host]);
   await seed.query('COMMIT');
  }catch(e){await seed.query('ROLLBACK');throw e;}finally{seed.release();}
  for(const role of ['anon','authenticated']){
   const c=await root.connect();
   try{
    await c.query('SET ROLE '+role);
    await assert.rejects(c.query('SELECT snapshot FROM hardwood_private.worlds'),/permission denied/);
    await assert.rejects(c.query('UPDATE hardwood_private.worlds SET revision=88'),/permission denied/);
   }finally{await c.query('RESET ROLE');c.release();}
  }
  pool=new pg.Pool({...db,user:'hardwood_ci_client',password:'hardwood-ci-role-test-only',max:5});
  const restricted=await pool.connect();
  try{
   await assert.rejects(restricted.query('DELETE FROM hardwood_private.worlds'),/permission denied/);
   await assert.rejects(restricted.query("UPDATE hardwood_private.action_receipts SET signature='forged'"),/permission denied/);
   await assert.rejects(restricted.query("UPDATE hardwood_private.fixture_settlements SET result='{}'::jsonb"),/permission denied/);
  }finally{restricted.release();}
  const tokens=new Map([host,friend,outsider].map(id=>[id,randomBytes(32).toString('base64url')]));
  // The identity verifier is real; the Auth endpoint is a synthetic replacement.
  // Never use this stub with real accounts or expose it off loopback.
  const verifyIdentity=createSupabaseIdentityVerifier({auth:{async getUser(token){
   const id=[...tokens].find(([,t])=>t===token)?.[0];
   return id?{data:{user:{id,is_anonymous:false,email_confirmed_at:'2026-12-25T00:00:00Z'}}}:{data:null,error:new Error('Invalid test token')};
  }}});
  const start=async()=>{
   const store=createSharedLeaguePostgresStore({async connect(){
    const c=await pool.connect();
    return {async query(sql,params){
     if(failNext&&sql.startsWith('UPDATE hardwood_private.worlds')){failNext=false;throw new Error('Injected final persisted snapshot failure');}
     return c.query(sql,params);
    },release(e){c.release(e);}};
   }});
   const handler=createSharedLeagueRequestAdapter({verifyIdentity,store,applyCommand:applySharedWorldCommand,projectWorld:projectSharedWorld});
   server=createServer(async(req,res)=>{
    if(req.headers.origin||req.headers.host!=='127.0.0.1:'+server.address().port){res.writeHead(403);res.end();return;}
    try{
     const request=new Request('http://127.0.0.1:'+server.address().port+req.url,{method:req.method,headers:req.headers,...(req.method==='GET'||req.method==='HEAD'?{}:{body:req,duplex:'half'})});
     const reply=await handler(request);
     res.writeHead(reply.status,Object.fromEntries(reply.headers));res.end(await reply.text());
    }catch{res.writeHead(503,{'content-type':'application/json'});res.end('{"error":"QA transport unavailable"}');}
   });
   await new Promise((ok,fail)=>{server.once('error',fail);server.listen(0,'127.0.0.1',ok);});
  };
  await start();
  const request=async(id,op='',body)=>{const base='http://127.0.0.1:'+server.address().port+'/worlds/'+world;
   const reply=await fetch(base+(op?'/'+op:''),{method:body===undefined?'GET':'POST',headers:{Authorization:'Bearer '+(tokens.get(id)??'unknown'),...(body===undefined?{}:{'Content-Type':'application/json'})},...(body===undefined?{}:{body:JSON.stringify(body)})});
   return {status:reply.status,body:await reply.json()};};
  const act=(id,actionId,expectedRevision,command)=>request(id,'action',{actionId,expectedRevision,command});
  const view=async id=>{const r=await request(id);assert.equal(r.status,200,JSON.stringify(r.body));return r.body;};
  const success=async p=>{const r=await p;assert.equal(r.status,200,JSON.stringify(r.body).slice(0,500));return r.body;};
  assert.equal((await request('unknown')).status,401);
  assert.equal((await request(outsider)).status,404);
  const invite=await request(host,'invite',{expectedRevision:0,expiresInSeconds:300});assert.equal(invite.status,201);
  const joined=await success(request(friend,'redeem',{token:invite.body.token}));
  const british=joined.clubs.find(c=>c.league==='BSBL'),american=joined.clubs.find(c=>c.league==='NABL');
  // Real separate native connections race for one team: only one commit succeeds.
  const results=await Promise.all([act(host,'claim-a',2,{kind:'claim',clubId:british.id}),act(friend,'claim-b',2,{kind:'claim',clubId:british.id})]);
  assert.deepEqual(results.map(r=>r.status).sort(),[200,409]);
  const loser=results[0].status===409?host:friend;
  assert.equal((await act(loser,'claimed-retry',3,{kind:'claim',clubId:british.id})).status,409);
  await success(act(loser,'other-club',3,{kind:'claim',clubId:american.id}));
  await success(act(host,'ready-a',4,{kind:'ready',ready:true}));
  await success(act(friend,'ready-b',5,{kind:'ready',ready:true}));
  await success(act(host,'start',6,{kind:'start'}));
  await success(act(host,'plan-a',7,{kind:'tactics',tactics:plan}));
  await success(act(friend,'plan-b',8,{kind:'tactics',tactics:otherPlan}));
  assert.deepEqual((await view(host)).own.tactics,plan);
  assert.deepEqual((await view(friend)).own.tactics,otherPlan);
  assert.ok(!JSON.stringify(await view(friend)).includes('Crash Boards'));
  const day=(await view(host)).calendar.day;
  await success(act(host,'day-a',9,{kind:'day-ready',day,ready:true}));
  assert.equal((await view(friend)).calendar.day,day);
  assert.equal((await view(host)).results.length,0);
  const counts=async()=> (await root.query('SELECT revision,(SELECT count(*) FROM hardwood_private.fixture_settlements) AS fixtures,(SELECT count(*) FROM hardwood_private.action_receipts) AS receipts FROM hardwood_private.worlds WHERE id=$1',[world])).rows[0];
  const before=await counts();failNext=true;
  assert.equal((await act(friend,'day-b',10,{kind:'day-ready',day,ready:true})).status,503);
  assert.deepEqual(await counts(),before);
  const startedAt=performance.now();
  const simultaneous=await Promise.all([act(friend,'day-b',10,{kind:'day-ready',day,ready:true}),act(friend,'day-b',10,{kind:'day-ready',day,ready:true})]);
  assert.ok(simultaneous.every(r=>r.status===200),JSON.stringify(simultaneous.map(r=>r.status)));
  assert.equal(simultaneous.filter(r=>r.body.duplicate).length,1);
  const elapsed=Math.round(performance.now()-startedAt);
  const after=await counts();
  assert.equal(Number(after.revision),11);assert.ok(Number(after.fixtures)>0);assert.equal(Number(after.receipts),Number(before.receipts)+1);
  const final=await view(host);
  assert.equal(final.calendar.day,day+1);assert.deepEqual(final.results,(await view(friend)).results);
  // A manager across the Atlantic sees the British result, not the British manager's private plan.
  assert.ok(final.results.some(r=>r.league==='BSBL'));
  const international=await view(loser);
  assert.equal(international.own.clubId,american.id);assert.deepEqual(international.results,final.results);
  assert.equal(final.managers.filter(m=>m.matchReady).length,0);
  assert.equal((await request(outsider)).status,404);
  await closeServer();await pool.end();
  pool=new pg.Pool({...db,user:'hardwood_ci_client',password:'hardwood-ci-role-test-only',max:5});
  await start();
  assert.deepEqual((await view(host)).results,final.results);
  assert.deepEqual((await view(friend)).results,final.results);
  assert.equal((await success(act(friend,'day-b',10,{kind:'day-ready',day,ready:true}))).duplicate,true);
  assert.deepEqual(await counts(),after);
  console.log('Native PostgreSQL loopback:',{day,settled:Number(after.fixtures),revision:Number(after.revision),concurrentRequestMs:elapsed});
 }finally{await closeServer();await pool?.end();await root.end();rmSync(tmp,{recursive:true,force:true});}
});
