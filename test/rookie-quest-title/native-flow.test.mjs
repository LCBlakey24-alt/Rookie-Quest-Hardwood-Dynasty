/** Actual disposable PG17 + Node HTTP + Chromium. All identity providers
 * and the central backchannel network route are explicit loopback fixtures.
 * No native session issuance, real account, hosted DB or paid resource. */
import test from 'node:test';
import assert from 'node:assert/strict';
import {Buffer} from 'node:buffer';
import {readFile} from 'node:fs/promises';
import {createServer,request as nodeRequest} from 'node:http';
import {once} from 'node:events';
import {pathToFileURL} from 'node:url';
import {randomBytes,createHash} from 'node:crypto';
import {createIsolatedHardwoodTitleAssembly} from '../../server/rookieQuestTitle/isolatedAssembly.mjs';
import {createHardwoodRookieQuestNodeHandler,TITLE_ORIGIN,TITLE_PATH} from '../../server/rookieQuestTitle/titleHttp.mjs';
import {FLOW_COOKIE,CONFIRM_COOKIE,LINK_CONSENT_VERSION} from '../../server/rookieQuestTitle/titleFlow.mjs';
import {HARDWOOD_CALLBACK,TITLE_OIDC_STAGE} from '../../server/rookieQuestTitle/titleOidcClient.mjs';
import {createLoopbackAccountFixture} from './fixture.mjs';
const enabled=process.env.HC_RQ_TITLE_NATIVE_QA==='1';
const digest=v=>createHash('sha256').update(v).digest('hex');
const random=()=>randomBytes(32).toString('base64url');
const host=new URL(TITLE_ORIGIN).host;
const linkBody={operation:'link',accept:true,consentVersion:LINK_CONSENT_VERSION};
const confirmBody={accept:true,consentVersion:LINK_CONSENT_VERSION};
const cookiePair=(response,name)=>response.headers.getSetCookie().find(v=>v.startsWith(name+'='))?.split(';')[0];
const value=pair=>pair?.slice(pair.indexOf('=')+1);
const location=response=>response.headers.get('location');
const close=server=>{server.closeAllConnections();return new Promise(r=>server.close(r));};
test('disposable PG17, actual canonical HTTP and browser: link fresh entitled identities; never turn central reference into a native title session',{skip:!enabled,timeout:300000},async()=>{
 const pgModule=process.env.HC_RQ_PG_MODULE,browserModule=process.env.HC_RQ_PLAYWRIGHT_MODULE;
 assert.ok(pgModule?.startsWith('/')&&browserModule?.startsWith('/'));
 const {default:pg}=await import(pathToFileURL(pgModule).href);
 const {chromium}=await import(pathToFileURL(browserModule).href);
 const db={host:'127.0.0.1',port:5432,database:'hardwood_title_ci',ssl:false,max:4};
 const admin=new pg.Pool({...db,user:'postgres',password:'hc-rq-title-ci-only'});
 let title,server,fixture,browser;
 const nativeRows=async()=>({users:(await admin.query('select * from auth.users order by id')).rows,saves:(await admin.query('select * from public.title_save_fixture order by owner_id')).rows});
 try{
  assert.match((await admin.query('show server_version')).rows[0].server_version,/^17\./);
  await admin.query("create role anon nologin; create role authenticated nologin; create schema auth; create table auth.users(id text primary key); insert into auth.users values ('native-owner'); create table public.title_save_fixture(owner_id text primary key,save text); insert into public.title_save_fixture values ('native-owner','existing-career')"); 
  const originalData=await nativeRows();
  await admin.query(await readFile(new URL('../../db/hardwood/rookie-quest-title-attempts-candidate.sql',import.meta.url),'utf8'));
  await admin.query("create role rq_title_oidc_login login noinherit nosuperuser nocreatedb nocreaterole noreplication nobypassrls password 'hc-rq-scoped-ci-only'; grant rq_title_oidc_writer to rq_title_oidc_login with inherit false,set true,admin false");
  const acl=(await admin.query("select has_schema_privilege('anon','rq_title_oidc_internal','USAGE') anon_access,has_schema_privilege('authenticated','rq_title_oidc_internal','USAGE') user_access,has_table_privilege('rq_title_oidc_writer','auth.users','SELECT') auth_read,has_table_privilege('rq_title_oidc_writer','public.title_save_fixture','SELECT,INSERT,UPDATE,DELETE') title_save_access,has_table_privilege('rq_title_oidc_writer','rq_title_oidc_internal.attempts','UPDATE') attempt_update")).rows[0];
  assert.deepEqual(acl,{anon_access:false,user_access:false,auth_read:false,title_save_access:false,attempt_update:false});
  fixture=await createLoopbackAccountFixture();
  const a=fixture.nativeToken(fixture.ownerA),b=fixture.nativeToken(fixture.ownerB);
  const keyring={activeKeyId:'ci',keys:{ci:randomBytes(32).toString('base64')}};
  const assemble=()=>{
   title=new pg.Pool({...db,user:'rq_title_oidc_login',password:'hc-rq-scoped-ci-only'});
   const assembled=createIsolatedHardwoodTitleAssembly({scope:'local-rehearsal-v1',enabled:true,mode:TITLE_OIDC_STAGE,transportConfirmed:true,
    pool:title,keyring,clientId:fixture.clientId,clientSecret:fixture.clientSecret,sharedKey:fixture.sharedKey,publishableKey:fixture.publishableKey,
    internalEmailDigests:fixture.internalEmailDigests,fixtureFetch:fixture.fixtureFetch});
   assert.ok(assembled);return createHardwoodRookieQuestNodeHandler(assembled.handler);
  };
  let nodeHandler=assemble();
  let localOrigin;
  const uiModule=await readFile(new URL('../../prototype/rookie-quest-title-link.mjs',import.meta.url),'utf8');
  const fixtureHtml='<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Hardwood link review fixture</title><style>body{background:#18112d;color:#fff;font:16px/1.35 system-ui;margin:0;display:grid;place-items:center;min-height:100vh;padding:12px;box-sizing:border-box}main{width:min(600px,100%);box-sizing:border-box;background:#211841;padding:14px;border-radius:16px}h1{margin:.2em 0;font-size:clamp(20px,4vw,32px)}p{margin:.5em 0}button{display:block;min-height:44px;width:100%;margin:4px 0;border-radius:8px;border:0;font:inherit;background:#e9c765;color:#18112d}button:disabled{opacity:.5}@media (orientation:landscape) and (max-height:520px){body{padding:8px}main{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:6px 8px;padding:10px}h1,p{grid-column:1/-1;margin:0}button{margin:0;min-width:0}}</style><main><h1>Rookie Quest · Hardwood Champions</h1><p>Isolated account link review. Your existing title sign-in stays in this tab.</p><button id="begin">Link existing account</button><button id="confirm" disabled>Confirm link</button><button id="cancel" disabled>Decline link</button><button id="signin" disabled>Sign in with Rookie Quest — unavailable</button><p id="status" role="status"></p></main><script type="module">import{createStagedTitleLinkController}from"/fixture-link.mjs";const c=createStagedTitleLinkController({getNativeAccessToken:async()=>window.fixtureNativeToken??null,navigate:(popup,url)=>popup.location.replace('+JSON.stringify(fixture.providerOrigin) +'+"/fixture-authorize"+new URL(url).search)});const s=document.querySelector("#status"),yes=document.querySelector("#confirm"),no=document.querySelector("#cancel");document.querySelector("#begin").onclick=async()=>{const r=await c.beginLink();s.textContent=r.status;yes.disabled=no.disabled=r.status!=="continue-in-popup"};const decide=async v=>{yes.disabled=no.disabled=true;s.textContent=(await c.confirmLink(v)).status};yes.onclick=()=>decide(true);no.onclick=()=>decide(false);</script></html>';
  server=createServer((req,res)=>{
   if(req.url==='/fixture'){res.writeHead(200,{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store'});return res.end(fixtureHtml);}
   if(req.url==='/fixture-link.mjs'){res.writeHead(200,{'Content-Type':'text/javascript; charset=utf-8','Cache-Control':'no-store'});return res.end(uiModule);}
   // Fixture-only canonical host translation for actual Chromium.
   // It exists here, never in the production handler or shared game.
   if(req.headers.host===new URL(localOrigin).host){
    const prior=req.headers.host;req.headers.host=host;
    for(let i=0;i<req.rawHeaders.length;i+=2)if(req.rawHeaders[i].toLowerCase()==='host'&&req.rawHeaders[i+1]===prior)req.rawHeaders[i+1]=host;
    if(req.headers.origin===localOrigin)req.headers.origin=TITLE_ORIGIN;
   }
   return nodeHandler(req,res);
  });
  server.listen(0,'127.0.0.1');await once(server,'listening');localOrigin='http://localhost:'+server.address().port;
  fixture.setAppOrigin(localOrigin);
  const http=(path,{method='GET',body,token,cookie,origin,requestHost=host,moreHeaders={}}={})=>fetch(localOrigin+path,{
   method,redirect:'manual',headers:{host:requestHost,...(body?{'content-type':'application/json'}:{}),...(token?{authorization:'Bearer '+token}:{}),
    ...(cookie?{cookie}:{}),...(origin?{origin}:{}),...moreHeaders},...(body?{body:JSON.stringify(body)}:{})});
  const post=(path,body,token,cookie,origin=TITLE_ORIGIN,moreHeaders)=>http(TITLE_PATH+path,{method:'POST',body,token,cookie,origin,moreHeaders});
  async function start(body=linkBody,token=a.token){
   const r=await post('/start',body,token);assert.equal(r.status,200);const data=await r.json();
   assert.equal(data.status,'redirect');assert.deepEqual(Object.keys(data).sort(),['authorizationUrl','status']);
   const flow=cookiePair(r,FLOW_COOKIE);assert.ok(flow);
   assert.match(r.headers.getSetCookie().find(v=>v.startsWith(FLOW_COOKIE+'=')),/Secure; HttpOnly; SameSite=Lax/);
   const auth=new URL(data.authorizationUrl);assert.equal(auth.searchParams.get('redirect_uri'),HARDWOOD_CALLBACK);
   assert.equal(auth.searchParams.get('code_challenge_method'),'S256');assert.ok(!data.authorizationUrl.includes(a.token));
   return {flow,auth:auth.toString()};
  }
  const callback=(c,cookie)=>http(TITLE_PATH+'/callback?'+new URLSearchParams(c),{cookie});
  const toConfirmation=async (started,options={})=>{
   const c=fixture.issueCode(started.auth,options),r=await callback(c,started.flow);
   assert.equal(r.status,303);assert.equal(location(r),TITLE_PATH+'/return/confirm');
   const confirm=cookiePair(r,CONFIRM_COOKIE);assert.ok(confirm);
   assert.match(r.headers.getSetCookie().find(v=>v.startsWith(CONFIRM_COOKIE+'=')),/Secure; HttpOnly; SameSite=Strict/);
   return {cookies:started.flow+'; '+confirm,c};
  };
  assert.equal((await post('/start',linkBody,a.token,undefined,'https://evil.invalid')).status,403);
  assert.equal((await post('/start',{...linkBody,returnUrl:'https://evil.invalid'},a.token)).status,400);
  assert.equal((await post('/start',linkBody,a.token,undefined,TITLE_ORIGIN,{'x-user-id':a.subject})).status,403);
  // Fetch normalizes the forbidden Host header to the URL's host; use raw
  // Node HTTP to exercise the adapter's actual received-host rejection.
  const wrongHost=await new Promise((resolve,reject)=>{
   const raw=JSON.stringify(linkBody),req=nodeRequest(localOrigin+TITLE_PATH+'/start',{method:'POST',headers:{Host:'evil.invalid',Origin:TITLE_ORIGIN,
     Authorization:'Bearer '+a.token,'Content-Type':'application/json','Content-Length':Buffer.byteLength(raw)}},res=>{res.resume();res.on('end',()=>resolve(res.statusCode));});
   req.on('error',reject);req.end(raw);
  });
  assert.equal(wrongHost,404);
  for(const t of [fixture.nativeToken(fixture.other,{admitted:true}).token,fixture.nativeToken(fixture.ownerA,{old:true}).token,fixture.nativeToken(fixture.ownerA,{admitted:false}).token]){
   assert.equal((await post('/start',linkBody,t)).status,403,'unadmitted or stale ownership cannot start');
  }
  assert.equal((await post('/start',{operation:'sign-in'},a.token)).status,400,'sign-in cannot accept caller native proof');
  // An unlinked central account never auto-creates a title account or cookie.
  const unlinked=await start({operation:'sign-in'},null);
  let r=await callback(fixture.issueCode(unlinked.auth),unlinked.flow);assert.equal(location(r),TITLE_PATH+'/return/unlinked');
  assert.ok(r.headers.getSetCookie().every(c=>c.includes('Max-Age=0')));
  // Actual durable state survives disconnect/reassembly. Verify no plaintext in SQL.
  const begun=await start(),state=new URL(begun.auth).searchParams.get('state');
  let rows=(await admin.query("select encode(attempt_digest,'hex') as state,encode(browser_digest,'hex') as browser,sealed_payload from rq_title_oidc_internal.attempts where attempt_digest=decode($1,'hex')",[digest(state)])).rows;
  assert.equal(rows.length,1);assert.equal(rows[0].state,digest(state));assert.equal(rows[0].browser,digest(value(begun.flow)));
  assert.ok(!rows[0].sealed_payload.toString('utf8').includes(state)&&!rows[0].sealed_payload.toString('utf8').includes(a.token));
  await title.end();nodeHandler=assemble();
  const code=fixture.issueCode(begun.auth);
  const beforeExchange=fixture.calls.exchange;
  r=await callback(code,FLOW_COOKIE+'='+random());assert.equal(location(r),TITLE_PATH+'/return/denied');assert.equal(fixture.calls.exchange,beforeExchange);
  r=await callback(code,begun.flow);assert.equal(location(r),TITLE_PATH+'/return/confirm');
  const cookies=begun.flow+'; '+cookiePair(r,CONFIRM_COOKIE);
  assert.ok(!location(r).includes(code.code)&&!location(r).includes(code.state));
  assert.equal(location(await callback(code,begun.flow)),TITLE_PATH+'/return/denied','one-use OAuth state');
  assert.equal(fixture.links.size,0,'callback alone does not commit a link');
  assert.equal((await post('/confirm',confirmBody,a.token,cookies,'https://evil.invalid')).status,403);
  const results=await Promise.all([post('/confirm',confirmBody,a.token,cookies),post('/confirm',confirmBody,a.token,cookies)]);
  assert.deepEqual(results.map(x=>x.status).sort((x,y)=>x-y),[200,403],'exact one confirmation winner');
  assert.deepEqual(await results.find(x=>x.status===200).json(),{status:'linked'});
  assert.deepEqual(fixture.links.get(fixture.centralSubject),{issuer:'https://xlnejhkwbflismfijwqx.supabase.co/auth/v1',subject:a.subject});
  assert.equal(fixture.calls.link,1);assert.ok(fixture.calls.centralVerify>=2&&fixture.calls.nativeVerify>=1);
  // Native session replacement with same user is not the proven original session.
  const mismatched=await toConfirmation(await start());
  assert.equal((await post('/confirm',confirmBody,fixture.nativeToken(fixture.ownerA).token,mismatched.cookies)).status,403);
  assert.equal((await post('/confirm',confirmBody,a.token,mismatched.cookies)).status,403,'failed proof consumed locally');
  // A differently owned title account cannot take over this central identity.
  const conflict=await toConfirmation(await start(linkBody,b.token));
  const conflictResponse=await post('/confirm',confirmBody,b.token,conflict.cookies);assert.equal(conflictResponse.status,409);
  assert.deepEqual(await conflictResponse.json(),{status:'conflict'});
  assert.equal(fixture.links.get(fixture.centralSubject).subject,a.subject);
  // Consent denial is not linking, even if caller tries final confirmation later.
  const declined=await toConfirmation(await start());
  const linkCalls=fixture.calls.link;
  assert.equal((await post('/confirm',{accept:false,consentVersion:LINK_CONSENT_VERSION},a.token,declined.cookies)).status,403);
  assert.equal((await post('/confirm',confirmBody,a.token,declined.cookies)).status,403);
  assert.equal(fixture.calls.link,linkCalls);
  // Existing linked identity is not authorization to title-native data.
  const linked=await start({operation:'sign-in'},null);
  r=await callback(fixture.issueCode(linked.auth),linked.flow);assert.equal(location(r),TITLE_PATH+'/return/unavailable');
  assert.ok(r.headers.getSetCookie().every(c=>c.includes('Max-Age=0')));
  assert.ok(!location(r).includes(a.subject));
  const returnResponse=await http(location(r));assert.match(await returnResponse.text(),/Shared sign-in is not available yet/);
  assert.equal((await http('/api/private-league/campaigns')).status,404,'this staged flow has no title state API');
  // A native full re-auth requirement is not weakened by central token refresh.
  const staleCentral=await start(),staleCode=fixture.issueCode(staleCentral.auth,{old:true});
  assert.equal(location(await callback(staleCode,staleCentral.flow)),TITLE_PATH+'/return/denied');
  assert.deepEqual(await nativeRows(),originalData,'title account and career unchanged after all link operations');
  browser=await chromium.launch({headless:true});
  for(const [width,height,mobile] of [[1280,720,false],[844,390,true],[390,844,true]]){
   const context=await browser.newContext({viewport:{width,height},isMobile:mobile,hasTouch:mobile});
   try{
    const page=await context.newPage();await page.goto(localOrigin+'/fixture');
    await page.evaluate(token=>{window.fixtureNativeToken=token;},fixture.nativeToken(fixture.ownerA).token);
    assert.equal(await page.locator('#signin').isDisabled(),true,'no public/native sign-in claim');
    const opened=context.waitForEvent('page');await page.locator('#begin').click();
    const popup=await opened;await popup.waitForURL('**/api/auth/rookie-quest/return/confirm',{timeout:20000});
    assert.equal(new URL(popup.url()).search,'');assert.match(await popup.locator('h1').textContent(),/Confirmation required/);
    assert.equal(page.url(),localOrigin+'/fixture','original native session tab was not navigated');
    const cookiesInBrowser=await context.cookies();
    const flow=cookiesInBrowser.find(c=>c.name===FLOW_COOKIE),confirm=cookiesInBrowser.find(c=>c.name===CONFIRM_COOKIE);
    assert.ok(flow?.httpOnly&&flow.secure&&flow.sameSite==='Lax');assert.ok(confirm?.httpOnly&&confirm.secure&&confirm.sameSite==='Strict');
    assert.deepEqual(await page.evaluate(()=>({local:localStorage.length,session:sessionStorage.length,visible:document.cookie})),{local:0,session:0,visible:''});
    await popup.close();
    await page.locator('#confirm').click();await page.waitForFunction(()=>document.querySelector('#status').textContent==='already-linked');
    assert.deepEqual(await page.evaluate(()=>({local:localStorage.length,session:sessionStorage.length})),{local:0,session:0});
    assert.equal((await context.cookies()).some(c=>[FLOW_COOKIE,CONFIRM_COOKIE].includes(c.name)),false);
    const fits=await page.evaluate(()=>({x:document.scrollingElement.scrollWidth<=innerWidth+1,y:document.scrollingElement.scrollHeight<=innerHeight+1,
      targets:[...document.querySelectorAll('button')].every(b=>b.getBoundingClientRect().height>=44)}));
    assert.deepEqual(fits,{x:true,y:true,targets:true},width+'x'+height+' staged account panel');
    console.log('PASS Chromium '+width+'x'+height+' title popup return/confirm, cookies, storage and single-screen controls');
   }finally{await context.close();}
  }
  assert.deepEqual(await nativeRows(),originalData);
  console.log('PASS real PG17 title attempts, scoped ACL, process reassembly, actual HTTP PKCE/native proof/central mock exchange, one-use concurrent confirmation, wrong browser and native session, conflict, no title session, Chromium desktop/landscape/portrait popup return with HttpOnly cookies and no browser storage.');
 }finally{if(browser)await browser.close();if(server)await close(server);if(fixture)await fixture.close();if(title)await title.end();await admin.end();}
});
