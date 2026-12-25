/** Opt-in, native disposable PostgreSQL + actual SDK with synthetic Auth network.
 * No live endpoint, credentials, production project or real account is used. */
import assert from 'node:assert/strict';
import {test} from 'node:test';
import {randomUUID} from 'node:crypto';
import {mkdtempSync,readFileSync,rmSync} from 'node:fs';
import {join,isAbsolute} from 'node:path';
import {tmpdir} from 'node:os';
import {pathToFileURL} from 'node:url';
import {build} from 'vite';
import {createPrivateSharedLeagueRuntime} from '../../server/sharedLeagueBetaRuntime.mjs';
import {createPrivateLeagueProvisioner} from '../../server/sharedLeagueProvisioner.mjs';
const sql=name=>readFileSync(new URL('../../db/hardwood/'+name,import.meta.url),'utf8');
const host=randomUUID(),friend=randomUUID(),outsider=randomUUID(),worldId=randomUUID(),secondId=randomUUID();
const enabled=process.env.HC_PRIVATE_RUNTIME_QA==='1';
const ref='abcdefghijklmnopqrst';
const auth={projectRef:ref,projectUrl:'https://'+ref+'.supabase.co',publishableKey:'sb_publishable_synthetic_test_key_123456789',allowedAccountIds:[host,friend],
  fetchImpl:async(input,init)=>{
    assert.equal(new URL(typeof input==='string'?input:input.url).pathname,'/auth/v1/user');
    const token=new Headers(init.headers).get('authorization');
    const id={'Bearer host-auth':host,'Bearer friend-auth':friend,'Bearer outsider-auth':outsider}[token];
    return id?new Response(JSON.stringify({id,is_anonymous:false,email_confirmed_at:'2026-12-01T00:00:00Z',aud:'authenticated',app_metadata:{},user_metadata:{},created_at:'2026-12-01T00:00:00Z'}),{status:200,headers:{'Content-Type':'application/json'}}):new Response(JSON.stringify({message:'Invalid test token'}),{status:401,headers:{'Content-Type':'application/json'}});
  }};
test('private beta runtime and operator role on isolated native PostgreSQL', {skip:!enabled,timeout:180000},async()=>{
  const module=process.env.HC_NATIVE_PG_MODULE;
  assert.ok(module&&isAbsolute(module));
  const {default:pg}=await import(pathToFileURL(module).href);
  // Fixed disposable service configuration, never accepts a production DB URL.
  const cfg={host:'127.0.0.1',port:5432,database:'hardwood_runtime_disposable_ci',user:'postgres',password:'hardwood-runtime-ci-test-only',ssl:false,connectionTimeoutMillis:5000};
  const admin=new pg.Pool({...cfg,max:2});
  const temp=mkdtempSync(join(tmpdir(),'hardwood-private-runtime-'));
  let runtimePool,provisionPool;
  try{
    const check=await admin.query("SELECT current_database() AS db,to_regnamespace('hardwood_private') AS private_schema,to_regnamespace('auth') AS auth_schema");
    assert.deepEqual(check.rows[0],{db:cfg.database,private_schema:null,auth_schema:null});
    await admin.query(`CREATE ROLE anon; CREATE ROLE authenticated; CREATE SCHEMA auth;
      CREATE TABLE auth.users(id uuid PRIMARY KEY);
      CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$SELECT NULLIF(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
      CREATE FUNCTION auth.jwt() RETURNS jsonb LANGUAGE sql STABLE AS $$SELECT COALESCE(NULLIF(current_setting('request.jwt.claims',true),'')::jsonb,'{}'::jsonb)$$;`);
    await admin.query('INSERT INTO auth.users(id) VALUES($1),($2),($3)',[host,friend,outsider]);
    await admin.query(sql('account-foundation.sql'));await admin.query(sql('shared-league-server-role.sql'));await admin.query(sql('shared-league-provisioner-role.sql'));
    await admin.query("CREATE ROLE hardwood_ci_runtime LOGIN PASSWORD 'runtime-test-only' NOSUPERUSER NOBYPASSRLS; GRANT hardwood_shared_server TO hardwood_ci_runtime;");
    await admin.query("CREATE ROLE hardwood_ci_provision LOGIN PASSWORD 'provision-test-only' NOSUPERUSER NOBYPASSRLS; GRANT hardwood_shared_provisioner TO hardwood_ci_provision;");
    runtimePool=new pg.Pool({...cfg,user:'hardwood_ci_runtime',password:'runtime-test-only',max:4});
    provisionPool=new pg.Pool({...cfg,user:'hardwood_ci_provision',password:'provision-test-only',max:2});
    await assert.rejects(provisionPool.query('SELECT snapshot FROM hardwood_private.worlds'),/permission denied/);
    await assert.rejects(provisionPool.query('DELETE FROM hardwood_private.worlds'),/permission denied/);
    await assert.rejects(runtimePool.query('INSERT INTO hardwood_private.worlds(id) VALUES($1)',[worldId]),/permission denied/);
    await build({configFile:false,publicDir:false,logLevel:'warn',build:{ssr:'src/game/sharedLeagueWorld.ts',outDir:temp,emptyOutDir:true}});
    const {newSharedWorld,applySharedWorldCommand,projectSharedWorld,advanceExpiredSharedWorld}=await import(pathToFileURL(join(temp,'sharedLeagueWorld.js')).href);
    const provision=createPrivateLeagueProvisioner({enabled:true,pool:provisionPool,newSharedWorld,allowedAccountIds:[host,friend]});
    // The actual role can create only a revision-zero host membership; it cannot
    // modify a world, read tactics, or insert a non-host membership.
    await provision({worldId,hostId:host,seed:31,leagues:['BSBL','NABL']});
    await assert.rejects(provisionPool.query('INSERT INTO hardwood_private.memberships(world_id,account_id) VALUES($1,$2)',[worldId,friend]),/row-level security/);
    await assert.rejects(provisionPool.query('UPDATE hardwood_private.worlds SET revision=2 WHERE id=$1',[worldId]),/permission denied/);
    await assert.rejects(provision({worldId,hostId:host,seed:32,leagues:['BSBL']}),/duplicate key/);
    await provision({worldId:secondId,hostId:friend,seed:32,leagues:['BSBL']});
    // Real SDK + restricted DB through the same HTTP Request/Response contract.
    let time=100000;
    const deps={enabled:true,auth,pool:runtimePool,applyCommand:applySharedWorldCommand,projectWorld:projectSharedWorld,now:()=>time};
    let handler=createPrivateSharedLeagueRuntime(deps);
    const request=async(token,path,body)=>{
      const response=await handler(new Request('https://private.invalid'+path,{method:body===undefined?'GET':'POST',headers:{Authorization:'Bearer '+token,...(body===undefined?{}:{'Content-Type':'application/json'})},...(body===undefined?{}:{body:JSON.stringify(body)})}));
      return {status:response.status,body:await response.json()};
    };
    const list=token=>request(token,'/worlds');
    const member=token=>request(token,'/worlds/'+worldId);
    const action=(token,actionId,revision,command)=>request(token,'/worlds/'+worldId+'/action',{actionId,expectedRevision:revision,command});
    assert.deepEqual((await list('host-auth')).body.campaigns,[{worldId,phase:'lobby',revision:0,difficulty:'standard',isHost:true,clubId:null}]);
    assert.deepEqual((await list('friend-auth')).body.campaigns.map(c=>c.worldId),[secondId]);
    assert.equal((await list('outsider-auth')).status,401);
    assert.equal((await member('friend-auth')).status,404);
    const invitation=await request('host-auth','/worlds/'+worldId+'/invite',{expectedRevision:0,expiresInSeconds:60});
    assert.equal(invitation.status,201);
    assert.equal((await request('friend-auth','/worlds/'+worldId+'/redeem',{token:invitation.body.token})).status,200);
    assert.deepEqual(new Set((await list('friend-auth')).body.campaigns.map(c=>c.worldId)),new Set([worldId,secondId]));
    const clubs=(await member('host-auth')).body.clubs;
    for(const [i,[token,command]] of [['host-auth',{kind:'claim',clubId:clubs.find(c=>c.league==='BSBL').id}],
      ['friend-auth',{kind:'claim',clubId:clubs.find(c=>c.league==='NABL').id}],
      ['host-auth',{kind:'timed-days',enabled:true,minutes:10}],['host-auth',{kind:'ready',ready:true}],
      ['friend-auth',{kind:'ready',ready:true}],['host-auth',{kind:'start'}]].entries()){
      const r=await action(token,'setup-'+i,2+i,command);assert.equal(r.status,200,JSON.stringify(r.body));
    }
    const running=(await member('host-auth')).body;
    assert.equal(running.timedDays.minutes,10);
    const revision=running.revision,day=running.calendar.day;
    assert.equal((await action('host-auth','day-h',revision,{kind:'day-ready',day,ready:true})).status,200);
    assert.equal((await member('friend-auth')).body.calendar.day,day);
    const final=await action('friend-auth','day-f',revision+1,{kind:'day-ready',day,ready:true});assert.equal(final.status,200,JSON.stringify(final.body));
    assert.equal(final.body.view.calendar.day,day+1);
    // Replace the runtime object (new device or server instance), then resume by account membership.
    handler=createPrivateSharedLeagueRuntime(deps);
    assert.equal((await list('host-auth')).body.campaigns[0].revision,revision+2);
    assert.deepEqual((await member('friend-auth')).body.results,(await member('host-auth')).body.results);
    assert.equal((await action('friend-auth','day-f',revision+1,{kind:'day-ready',day,ready:true})).body.duplicate,true);
    // Deadline worker shares the real durable store; no browser clock controls it.
    const {createSharedLeagueDeadlineProcessor}=await import('../../server/sharedLeagueRequestAdapter.mjs');
    const {createSharedLeaguePostgresStore}=await import('../../server/sharedLeaguePostgresStore.mjs');
    time=final.body.view.timedDays.deadlineAt;
    const worker=createSharedLeagueDeadlineProcessor({store:createSharedLeaguePostgresStore(runtimePool),advanceExpired:advanceExpiredSharedWorld,now:()=>time});
    assert.equal((await worker(worldId)).advanced,true);
    assert.equal((await member('host-auth')).body.calendar.day,day+2);
  }finally{if(runtimePool)await runtimePool.end();if(provisionPool)await provisionPool.end();await admin.end();rmSync(temp,{recursive:true,force:true});}
});
