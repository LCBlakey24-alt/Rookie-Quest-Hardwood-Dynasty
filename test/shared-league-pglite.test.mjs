/** Opt-in disposable PostgreSQL WASM SQL/role verification. No installed project dependency.
 * Set HC_TEST_PGLITE_MODULE to an absolute path to @electric-sql/pglite's ESM entry point. */
import assert from 'node:assert/strict';
import {test} from 'node:test';
import {readFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import {isAbsolute} from 'node:path';
import {createServer as createViteServer} from 'vite';
import {createSharedLeaguePostgresStore} from '../server/sharedLeaguePostgresStore.mjs';
import {createSharedLeagueRequestAdapter} from '../server/sharedLeagueRequestAdapter.mjs';
const entry=process.env.HC_TEST_PGLITE_MODULE;
const host='00000000-0000-4000-8000-000000000021',friend='00000000-0000-4000-8000-000000000022',world='00000000-0000-4000-8000-000000000023';

test('optional PGlite executes actual private schema/roles, adapter SQL, rollback and retry', {skip:!entry,timeout:180000},async()=>{
 assert.ok(isAbsolute(entry),'use an absolute trusted test module path');
 const {PGlite}=await import(pathToFileURL(entry).href);
 const db=await PGlite.create();
 const vite=await createViteServer({configFile:false,appType:'custom',optimizeDeps:{noDiscovery:true,include:[]},server:{middlewareMode:true,watch:null,ws:false}});
 try{
  // Local auth schema stubs only; Supabase Auth itself is not being emulated/tested.
  await db.exec(`create role anon; create role authenticated; create schema auth;
   create table auth.users(id uuid primary key);
   create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
   create function auth.jwt() returns jsonb language sql stable as $$select coalesce(nullif(current_setting('request.jwt.claims',true),'')::jsonb,'{}'::jsonb)$$;`);
  await db.query('INSERT INTO auth.users(id) VALUES($1),($2)',[host,friend]);
  await db.exec(readFileSync(new URL('../db/hardwood/account-foundation.sql',import.meta.url),'utf8'));
  await db.exec(readFileSync(new URL('../db/hardwood/shared-league-server-role.sql',import.meta.url),'utf8'));
  const {newSharedWorld,applySharedWorldCommand,projectSharedWorld}=await vite.ssrLoadModule('/src/game/sharedLeagueWorld.ts');
  const state=newSharedWorld(world,host,[],31,'balanced-v1',['BSBL']);
  await db.query('INSERT INTO hardwood_private.worlds(id,host_id,revision,engine_version,difficulty,phase,snapshot) VALUES($1,$2,0,$3,$4,$5,$6::jsonb)',[world,host,String(state.opening.engineVersion),state.difficulty,state.phase,JSON.stringify(state)]);
  await db.query('INSERT INTO hardwood_private.memberships(world_id,account_id) VALUES($1,$2)',[world,host]);
  for(const role of ['anon','authenticated']){
   await db.exec(`SET ROLE ${role}`);
   await assert.rejects(db.query('SELECT snapshot FROM hardwood_private.worlds'),/permission denied/);
   await assert.rejects(db.query('UPDATE hardwood_private.worlds SET revision=88'),/permission denied/);
   await db.exec('RESET ROLE');
  }
  await db.exec('SET ROLE hardwood_shared_server');
  await assert.rejects(db.query('DELETE FROM hardwood_private.worlds'),/permission denied/);
  await assert.rejects(db.query('UPDATE hardwood_private.action_receipts SET signature=\'forged\''),/permission denied/);
  await assert.rejects(db.query('UPDATE hardwood_private.fixture_settlements SET result=\'{}\'::jsonb'),/permission denied/);
  let failure=false,waiting=Promise.resolve();
  const pool={async connect(){
   const predecessor=waiting;let unlock;waiting=new Promise(ok=>{unlock=ok;});await predecessor;
   return {async query(sql,params){
    if(failure&&sql.startsWith('UPDATE hardwood_private.worlds')){failure=false;throw new Error('injected final world update failure');}
    const result=await db.query(sql,params);return {rows:result.rows,rowCount:result.affectedRows??result.rows.length};
   },release(){unlock();}};
  }};
  const deps={verifyIdentity:async t=>({accountId:t==='h'?host:friend}),store:createSharedLeaguePostgresStore(pool),applyCommand:applySharedWorldCommand,projectWorld:projectSharedWorld,now:()=>100000};
  let handler=createSharedLeagueRequestAdapter(deps);
  const req=async(t,op='',body)=>{const r=await handler(new Request('https://test.invalid/worlds/'+world+(op?'/'+op:''),{method:op?'POST':'GET',headers:{Authorization:'Bearer '+t,...(op?{'Content-Type':'application/json'}:{})},...(op?{body:JSON.stringify(body)}:{})}));return {status:r.status,body:await r.json()};};
  const action=(t,actionId,expectedRevision,command)=>req(t,'action',{actionId,expectedRevision,command});
  const invite=await req('h','invite',{expectedRevision:0,expiresInSeconds:60});assert.equal(invite.status,201,JSON.stringify(invite.body));
  const revoke=await req('h','invite',{expectedRevision:1,expiresInSeconds:60});assert.equal(revoke.status,201);
  assert.equal((await req('h','revoke-invite',{expectedRevision:2,token:revoke.body.token})).status,200);
  assert.equal((await req('f','redeem',{token:invite.body.token})).status,200);
  const clubs=(await req('h')).body.clubs;
  for(const [i,[t,command]] of [['h',{kind:'claim',clubId:clubs[0].id}],['f',{kind:'claim',clubId:clubs[1].id}],['h',{kind:'ready',ready:true}],['f',{kind:'ready',ready:true}],['h',{kind:'start'}]].entries())assert.equal((await action(t,'start-'+i,4+i,command)).status,200);
  const day=(await req('h')).body.calendar.day;
  assert.equal((await action('h','day',9,{kind:'day-ready',day,ready:true})).status,200);
  const counts=async()=> (await db.query('SELECT revision,(SELECT count(*) FROM hardwood_private.fixture_settlements) AS fixtures,(SELECT count(*) FROM hardwood_private.action_receipts) AS receipts FROM hardwood_private.worlds WHERE id=$1',[world])).rows[0];
  const before=await counts();failure=true;
  assert.equal((await action('f','day',10,{kind:'day-ready',day,ready:true})).status,503);
  assert.deepEqual(await counts(),before);
  const ok=await action('f','day',10,{kind:'day-ready',day,ready:true});assert.equal(ok.status,200,JSON.stringify(ok.body));
  const after=await counts();assert.equal(Number(after.revision),11);assert.ok(Number(after.fixtures)>1);assert.equal(Number(after.receipts),Number(before.receipts)+1);
  handler=createSharedLeagueRequestAdapter({...deps,store:createSharedLeaguePostgresStore(pool)});
  assert.deepEqual((await req('h')).body.results,(await req('f')).body.results);
  assert.equal((await action('f','day',10,{kind:'day-ready',day,ready:true})).body.duplicate,true);assert.deepEqual(await counts(),after);
  // A server role may not delete redeemed invites (RLS filters them out).
  assert.equal((await db.query('DELETE FROM hardwood_private.invites')).affectedRows,0);
  assert.equal((await db.query('SELECT token_hash FROM hardwood_private.invites')).rows.length,1);
  console.log('PGlite SQL verification:',after);
 }finally{await vite.close();await db.close();}
});
