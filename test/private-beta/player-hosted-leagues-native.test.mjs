/** Disposable native PostgreSQL, actual engine, synthetic title authentication.
 * Never accepts an external DB URI or a real account. */
import assert from 'node:assert/strict';
import {test} from 'node:test';
import {randomUUID} from 'node:crypto';
import {mkdtempSync,readFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,isAbsolute} from 'node:path';
import {pathToFileURL} from 'node:url';
import {build} from 'vite';
import {createPlayerHostedLeagueStore,createPlayerHostedLeagueHandler} from '../../server/playerHostedLeagueService.mjs';
import {createSharedLeaguePostgresStore} from '../../server/sharedLeaguePostgresStore.mjs';
import {scopePublicLeaguePool} from '../../server/publicLeagueNamespace.mjs';
import {createSharedLeagueRequestAdapter} from '../../server/sharedLeagueRequestAdapter.mjs';
const enabled=process.env.HC_HOSTED_REALM_QA==='1',sql=name=>readFileSync(new URL('../../db/hardwood/'+name,import.meta.url),'utf8');
const host=randomUUID(),friend=randomUUID(),outsider=randomUUID(),origin='https://qa.invalid';
const verifyIdentity=async token=>({accountId:({host,friend,outsider})[token]});
const req=(path,token,body)=>new Request(origin+path,{method:body===undefined?'GET':'POST',headers:{Authorization:'Bearer '+token,...(body===undefined?{}:{Origin:origin,'Content-Type':'application/json'})},...(body===undefined?{}:{body:JSON.stringify(body)})});
test('native isolated realm: host atomically creates, private codes remain private, public join capacity is atomic',{skip:!enabled,timeout:180000},async()=>{
 const module=process.env.HC_NATIVE_PG_MODULE;assert.ok(module&&isAbsolute(module));
 const {default:pg}=await import(pathToFileURL(module).href);
 const cfg={host:'127.0.0.1',port:5432,database:'hardwood_hosted_disposable_ci',user:'postgres',password:'hosted-ci-test-only',ssl:false,connectionTimeoutMillis:5000};
 const admin=new pg.Pool({...cfg,max:2}),dir=mkdtempSync(join(tmpdir(),'hardwood-hosted-'));let creator,member;
 try{
  const check=await admin.query("SELECT current_database() db,to_regnamespace('hardwood_public_beta') realm,to_regnamespace('auth') auth");
  assert.deepEqual(check.rows[0],{db:cfg.database,realm:null,auth:null});
  await admin.query('CREATE ROLE anon; CREATE ROLE authenticated; CREATE SCHEMA auth; CREATE TABLE auth.users(id uuid PRIMARY KEY)');
  await admin.query('INSERT INTO auth.users(id) VALUES($1),($2),($3)',[host,friend,outsider]);
  await admin.query(sql('public-beta-isolated-schema.sql'));await admin.query(sql('hosted-league-creation-candidate.sql'));
  await admin.query("CREATE ROLE hardwood_community_ci_test LOGIN PASSWORD 'creation-test-only' NOSUPERUSER NOBYPASSRLS NOINHERIT; GRANT hardwood_community_provisioner TO hardwood_community_ci_test; CREATE ROLE hardwood_public_beta_ci_test LOGIN PASSWORD 'directory-test-only' NOSUPERUSER NOBYPASSRLS; GRANT hardwood_public_server TO hardwood_public_beta_ci_test;");
  creator=new pg.Pool({...cfg,user:'hardwood_community_ci_test',password:'creation-test-only',max:4});
  member=new pg.Pool({...cfg,user:'hardwood_public_beta_ci_test',password:'directory-test-only',max:4});
  await assert.rejects(member.query('INSERT INTO hardwood_public_beta.worlds(id) VALUES($1)',[randomUUID()]),/permission denied/);
  await assert.rejects(member.query('SELECT settings_hash FROM hardwood_public_beta.hosted_league_creations'),/permission denied/);
  await assert.rejects(creator.query('SELECT snapshot FROM hardwood_public_beta.worlds'),/permission denied/);
  await build({configFile:false,publicDir:false,logLevel:'warn',build:{ssr:'src/game/sharedLeagueWorld.ts',outDir:dir,emptyOutDir:true}});
  const {newSharedWorld,applySharedWorldCommand,projectSharedWorld}=await import(pathToFileURL(join(dir,'sharedLeagueWorld.js')).href);
  const store=createPlayerHostedLeagueStore({provisionPool:creator,directoryPool:member,expectedProvisionLogin:'hardwood_community_ci_test',expectedDirectoryLogin:'hardwood_public_beta_ci_test'});
  const handler=createPlayerHostedLeagueHandler({enabled:true,communityEnabled:true,serviceOrigin:origin,verifyIdentity,store,newSharedWorld});
  const requestId=randomUUID(),settings={systemId:'britain',visibility:'private',difficulty:'veteran',maxManagers:2,timedDayMinutes:null};
  const attempts=await Promise.all([handler(req('/hosted-leagues','host',{requestId,settings})),handler(req('/hosted-leagues','host',{requestId,settings}))]);
  assert.deepEqual(attempts.map(r=>r.status).sort(),[200,201]);const results=await Promise.all(attempts.map(r=>r.json()));assert.deepEqual(results[0],results[1]);
  const privateId=results[0].worldId;
  assert.equal((await handler(req('/hosted-leagues','host',{requestId,settings:{...settings,difficulty:'rookie'}}))).status,409);
  const publicReply=await handler(req('/hosted-leagues','host',{requestId:randomUUID(),settings:{...settings,visibility:'public',systemId:'iberia'}}));assert.equal(publicReply.status,201);
  const publicId=(await publicReply.json()).worldId;
  const listed=await (await handler(req('/community-leagues','friend'))).json();assert.deepEqual(listed.leagues.map(x=>x.worldId),[publicId]);assert.equal('hostId' in listed.leagues[0],false);
  const shared=createSharedLeagueRequestAdapter({verifyIdentity,store:createSharedLeaguePostgresStore(scopePublicLeaguePool(member)),applyCommand:applySharedWorldCommand,projectWorld:projectSharedWorld,communityEnabled:true});
  assert.equal((await shared(req('/worlds/'+privateId+'/join-public','friend',{}))).status,404);
  const contenders=await Promise.all([shared(req('/worlds/'+publicId+'/join-public','friend',{})),shared(req('/worlds/'+publicId+'/join-public','outsider',{}))]);
  assert.deepEqual(contenders.map(r=>r.status).sort(),[200,404]);
  // Full public world is no longer listed; private world never appears.
  assert.deepEqual((await (await handler(req('/community-leagues','friend'))).json()).leagues,[]);
  // A cross-border league system is not a country-equality filter: the
  // Andorran top-flight club and a Spanish second-division club share a
  // private calendar, while unrelated competitions are excluded.
  const iberianReply=await handler(req('/hosted-leagues','host',{requestId:randomUUID(),settings:{...settings,systemId:'iberia'}}));
  assert.equal(iberianReply.status,201);const iberian=(await iberianReply.json()).worldId;
  const view=async seat=>{const r=await shared(req('/worlds/'+iberian,seat));assert.equal(r.status,200);return r.json()};
  const action=async(seat,command)=>{const before=await view(seat);const r=await shared(req('/worlds/'+iberian+'/action',seat,{actionId:randomUUID(),expectedRevision:before.revision,command}));assert.equal(r.status,200);return (await r.json()).view};
  const opening=await view('host');
  assert.deepEqual([...new Set(opening.clubs.map(c=>c.league))].sort(),['IB2','IBL']);
  assert.ok(opening.schedule.every(f=>f.league==='IBL'||f.league==='IB2'));
  const picos=opening.clubs.find(c=>c.league==='IBL'&&c.nation==='Andorra'&&/Picos/i.test(c.name));
  const spanish=opening.clubs.find(c=>c.league==='IB2'&&c.nation==='Spain');
  assert.ok(picos&&spanish,'Both connected cross-border tiers must be represented');
  const issued=await shared(req('/worlds/'+iberian+'/invite','host',{expectedRevision:opening.revision,expiresInSeconds:3600}));
  assert.equal(issued.status,201);
  const redeemed=await shared(req('/worlds/'+iberian+'/redeem','friend',{token:(await issued.json()).token}));assert.equal(redeemed.status,200);
  assert.equal((await action('host',{kind:'claim',clubId:picos.id})).own.clubId,picos.id);
  assert.equal((await action('friend',{kind:'claim',clubId:spanish.id})).own.clubId,spanish.id);
  await action('host',{kind:'ready',ready:true});await action('friend',{kind:'ready',ready:true});
  const started=await action('host',{kind:'start'});assert.equal(started.phase,'match');
  const initialDay=started.calendar.day;assert.equal((await view('friend')).calendar.day,initialDay);
  assert.equal((await action('host',{kind:'day-ready',day:initialDay,ready:true})).calendar.day,initialDay);
  const advanced=await action('friend',{kind:'day-ready',day:initialDay,ready:true});
  assert.equal(advanced.calendar.day,initialDay+1);
  const reloaded=await view('host');assert.equal(reloaded.calendar.day,advanced.calendar.day);assert.deepEqual(reloaded.results,advanced.results);
  assert.equal(reloaded.own.clubId,picos.id);assert.equal(advanced.own.clubId,spanish.id);
  assert.deepEqual((await (await handler(req('/community-leagues','friend'))).json()).leagues,[]);
  const checks=await admin.query('SELECT count(*)::int AS worlds FROM hardwood_public_beta.worlds');assert.equal(checks.rows[0].worlds,3);
  assert.equal((await admin.query('SELECT count(*)::int AS memberships FROM hardwood_public_beta.memberships')).rows[0].memberships,5);
 }finally{await creator?.end();await member?.end();await admin.end();rmSync(dir,{recursive:true,force:true});}
});
