import assert from 'node:assert/strict';
import {after,test} from 'node:test';
import {createServer} from 'vite';
import {randomUUID,randomBytes,createHash} from 'node:crypto';
import {parsePublicBetaConfig} from '../public-beta/hostConfig.mjs';
import {createHardwoodPublicBetaIdentityVerifier,createHardwoodBetaIdentityVerifier} from '../server/sharedLeagueBetaRuntime.mjs';
import {campaignJourney} from './public-beta/account-journey.mjs';

const vite=await createServer({configFile:false,appType:'custom',optimizeDeps:{noDiscovery:true,include:[]},server:{middlewareMode:true,watch:null,ws:false}});
after(()=>vite.close());
const {createPublicAccountAuth,readCallback,validPublicBetaConfig}=await vite.ssrLoadModule('/public-beta/accountAuth.ts');
const {createSharedLeagueClient}=await vite.ssrLoadModule('/src/game/sharedLeagueClient.ts');
const {createTrialSession}=await vite.ssrLoadModule('/private-trial/trialAuth.ts');
const engine=await vite.ssrLoadModule('/src/game/sharedLeagueWorld.ts');
const ref='abcdefghijklmnopqrst',url='https://'+ref+'.supabase.co',key='sb_publishable_'+ 'a'.repeat(35),origin='https://public-beta.invalid';
const env={HC_PUBLIC_BETA_ENABLED:'1',HC_PUBLIC_BETA_ORIGIN:origin,HC_PUBLIC_BETA_PROJECT_REF:ref,HC_PUBLIC_BETA_EXPECTED_HARDWOOD_PROJECT_REF:ref,HC_PUBLIC_BETA_SCHEMA_VERIFIED:'1',HC_PUBLIC_BETA_PUBLISHABLE_KEY:key,HC_PUBLIC_BETA_AUTH_CONFIG_VERIFIED:'1',HC_PUBLIC_BETA_SCOPE:'owner-internal-v1',HC_PUBLIC_BETA_INTERNAL_PRIVACY_REVIEWED:'1',HC_PUBLIC_BETA_INTERNAL_EMAIL_DIGESTS:'a'.repeat(64)+','+'b'.repeat(64),HC_PUBLIC_BETA_SUPPORT_EMAIL:'support@example.invalid',HC_PUBLIC_BETA_DB_TRANSPORT:'direct',HC_PUBLIC_BETA_DB_USER:'hardwood_public_beta_login',HC_PUBLIC_BETA_DB_PASSWORD:'synthetic-not-secret',HC_PUBLIC_BETA_DB_CA:'BEGIN CERTIFICATE synthetic'};
const json=(data,status=200)=>new Response(JSON.stringify(data),{status,headers:{'Content-Type':'application/json'}});
const password='synthetic-password-123',newPassword='synthetic-reset-456';
test('separate public project and explicit operator settings are required; disabled and admission-pause defaults',()=>{
 assert.deepEqual(parsePublicBetaConfig({HC_PRIVATE_TRIAL_ENABLED:'1'}),{enabled:false});
 const c=parsePublicBetaConfig(env);assert.ok(validPublicBetaConfig(c.publicConfig));assert.equal(c.publicConfig.admissionsOpen,false);assert.equal(c.writeMode,'readonly');
 assert.throws(()=>parsePublicBetaConfig({...env,HC_PUBLIC_BETA_PROJECT_REF:'bcdefghijklmnopqrstu'}));
 assert.throws(()=>parsePublicBetaConfig({...env,HC_PUBLIC_BETA_AUTH_CONFIG_VERIFIED:'0'}));
 assert.throws(()=>parsePublicBetaConfig({...env,HC_PUBLIC_BETA_WRITE_MODE:'live'}));
 assert.throws(()=>parsePublicBetaConfig({...env,HC_PUBLIC_BETA_WRITE_MODE:'safe'}));
 assert.equal(parsePublicBetaConfig({...env,HC_PUBLIC_BETA_WRITE_MODE:'safe',HC_PUBLIC_BETA_BACKUP_READY:'1',HC_PUBLIC_BETA_ADMISSIONS_OPEN:'1',HC_PUBLIC_BETA_ADMISSION_HOOK_VERIFIED:'1',HC_PUBLIC_BETA_INTERNAL_SLOTS_VERIFIED:'1'}).publicConfig.admissionsOpen,true);
 assert.throws(()=>parsePublicBetaConfig({...env,HC_PUBLIC_BETA_ADMISSIONS_OPEN:'1'}));
 assert.ok(!JSON.stringify(c.publicConfig).includes(env.HC_PUBLIC_BETA_DB_PASSWORD));
 assert.equal(c.publicConfig.privacyScope,'owner-internal-v1');
 assert.ok(!JSON.stringify(c.publicConfig).includes('a'.repeat(64)));
 for(const patch of [{HC_PUBLIC_BETA_SCOPE:'public'},{HC_PUBLIC_BETA_INTERNAL_PRIVACY_REVIEWED:'0'},{HC_PUBLIC_BETA_PRIVACY_REVIEWED:'1'},{HC_PUBLIC_BETA_INTERNAL_EMAIL_DIGESTS:'a'.repeat(64)},{HC_PUBLIC_BETA_INTERNAL_EMAIL_DIGESTS:'a'.repeat(64)+','+'a'.repeat(64)},{HC_PUBLIC_BETA_ADMISSIONS_OPEN:'1',HC_PUBLIC_BETA_ADMISSION_HOOK_VERIFIED:'1'}])assert.throws(()=>parsePublicBetaConfig({...env,...patch}));
});
test('only exact callback fragment and known types; no other origin, query, redirect, duplicate fields',()=>{
 const token='a'.repeat(64);assert.deepEqual(readCallback(origin+'/#type=email&token_hash='+token,origin),{kind:'email',tokenHash:token});
 for(const href of [origin+'/?next=https://evil.invalid#type=email&token_hash='+token,origin+'/#type=magiclink&token_hash='+token,origin+'/#type=email&token_hash='+token+'&type=recovery',origin+'/foo#type=email&token_hash='+token,'https://evil.invalid/#type=email&token_hash='+token,origin+'/#type=email&token_hash='+token+'&next=evil'])assert.equal(readCallback(href,origin),null);
});
/** Real Supabase JS transport, synthetic local provider only. Do not claim SMTP/Auth integration. */
test('two SDK accounts sign up, verify, admit, recover and reconnect real campaign engine; no local trust', {timeout:120000},async()=>{
 const people=new Map(),issued=new Map(),mail=new Map(),tokens=new Map();let counter=0;
 const pub=u=>({id:u.id,email:u.email,is_anonymous:false,email_confirmed_at:u.confirmed?'2026-12-25T00:00:00Z':null,app_metadata:u.approved?{hardwood_beta_admission:'approved-adult-v1'}:{provider:'email'},user_metadata:{hardwood_beta_admission:'approved-adult-v1'},aud:'authenticated',role:'authenticated',created_at:'2026-12-25T00:00:00Z'});
 function session(u){const encode=o=>Buffer.from(JSON.stringify(o)).toString('base64url'),access_token=encode({alg:'HS256',typ:'JWT'})+'.'+encode({sub:u.id,exp:Math.floor(Date.now()/1000)+3600,iat:Math.floor(Date.now()/1000),aud:'authenticated',nonce:++counter})+'.'+randomBytes(32).toString('base64url');tokens.set(access_token,u);return {access_token,refresh_token:'synthetic-refresh-'+counter,token_type:'bearer',expires_in:3600,user:pub(u)}}
 const mailFor=(u,type)=>{const tokenHash=randomBytes(32).toString('hex');issued.set(tokenHash,{u,type});mail.set(u.email+':'+type,{kind:type,tokenHash})};
 const fetchImpl=async(input,init={})=>{const r=new Request(input,init),p=new URL(r.url),token=r.headers.get('authorization')?.replace(/^Bearer /,''),u=tokens.get(token),body=r.method==='POST'||r.method==='PUT'?await r.json().catch(()=>({})):{};
  if(p.pathname.endsWith('/signup')){if(people.has(body.email))return json({message:'generic'},400);const person={id:randomUUID(),email:body.email,password:body.password,confirmed:false,approved:false};people.set(person.email,person);mailFor(person,'email');return json(pub(person));}
  if(p.pathname.endsWith('/verify')){const row=issued.get(body.token_hash);if(!row||row.type!==body.type)return json({message:'expired'},400);issued.delete(body.token_hash);if(row.type==='email')row.u.confirmed=true;return json(session(row.u));}
  if(p.pathname.endsWith('/token')){const person=people.get(body.email);return person?.confirmed&&person.password===body.password?json(session(person)):json({message:'invalid'},400)}
  if(p.pathname.endsWith('/recover')){const person=people.get(body.email);if(person)mailFor(person,'recovery');return json({});}
  if(p.pathname.endsWith('/resend')){const person=people.get(body.email);if(person&&!person.confirmed)mailFor(person,'email');return json({});}
  if(p.pathname.endsWith('/user')){if(!u)return json({message:'invalid'},401);if(r.method==='PUT'&&body.password)u.password=body.password;return json(pub(u));}
  if(p.pathname.endsWith('/logout')){if(p.searchParams.get('scope')==='global'&&u)for(const [t,v] of tokens)if(v===u)tokens.delete(t);else{};tokens.delete(token);return new Response(null,{status:204});}
  throw Error('Unexpected synthetic route');
 };
 const emails=['alpha@example.invalid','beta@example.invalid'],digest=e=>createHash('sha256').update(e).digest('hex');
 const scoped={projectRef:ref,projectUrl:url,publishableKey:key,authorization:'verified-approved-invite-v1',authorizationScope:'owner-internal-v1',internalEmailDigests:emails.map(digest),fetchImpl};
 const make=()=>createPublicAccountAuth(url,key,origin,fetchImpl),verify=createHardwoodPublicBetaIdentityVerifier(scoped);
 const a=make(),b=make();
 await a.register('minor@example.invalid',password,false);assert.equal(people.size,0);
 await a.register(emails[0],password,true);await b.register(emails[1],password,true);
 assert.equal(await a.getToken(),null);assert.equal(await a.signIn(emails[0],password),false);
 // Different in-memory clients consume actual SDK email fragment verifier.
 const a2=make(),b2=make();
 assert.equal(await a2.confirm(mail.get(emails[0]+':email')),true);assert.equal(await b2.confirm(mail.get(emails[1]+':email')),true);
 assert.equal(await a2.confirm(mail.get(emails[0]+':email')),false);
 assert.equal(await a2.signIn(emails[0],password),true);assert.equal(await verify(await a2.getToken()),null,'editable user_metadata cannot admit');
 await a2.signOut();for(const p of people.values())p.approved=true;
 assert.equal(await a2.signIn(emails[0],password),true);assert.equal(await b2.signIn(emails[1],password),true);
 const hostToken=await a2.getToken(),friendToken=await b2.getToken(),ids=emails.map(e=>people.get(e).id);
 assert.equal((await verify(hostToken)).accountId,ids[0]);assert.equal((await verify(friendToken)).accountId,ids[1]);
 const narrowed=createHardwoodPublicBetaIdentityVerifier({...scoped,internalEmailDigests:[digest(emails[0]),digest('other@example.invalid')]});
 assert.equal(await narrowed(friendToken),null,'approved but not one of two internal addresses denied');
 assert.throws(()=>createHardwoodPublicBetaIdentityVerifier({...scoped,internalEmailDigests:[digest(emails[0])] }));
 assert.equal(await createHardwoodBetaIdentityVerifier({projectRef:ref,projectUrl:url,publishableKey:key,allowedAccountIds:[ids[0]],fetchImpl})(friendToken),null,'private allowlist unchanged');
 const s=createTrialSession(a2,async(path,init)=>await verify(init.headers.Authorization.replace('Bearer ',''))?json({campaigns:[],nextCursor:null}):json({},401));
 const off=a2.onSignedOut(()=>s.invalidate());assert.equal(await s.signIn(emails[0],password),true);const token=await a2.getToken();off();
 await campaignJourney({engine,verify,identities:ids,tokens:[token,friendToken],clientFor:(t,request)=>createSharedLeagueClient({getToken:async()=>t,fetchImpl:(p,i)=>request(t,p,i.body?JSON.parse(i.body):undefined)}),logoutAndReconnect:async()=>{
  await b2.signOut();await b.requestReset(emails[1]);const recovery=make();
  assert.equal(await recovery.beginRecovery(mail.get(emails[1]+':recovery')),true);
  assert.equal(await recovery.getToken(),null);assert.equal(await recovery.changePassword(newPassword,newPassword),true);
  assert.equal(await recovery.getToken(),null);assert.equal(await b2.signIn(emails[1],password),false);
  assert.equal(await b2.signIn(emails[1],newPassword),true);return b2.getToken();
 }});
 await a2.signOut();await b2.signOut();
});

test('public host serves only separately projected configuration and no token-bearing query, private paths or writes by default',async()=>{
 const {createPrivateTrialHost}=await import('../private-trial/hostCore.mjs');
 const {mkdtempSync,mkdirSync,writeFileSync,rmSync}=await import('node:fs');
 const {join}=await import('node:path');const {tmpdir}=await import('node:os');const {request}=await import('node:http');
 const c=parsePublicBetaConfig(env),dir=mkdtempSync(join(tmpdir(),'hc-public-host-'));mkdirSync(join(dir,'public-beta'));writeFileSync(join(dir,'public-beta/index.html'),'<h1>Account beta</h1>');
 let dispatched=0;const service={async handle(){dispatched++;return json({campaigns:[],nextCursor:null})}};
 const server=createPrivateTrialHost({origin:c.origin,publicBeta:true,publicConfig:{...c.publicConfig,privateCredential:'never-project'},uiDir:dir,service});
 await new Promise(ok=>server.listen(0,'127.0.0.1',ok));const port=server.address().port;
 const req=(path,method='GET')=>new Promise((ok,fail)=>{const r=request({host:'127.0.0.1',port,path,method,headers:{Host:new URL(c.origin).host,Origin:c.origin}},res=>{const chunks=[];res.on('data',b=>chunks.push(b));res.on('end',()=>ok({status:res.statusCode,text:Buffer.concat(chunks).toString(),headers:res.headers}))});r.on('error',fail);r.end()});
 try{
  const config=await req('/public-beta-config.json');assert.equal(config.status,200);assert.deepEqual(JSON.parse(config.text),c.publicConfig);
  assert.equal((await req('/')).status,200);assert.equal((await req('/private-trial-config.json')).status,404);
  assert.equal((await req('/?token_hash=synthetic')).status,404);assert.equal((await req('/.env')).status,404);
  assert.equal((await req('/api/private-league/worlds','POST')).status,503);assert.equal(dispatched,0);
  assert.match(config.headers['referrer-policy'],/^no-referrer$/);assert.match(config.headers['content-security-policy'],/frame-ancestors 'none'/);
 }finally{server.closeAllConnections();await new Promise(ok=>server.close(ok));rmSync(dir,{force:true,recursive:true})}
});

test('public namespace maps only authored SQL names, never parameter values; missing catalog objects or forbidden grants fail closed',async()=>{
 const {scopePublicLeaguePool,verifyPublicLeagueIsolation}=await import('../server/publicLeagueNamespace.mjs');
 const calls=[];const raw={async connect(){return {query:async(sql,params)=>{calls.push({sql,params});return {rows:[{login:'hardwood_public_beta_test',private_schema:false,relation_count:6,role_count:7,forbidden_data:false,forbidden_roles:false}]}},release(){}}}};
 const c=await scopePublicLeaguePool(raw).connect();
 const params=['hardwood_private','hardwood_shared_server'];await c.query('SELECT * FROM hardwood_private.worlds WHERE id=$1',params);c.release();
 assert.equal(calls[0].sql,'SELECT * FROM hardwood_public_beta.worlds WHERE id=$1');assert.deepEqual(calls[0].params,params);
 assert.equal(await verifyPublicLeagueIsolation(raw,'hardwood_public_beta_test'),true);
 assert.match(calls[1].sql,/pg_catalog.pg_class/);assert.doesNotMatch(calls[1].sql,/has_any_column_privilege\([^)]*hardwood_private/);
 for(const bad of [{relation_count:5},{role_count:6},{forbidden_data:true},{forbidden_roles:true},{private_schema:true}]){
  const fake={async connect(){return {async query(){return{rows:[{login:'hardwood_public_beta_test',private_schema:false,relation_count:6,role_count:7,forbidden_data:false,forbidden_roles:false,...bad}]}},release(){}}}};
  await assert.rejects(verifyPublicLeagueIsolation(fake,'hardwood_public_beta_test'),/Isolated public role verification failed/);
 }
});
