/** Actual disposable title PG17, HTTP and Chromium with the currently
 * unconfigured strict central grant provider represented by a loopback fixture.
 * Title admission evidence is synthetic authoritative test data: no hosted
 * native status source, Auth table ACL, account token or existing save changes. */
import test from 'node:test';
import assert from 'node:assert/strict';
import {Buffer} from 'node:buffer';
import {readFile} from 'node:fs/promises';
import {createServer} from 'node:http';
import {once} from 'node:events';
import {pathToFileURL} from 'node:url';
import {randomBytes,randomUUID,createHash} from 'node:crypto';
import {createIsolatedHardwoodTitleAssembly} from '../../server/rookieQuestTitle/isolatedAssembly.mjs';
import {createHardwoodRookieQuestNodeHandler,TITLE_ORIGIN,TITLE_PATH,SESSION_COOKIE} from '../../server/rookieQuestTitle/titleHttp.mjs';
import {FLOW_COOKIE} from '../../server/rookieQuestTitle/titleFlow.mjs';
import {HARDWOOD_ISSUER,TITLE_OIDC_STAGE} from '../../server/rookieQuestTitle/titleOidcClient.mjs';
import {CENTRAL_BACKCHANNEL,createTitleBackchannel} from '../../server/rookieQuestTitle/titleBackchannel.mjs';
import {createLoopbackAccountFixture} from './fixture.mjs';
const enabled=process.env.HC_RQ_TITLE_NATIVE_QA==='1';
const hash=v=>createHash('sha256').update(v).digest('hex'),newKey=()=>randomBytes(32).toString('base64');
const host=new URL(TITLE_ORIGIN).host;
const pair=(response,name)=>response.headers.getSetCookie().find(v=>v.startsWith(name+'='))?.split(';')[0];
const value=p=>p?.slice(p.indexOf('=')+1);
const location=r=>r.headers.get('location');
const close=server=>{server.closeAllConnections();return new Promise(r=>server.close(r));};
test('staged title session: strict central leases plus independently scoped current title authority, exact owned campaign summaries', {skip:!enabled,timeout:300000},async()=>{
 const pgModule=process.env.HC_RQ_PG_MODULE,browserModule=process.env.HC_RQ_PLAYWRIGHT_MODULE;
 assert.ok(pgModule?.startsWith('/')&&browserModule?.startsWith('/'));
 const {default:pg}=await import(pathToFileURL(pgModule).href);
 const {chromium}=await import(pathToFileURL(browserModule).href);
 const db={host:'127.0.0.1',port:5432,database:'hardwood_title_lease_ci',ssl:false,max:4};
 const admin=new pg.Pool({...db,user:'postgres',password:'hc-rq-title-ci-only'});
 let fixture,server,browser;const pools=[];
 try{
  assert.match((await admin.query('show server_version')).rows[0].server_version,/^17\./);
  fixture=await createLoopbackAccountFixture({withGrants:true});
  const A=fixture.ownerA.id,B=fixture.ownerB.id,centralB=randomUUID(),worldA=randomUUID(),worldB=randomUUID(),sharedWorld=randomUUID();
  fixture.links.set(fixture.centralSubject,{issuer:HARDWOOD_ISSUER,subject:A});
  fixture.links.set(centralB,{issuer:HARDWOOD_ISSUER,subject:B});
  // Disposable existing realm, same summary columns and RLS boundary. No
  // snapshot read and no changes to the native server role/policy.
  await admin.query("create role anon nologin;create role authenticated nologin;create schema auth;create table auth.users(id uuid primary key);create schema hardwood_public_beta;create table hardwood_public_beta.worlds(id uuid primary key,host_id uuid,revision integer,phase text,difficulty text,snapshot jsonb);create table hardwood_public_beta.memberships(world_id uuid,account_id uuid,club_id text,primary key(world_id,account_id));alter table hardwood_public_beta.worlds enable row level security;alter table hardwood_public_beta.memberships enable row level security;create role hardwood_public_server nologin;grant usage on schema hardwood_public_beta to hardwood_public_server;grant select,update(snapshot) on hardwood_public_beta.worlds to hardwood_public_server;grant select on hardwood_public_beta.memberships to hardwood_public_server;create policy existing_native_world_read on hardwood_public_beta.worlds for select to hardwood_public_server using(true);create policy existing_native_member_read on hardwood_public_beta.memberships for select to hardwood_public_server using(true);");
  await admin.query("insert into auth.users values($1),($2)",[A,B]);
  await admin.query("insert into hardwood_public_beta.worlds values($1,$2,3,'lobby','rookie','{\"private\":\"own-a\"}'),($3,$4,8,'match','veteran','{\"private\":\"foreign-b\"}'),($5,$4,12,'match','standard','{\"private\":\"shared\"}')",[worldA,A,worldB,B,sharedWorld]);
  await admin.query("insert into hardwood_public_beta.memberships values($1,$2,'club-a'),($3,$4,'club-b'),($5,$2,'club-a2'),($5,$4,'club-b2')",[worldA,A,worldB,B,sharedWorld]);
  const original=async()=>({users:(await admin.query('select * from auth.users order by id')).rows,worlds:(await admin.query('select * from hardwood_public_beta.worlds order by id')).rows,members:(await admin.query('select * from hardwood_public_beta.memberships order by world_id,account_id')).rows});
  const before=await original();
  await admin.query(await readFile(new URL('../../db/hardwood/rookie-quest-title-attempts-candidate.sql',import.meta.url),'utf8'));
  await admin.query(await readFile(new URL('../../db/hardwood/rookie-quest-title-app-sessions-candidate.sql',import.meta.url),'utf8'));
  for(const [login,role] of [['rq_title_oidc_login','rq_title_oidc_writer'],['rq_title_admission_login','rq_title_admission_reader'],['rq_title_app_session_login','rq_title_app_session_writer'],['rq_title_campaign_login','rq_title_campaign_reader']]){
   await admin.query("create role "+login+" login noinherit nosuperuser nocreatedb nocreaterole noreplication nobypassrls password 'hc-rq-scoped-ci-only';grant "+role+" to "+login+" with inherit false,set true,admin false");
  }
  const poolFor=user=>{const p=new pg.Pool({...db,user,password:'hc-rq-scoped-ci-only'});pools.push(p);return p;};
  const attemptPool=poolFor('rq_title_oidc_login'),admissionPool=poolFor('rq_title_admission_login'),sessionPool=poolFor('rq_title_app_session_login'),campaignPool=poolFor('rq_title_campaign_login');
  const initialEvidence=async subject=>admin.query("insert into rq_title_app_internal.admission_evidence values($1,'approved',1,clock_timestamp(),clock_timestamp()+interval '29 seconds')",[subject]);
  await initialEvidence(A);await initialEvidence(B);
  const changeEvidence=(subject,status,{bump=true,untilMs=29000}={})=>admin.query("update rq_title_app_internal.admission_evidence set status=$2,generation=generation+$3,verified_at=clock_timestamp(),evidence_until=clock_timestamp()+$4*interval '1 millisecond' where native_subject=$1",[subject,status,bump?1:0,untilMs]);
  const fresh=subject=>changeEvidence(subject,'approved',{bump:false});
  const acl=(await admin.query("select has_table_privilege('rq_title_campaign_reader','auth.users','SELECT') auth_read,has_column_privilege('rq_title_campaign_reader','hardwood_public_beta.worlds','snapshot','SELECT') snapshot_read,has_table_privilege('rq_title_campaign_reader','hardwood_public_beta.worlds','UPDATE') world_write,has_column_privilege('rq_title_app_session_writer','rq_title_app_internal.admission_evidence','status','SELECT') session_reads_admission,has_table_privilege('rq_title_admission_reader','rq_title_app_internal.admission_evidence','UPDATE') admission_write,has_table_privilege('hardwood_public_server','hardwood_public_beta.worlds','SELECT') old_read,has_column_privilege('hardwood_public_server','hardwood_public_beta.worlds','snapshot','UPDATE') old_write")).rows[0];
  assert.deepEqual(acl,{auth_read:false,snapshot_read:false,world_write:false,session_reads_admission:false,admission_write:false,old_read:true,old_write:true});
  // Real RLS grants isolate even a read without WHERE; no foreign summary,
  // snapshot, mutation or native account-row access by campaign reader.
  const scoped=await campaignPool.connect();
  try{
   await scoped.query('begin');await scoped.query('set local role rq_title_campaign_reader');
   await scoped.query("select set_config('rq_title.subject',$1,true)",[A]);
   assert.deepEqual((await scoped.query('select id::text from hardwood_public_beta.worlds order by id')).rows.map(x=>x.id),[worldA,sharedWorld].sort());
   await assert.rejects(scoped.query('select snapshot from hardwood_public_beta.worlds'),/permission denied/);
   await scoped.query('rollback');
  }finally{scoped.release();}
  const args={scope:'local-rehearsal-v1',enabled:true,mode:TITLE_OIDC_STAGE,transportConfirmed:true,pool:attemptPool,keyring:{activeKeyId:'attempt',keys:{attempt:newKey()}},
   clientId:fixture.clientId,clientSecret:fixture.clientSecret,sharedKey:fixture.sharedKey,publishableKey:fixture.publishableKey,
   internalEmailDigests:fixture.internalEmailDigests,fixtureFetch:fixture.fixtureFetch};
  const sr={scope:'synthetic-title-authority-v1',authorityConfirmed:true,admissionPool,sessionPool,campaignPool,keyring:{activeKeyId:'app',keys:{app:newKey()}}};
  assert.equal(createIsolatedHardwoodTitleAssembly({...args,sessionRehearsal:{...sr,authorityConfirmed:false}}),null);
  const noAuthority=createIsolatedHardwoodTitleAssembly(args),assembled=createIsolatedHardwoodTitleAssembly({...args,sessionRehearsal:sr});
  assert.ok(noAuthority&&assembled);
  let handler=createHardwoodRookieQuestNodeHandler(noAuthority.handler);
  let localOrigin;
  const uiModule=await readFile(new URL('../../prototype/rookie-quest-title-link.mjs',import.meta.url),'utf8');
  const fixtureHtml='<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Title session review fixture</title><style>body{background:#18112d;color:#fff;font:16px/1.35 system-ui;margin:0;display:grid;place-items:center;min-height:100vh;padding:10px;box-sizing:border-box}main{width:min(620px,100%);box-sizing:border-box;background:#211841;padding:14px;border-radius:16px}h1{margin:.2em 0;font-size:clamp(22px,4vw,32px)}p{margin:.5em 0}button{display:block;min-height:44px;width:100%;margin:4px 0;border-radius:8px;border:0;font:inherit;background:#e9c765;color:#18112d}@media (orientation:landscape) and (max-height:520px){main{display:grid;grid-template-columns:1fr 1fr;gap:6px;padding:10px}h1,p{grid-column:1/-1;margin:0}button{margin:0;min-width:0}}</style><main><h1>Rookie Quest · Hardwood Champions</h1><p>Isolated shared identity review. Only your own campaign summaries, no actions or save changes.</p><button id="start">Sign in with Rookie Quest (review)</button><button id="campaigns">Open my campaigns</button><button id="logout">Sign out</button><p id="status" role="status"></p></main><script type="module">import{createStagedTitleLinkController}from"/fixture-link.mjs";const c=createStagedTitleLinkController({getNativeAccessToken:async()=>null,sessionRehearsal:true,navigate:(popup,url)=>popup.location.replace('+JSON.stringify(fixture.providerOrigin)+'+"/fixture-authorize"+new URL(url).search)});const s=document.querySelector("#status");document.querySelector("#start").onclick=async()=>s.textContent=(await c.beginSignIn()).status;document.querySelector("#campaigns").onclick=async()=>{const r=await c.campaigns();s.textContent=r.status==="signed-in"?"Your campaigns: "+r.campaigns.length:r.status};document.querySelector("#logout").onclick=async()=>s.textContent=(await c.signOut()).status;</script></html>';
  server=createServer((req,res)=>{
   if(req.url==='/fixture'){res.writeHead(200,{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store'});return res.end(fixtureHtml);}
   if(req.url==='/fixture-link.mjs'){res.writeHead(200,{'Content-Type':'text/javascript; charset=utf-8','Cache-Control':'no-store'});return res.end(uiModule);}
   // Browser-fixture host translation only; canonical production handler still
   // requires the real exact host/origin; no alternate target in title code.
   if(req.headers.host===new URL(localOrigin).host){
    const prior=req.headers.host;req.headers.host=host;for(let i=0;i<req.rawHeaders.length;i+=2)if(req.rawHeaders[i].toLowerCase()==='host'&&req.rawHeaders[i+1]===prior)req.rawHeaders[i+1]=host;
    if(req.headers.origin===localOrigin)req.headers.origin=TITLE_ORIGIN;
   }
   return handler(req,res);
  });
  server.listen(0,'127.0.0.1');await once(server,'listening');localOrigin='http://localhost:'+server.address().port;fixture.setAppOrigin(localOrigin);
  const http=(path,{body,cookie,origin=TITLE_ORIGIN,headers={}}={})=>fetch(localOrigin+path,{method:body===undefined?'GET':'POST',redirect:'manual',
   headers:{...(body!==undefined?{'content-type':'application/json',origin}:{}),...(cookie?{cookie}:{}),...headers},...(body!==undefined?{body:JSON.stringify(body)}:{})});
  const post=(path,body={},cookie,opts={})=>http(TITLE_PATH+path,{body,cookie,...opts});
  const begin=async(options={})=>{
   const r=await post('/start',{operation:'sign-in'});assert.equal(r.status,200);
   const {authorizationUrl}=await r.json(),flow=pair(r,FLOW_COOKIE),code=fixture.issueCode(authorizationUrl,options);
   const callback=await http(TITLE_PATH+'/callback?'+new URLSearchParams(code),{cookie:flow});
   assert.equal(callback.status,303);return callback;
  };
  // Strict grant alone cannot establish a title session when the title
  // authority/session assembly is unavailable; revoke the unused grant.
  let r=await begin();assert.equal(location(r),TITLE_PATH+'/return/unavailable');assert.equal(pair(r,SESSION_COOKIE),undefined);
  assert.ok(fixture.calls.revoke>=1);
  handler=createHardwoodRookieQuestNodeHandler(assembled.handler);
  r=await begin({bind:false});assert.equal(location(r),TITLE_PATH+'/return/denied');assert.equal(pair(r,SESSION_COOKIE),undefined);
  const issue=async(options={})=>{
   const response=await begin(options);assert.equal(location(response),TITLE_PATH+'/return/signed-in');
   const cookie=pair(response,SESSION_COOKIE);assert.ok(cookie);assert.match(response.headers.getSetCookie().find(v=>v.startsWith(SESSION_COOKIE+'=')),/Secure; HttpOnly; SameSite=Strict/);
   const grant=fixture.getLastGrant();assert.ok(grant&&!response.headers.getSetCookie().some(v=>v.includes(grant))&&!location(response).includes(grant));
   return {cookie,grant};
  };
  await fresh(A);
  let session=await issue(),rows=(await admin.query('select native_subject::text,encode(session_digest,\'hex\') as digest,sealed_grant from rq_title_app_internal.app_sessions')).rows;
  assert.equal(rows.length,1);assert.equal(rows[0].native_subject,A);assert.equal(rows[0].digest,hash(value(session.cookie)));assert.ok(!rows[0].sealed_grant.toString('utf8').includes(session.grant));
  const own=await post('/campaigns',{},session.cookie);assert.equal(own.status,200);const data=await own.json();
  assert.equal(data.status,'signed-in');assert.deepEqual(data.campaigns.map(x=>x.worldId).sort(),[worldA,sharedWorld].sort());
  const json=JSON.stringify(data);for(const forbidden of [worldB,B,'foreign-b','own-a','snapshot',session.grant])assert.ok(!json.includes(forbidden));
  assert.equal((await post('/campaigns',{accountId:B},session.cookie)).status,400);
  assert.equal((await post('/campaigns',{},session.cookie,{headers:{'x-account-id':B}})).status,403);
  assert.equal((await post('/campaigns',{},session.cookie,{origin:'https://evil.invalid'})).status,403);
  assert.equal((await post('/logout',{},session.cookie,{origin:'https://evil.invalid'})).status,403);
  assert.equal((await post('/campaigns/action',{action:'advance'},session.cookie)).status,404);
  assert.equal((await http('/api/private-league/campaigns',{cookie:session.cookie})).status,404,'no native multiplayer bypass mount');
  const backchannel=createTitleBackchannel({mode:TITLE_OIDC_STAGE,target:CENTRAL_BACKCHANNEL,transportConfirmed:true,sharedKey:fixture.sharedKey,fetchImpl:fixture.fixtureFetch});
  assert.deepEqual(await backchannel({action:'introspect-title-grant',grant:session.grant,nativeSubject:B}),{status:'denied'});
  const lease=await backchannel({action:'introspect-title-grant',grant:session.grant,nativeSubject:A});assert.equal(lease.status,'active');assert.ok(lease.leaseExpiresAt>Date.now()&&lease.leaseExpiresAt<=Date.now()+30000);
  // Deterministic revocation after the scoped read starts, before response.
  const prior=fixture.calls.introspect;fixture.setIntrospectHook(n=>{if(n===prior+2)fixture.revokeCentral();});
  assert.equal((await post('/campaigns',{},session.cookie)).status,403);fixture.setIntrospectHook(undefined);
  assert.equal((await post('/campaigns',{},session.cookie)).status,403,'revocation permanently invalidated local session');
  // Explicit signout removes the local row before remote revoke.
  await fresh(A);session=await issue();
  const loggedOut=await post('/logout',{},session.cookie);assert.deepEqual(await loggedOut.json(),{status:'signed-out',centralRevoked:true});
  assert.equal((await post('/campaigns',{},session.cookie)).status,403);
  assert.deepEqual(await backchannel({action:'introspect-title-grant',grant:session.grant,nativeSubject:A}),{status:'denied'});
  // Expiring central grant or a revoked approved key fails closed.
  await fresh(A);session=await issue();fixture.expireGrants();
  assert.equal((await post('/campaigns',{},session.cookie)).status,403);
  await fresh(A);session=await issue();fixture.setKeyApproved(false);
  assert.equal((await post('/campaigns',{},session.cookie)).status,403);fixture.setKeyApproved(true);
  // Independent current title ban/generation defeats otherwise valid central grant.
  await fresh(A);session=await issue();await changeEvidence(A,'banned');
  const stillCentral=await backchannel({action:'introspect-title-grant',grant:session.grant,nativeSubject:A});assert.equal(stillCentral.status,'active');
  assert.equal((await post('/campaigns',{},session.cookie)).status,403);
  assert.equal(location(await begin()),TITLE_PATH+'/return/unavailable');
  await changeEvidence(A,'approved');assert.equal((await post('/campaigns',{},session.cookie)).status,403,'old generation cannot resurrect');
  // A live central grant and eligible status with stale evidence are not admission.
  session=await issue();await changeEvidence(A,'approved',{bump:false,untilMs:20});
  await new Promise(r=>setTimeout(r,60));assert.equal((await post('/campaigns',{},session.cookie)).status,403);
  await fresh(A);
  // Ineligible or deleted native subject must never obtain or retain a session.
  await changeEvidence(B,'ineligible');
  assert.equal(location(await begin({subject:centralB})),TITLE_PATH+'/return/unavailable');
  await changeEvidence(B,'approved');let b=await issue({subject:centralB});
  const bData=await (await post('/campaigns',{},b.cookie)).json();assert.deepEqual(bData.campaigns.map(x=>x.worldId).sort(),[worldB,sharedWorld].sort());
  await changeEvidence(B,'deleted');
  assert.equal((await post('/campaigns',{},b.cookie)).status,403);assert.equal(location(await begin({subject:centralB})),TITLE_PATH+'/return/unavailable');
  await assert.rejects(changeEvidence(B,'approved'),/Invalid title admission transition/);
  assert.deepEqual(await original(),before,'existing native identities, members and world/save snapshots unchanged');
  // Return to a staged title app session in actual browser with no native JWT.
  browser=await chromium.launch({headless:true});
  for(const [width,height,mobile] of [[1280,720,false],[844,390,true],[390,844,true]]){
   await fresh(A);const context=await browser.newContext({viewport:{width,height},isMobile:mobile,hasTouch:mobile});
   try{
    const page=await context.newPage();await page.goto(localOrigin+'/fixture');
    const opened=context.waitForEvent('page');await page.locator('#start').click();const popup=await opened;
    await popup.waitForURL('**/api/auth/rookie-quest/return/signed-in',{timeout:20000});assert.equal(new URL(popup.url()).search,'');
    const cookie=(await context.cookies()).find(x=>x.name===SESSION_COOKIE);assert.ok(cookie?.httpOnly&&cookie.secure&&cookie.sameSite==='Strict');
    assert.notEqual(cookie.value,fixture.getLastGrant());assert.equal(page.url(),localOrigin+'/fixture');
    await popup.close();await page.locator('#campaigns').click();await page.waitForFunction(()=>document.querySelector('#status').textContent==='Your campaigns: 2');
    assert.deepEqual(await page.evaluate(()=>({local:localStorage.length,session:sessionStorage.length,visible:document.cookie})),{local:0,session:0,visible:''});
    const fits=await page.evaluate(()=>({x:document.scrollingElement.scrollWidth<=innerWidth+1,y:document.scrollingElement.scrollHeight<=innerHeight+1,targets:[...document.querySelectorAll('button')].every(b=>b.getBoundingClientRect().height>=44)}));
    assert.deepEqual(fits,{x:true,y:true,targets:true},width+'x'+height+' lease review');
    await page.locator('#logout').click();await page.waitForFunction(()=>document.querySelector('#status').textContent==='signed-out');
    assert.equal((await context.cookies()).some(x=>x.name===SESSION_COOKIE),false);
    await page.locator('#campaigns').click();await page.waitForFunction(()=>document.querySelector('#status').textContent==='denied');
    console.log('PASS Chromium '+width+'x'+height+' staged sign-in, own summaries, signout and no browser storage');
   }finally{await context.close();}
  }
  await fresh(A);const beforeDelete=await issue();
  await admin.query('delete from rq_title_app_internal.admission_evidence where native_subject=$1',[A]);
  assert.equal((await admin.query('select count(*)::int as n from rq_title_app_internal.app_sessions where native_subject=$1',[A])).rows[0].n,0,'authority deletion cascades local app session');
  assert.equal((await post('/campaigns',{},beforeDelete.cookie)).status,403);
  assert.equal(location(await begin()),TITLE_PATH+'/return/unavailable');
  assert.deepEqual(await original(),before);
  console.log('PASS native PG17 least-privilege title admission/session/campaign roles, actual HTTP signed central grant/introspection/revoke, wrong subject and foreign campaign denial, current title ban/deletion/stale generation, revoked/expired grant and key, concurrent stale read, logout and real Chromium');
 }finally{if(browser)await browser.close();if(server)await close(server);if(fixture)await fixture.close();for(const p of pools)await p.end();await admin.end();}
});
