/** Disposable real Supabase Auth, Mailpit and PostgreSQL test. Never contacts a hosted project. */
import assert from 'node:assert/strict';
import {test} from 'node:test';
import {randomUUID,createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {createClient} from '@supabase/supabase-js';
import {createServer} from 'vite';
import {createHardwoodPublicBetaIdentityVerifier,createHardwoodBetaIdentityVerifier,createPrivateSharedLeagueRuntime} from '../../server/sharedLeagueBetaRuntime.mjs';
import {createPrivateLeagueProvisioner} from '../../server/sharedLeagueProvisioner.mjs';
import {scopePublicLeaguePool,verifyPublicLeagueIsolation} from '../../server/publicLeagueNamespace.mjs';
import {makeUntimedTrialEngine} from '../../private-trial/hostCore.mjs';
import {pathToFileURL} from 'node:url';
const enabled=process.env.HC_PUBLIC_AUTH_NATIVE_QA==='1';
const local='http://127.0.0.1:54321', origin='http://127.0.0.1:4180',mail='http://127.0.0.1:54324';
const ref='abcdefghijklmnopqrst',serverUrl='https://'+ref+'.supabase.co';
const sql=name=>readFileSync(new URL('../../db/hardwood/'+name,import.meta.url),'utf8');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
async function linkFor(email,kind){
 for(let i=0;i<30;i++){
  const response=await fetch(mail+'/api/v1/messages');
  if(response.ok){
   const data=await response.json();const subject=kind==='email'?'Verify your Hardwood Champions account':'Reset your Hardwood Champions password';
   const item=(data.messages??[]).find(m=>m.Subject===subject&&m.To?.some(t=>t.Address===email));
   if(item?.ID){const message=await fetch(mail+'/view/'+encodeURIComponent(item.ID)+'.html');if(message.ok){
    const body=await message.text();const match=body.match(/href="([^"]*#type=(?:email|recovery)(?:&amp;|&)token_hash=[A-Za-z0-9_-]+)"/);
    if(match){const link=match[1].replaceAll('&amp;','&');if(link.includes('type='+kind))return link;}
   }}
  }
  await sleep(1000);
 }
 throw Error('Expected disposable Auth mail did not arrive');
}
test('actual disposable Supabase verifies two emails, resets across devices, admits accounts, then native DB Ready/reconnect', {skip:!enabled,timeout:240000},async()=>{
 const anon=process.env.HC_QA_ANON,adminKey=process.env.HC_QA_SERVICE,pgModule=process.env.HC_QA_PG_MODULE;
 // Fixed loopback endpoints, never accept supplied hosted URLs or any production DB credentials.
 assert.ok(anon&&adminKey&&pgModule&&pgModule.startsWith('/'));assert.equal(process.env.HC_QA_URL,local);
 const {default:pg}=await import(pathToFileURL(pgModule).href);
 const adminAuth=createClient(local,adminKey,{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}});
 const admin=new pg.Pool({host:'127.0.0.1',port:54322,user:'postgres',password:'postgres',database:'postgres',ssl:false,max:2});
 let runtimePool,provisionPool;
 const vite=await createServer({configFile:false,appType:'custom',optimizeDeps:{noDiscovery:true,include:[]},server:{middlewareMode:true,watch:null,ws:false}});
 try{
  const {createPublicAccountAuth,readCallback}=await vite.ssrLoadModule('/public-beta/accountAuth.ts');
  const {createSharedLeagueClient}=await vite.ssrLoadModule('/src/game/sharedLeagueClient.ts');
  const engine=await vite.ssrLoadModule('/src/game/sharedLeagueWorld.ts');
  const safe=makeUntimedTrialEngine(engine,'safe');
  const make=()=>createPublicAccountAuth(local,anon,origin),a=make(),b=make(),aOtherDevice=make(),bOtherDevice=make();
  const emails=['hc-alpha@example.com','hc-beta@example.com'],pw='Local-QA-Test!2345',newPw='Local-QA-New!6789';
  // Native project-wide preapproval hook is installed only in disposable Auth.
  const hook=await admin.query("SELECT to_regprocedure('hardwood_public_admissions.before_user_created(jsonb)') AS fn");
  assert.ok(hook.rows[0].fn);
  await admin.query("INSERT INTO hardwood_public_admissions.slots(slot,email_digest,expires_at,active) VALUES (1,encode(sha256(convert_to($1,'UTF8')),'hex'),now()+interval '1 day',true),(2,encode(sha256(convert_to($2,'UTF8')),'hex'),now()+interval '1 day',true)",emails);
  await a.register('not-approved@example.com',pw,true);
  const rejected=await adminAuth.auth.admin.listUsers();assert.ok(!rejected.data.users.some(u=>u.email==='not-approved@example.com'));
  await a.register(emails[0],pw,true);await b.register(emails[1],pw,true);
  assert.equal(await a.signIn(emails[0],pw),false,'unconfirmed account cannot log in');
  const links=await Promise.all(emails.map(e=>linkFor(e,'email')));
  const aLink=readCallback(links[0],origin),bLink=readCallback(links[1],origin);assert.ok(aLink&&bLink);
  assert.equal(await aOtherDevice.confirm(aLink),true);assert.equal(await bOtherDevice.confirm(bLink),true);
  assert.equal(await aOtherDevice.confirm(aLink),false,'verification link one use');
  assert.equal(await aOtherDevice.signIn(emails[0],pw),true);assert.equal(await bOtherDevice.signIn(emails[1],pw),true);
  // This fetch rewrite exists only in this CI test. Production verifier is pinned to its own HTTPS project.
  const auth={projectRef:ref,projectUrl:serverUrl,publishableKey:'sb_publishable_synthetic_local_test_key_only_123',authorization:'verified-approved-invite-v1',authorizationScope:'owner-internal-v1',internalEmailDigests:emails.map(email=>createHash('sha256').update(email).digest('hex')),fetchImpl:async(input,init)=>{
    const req=new Request(input,init),u=new URL(req.url);assert.equal(u.origin,serverUrl);assert.equal(u.pathname,'/auth/v1/user');
    const headers=new Headers(req.headers);headers.set('apikey',anon);
    return fetch(local+u.pathname,{method:req.method,headers,signal:req.signal});
  }};
  const verify=createHardwoodPublicBetaIdentityVerifier(auth);
  const [ta,tb]=await Promise.all([aOtherDevice.getToken(),bOtherDevice.getToken()]);
  assert.equal(await verify(ta),null);assert.equal(await verify(tb),null);
  const {data:listed,error}=await adminAuth.auth.admin.listUsers();assert.ok(!error);
  const [host,friend]=emails.map(email=>listed.users.find(u=>u.email===email)?.id);assert.ok(host&&friend&&host!==friend);
  for(const id of [host,friend]){const {error}=await adminAuth.auth.admin.updateUserById(id,{app_metadata:{hardwood_beta_admission:'approved-adult-v1'}});assert.ok(!error)}
  assert.equal((await verify(ta)).accountId,host);assert.equal((await verify(tb)).accountId,friend);
  const narrowed=createHardwoodPublicBetaIdentityVerifier({...auth,internalEmailDigests:[auth.internalEmailDigests[0],createHash('sha256').update('other@example.com').digest('hex')]});
  assert.equal(await narrowed(tb),null,'real verified approved account outside two internal addresses denied');
  const privateVerify=createHardwoodBetaIdentityVerifier({...auth,authorization:undefined,allowedAccountIds:[randomUUID()]});assert.equal(await privateVerify(ta),null);assert.equal(await privateVerify(tb),null);
  // Actual Auth identities + isolated native private tables, not synthetic auth.users rows.
  const check=await admin.query("SELECT to_regnamespace('hardwood_private') AS private_schema,to_regnamespace('auth') AS auth_schema");assert.equal(check.rows[0].private_schema,null);assert.equal(check.rows[0].auth_schema,'auth');
  await admin.query(sql('account-foundation.sql'));await admin.query(sql('shared-league-server-role.sql'));await admin.query(sql('shared-league-provisioner-role.sql'));await admin.query(sql('public-beta-isolated-schema.sql'));
  await admin.query("CREATE ROLE hardwood_public_beta_runtime LOGIN PASSWORD 'runtime-test-only' NOSUPERUSER NOBYPASSRLS; GRANT hardwood_public_server TO hardwood_public_beta_runtime; CREATE ROLE hardwood_public_beta_provision LOGIN PASSWORD 'provision-test-only' NOSUPERUSER NOBYPASSRLS; GRANT hardwood_public_provisioner TO hardwood_public_beta_provision;");
  runtimePool=new pg.Pool({host:'127.0.0.1',port:54322,user:'hardwood_public_beta_runtime',password:'runtime-test-only',database:'postgres',ssl:false,max:3});
  provisionPool=new pg.Pool({host:'127.0.0.1',port:54322,user:'hardwood_public_beta_provision',password:'provision-test-only',database:'postgres',ssl:false,max:2});
  assert.equal(await verifyPublicLeagueIsolation(runtimePool,'hardwood_public_beta_runtime'),true);
  // Detect privileges even if the DB login cannot resolve the forbidden schema's names.
  await admin.query('GRANT SELECT ON hardwood_private.memberships TO hardwood_public_beta_runtime');
  await assert.rejects(verifyPublicLeagueIsolation(runtimePool,'hardwood_public_beta_runtime'),/Isolated public role verification failed/);
  await admin.query('REVOKE SELECT ON hardwood_private.memberships FROM hardwood_public_beta_runtime');
  await admin.query('GRANT USAGE ON SCHEMA hardwood_private TO hardwood_public_beta_runtime');
  await assert.rejects(verifyPublicLeagueIsolation(runtimePool,'hardwood_public_beta_runtime'),/Isolated public role verification failed/);
  await admin.query('REVOKE USAGE ON SCHEMA hardwood_private FROM hardwood_public_beta_runtime');
  assert.equal(await verifyPublicLeagueIsolation(runtimePool,'hardwood_public_beta_runtime'),true);

  await assert.rejects(runtimePool.query('SELECT snapshot FROM hardwood_private.worlds'),/permission denied/);
  await assert.rejects(runtimePool.query('SELECT payload FROM public.hc_career_checkpoints'),/permission denied/);
  await admin.query("CREATE ROLE hardwood_privateqa_runtime LOGIN PASSWORD 'private-test-only' NOSUPERUSER NOBYPASSRLS; GRANT hardwood_shared_server TO hardwood_privateqa_runtime");
  const privatePool=new pg.Pool({host:'127.0.0.1',port:54322,user:'hardwood_privateqa_runtime',password:'private-test-only',database:'postgres',ssl:false,max:1});
  try{await assert.rejects(privatePool.query('SELECT snapshot FROM hardwood_public_beta.worlds'),/permission denied/)}finally{await privatePool.end()}
  const provision=createPrivateLeagueProvisioner({enabled:true,pool:scopePublicLeaguePool(provisionPool),newSharedWorld:engine.newSharedWorld,allowedAccountIds:[host]});
  const worldId=randomUUID(),other=randomUUID();
  await provision({worldId,hostId:host,seed:13,leagues:['BSBL']});await provision({worldId:other,hostId:host,seed:14,leagues:['BSBL']});
  const deps={enabled:true,auth,pool:scopePublicLeaguePool(runtimePool),applyCommand:safe.applyCommand,projectWorld:safe.projectWorld,now:()=>100000};
  let handler=createPrivateSharedLeagueRuntime(deps);
  const fetchImpl=(path,init)=>handler(new Request('https://beta.invalid'+path,init));
  const ca=createSharedLeagueClient({getToken:aOtherDevice.getToken,fetchImpl}),cb=createSharedLeagueClient({getToken:bOtherDevice.getToken,fetchImpl});
  assert.deepEqual((await ca.campaigns()).campaigns.map(c=>c.worldId).sort(),[worldId,other].sort());assert.deepEqual((await cb.campaigns()).campaigns,[]);
  assert.equal((await handler(new Request('https://beta.invalid/worlds/'+worldId,{headers:{Authorization:'Bearer forged'}}))).status,401);
  assert.equal((await handler(new Request('https://beta.invalid/worlds/'+worldId,{headers:{Authorization:'Bearer '+tb,'X-Account-Id':host}}))).status,400);
  await assert.rejects(cb.view(other),/World or invitation unavailable/);
  let view=await ca.view(worldId);const invite=await ca.issue(worldId,view.revision);view=await cb.redeem(worldId,invite.token);assert.equal(view.managers.length,2);
  const [home,away]=view.clubs;
  const action=async(c,command)=>{const v=await c.view(worldId);return c.action(worldId,c.newAction(v.revision,command))};
  await action(ca,{kind:'claim',clubId:home.id});await action(cb,{kind:'claim',clubId:away.id});
  await action(ca,{kind:'ready',ready:true});await action(cb,{kind:'ready',ready:true});
  view=await action(ca,{kind:'start'});const day=view.calendar.day;
  assert.equal((await action(ca,{kind:'day-ready',day,ready:true})).calendar.day,day);
  view=await action(cb,{kind:'day-ready',day,ready:true});assert.equal(view.calendar.day,day+1);
  await admin.query('UPDATE hardwood_public_admissions.slots SET active=false');
  await bOtherDevice.signOut();await b.requestReset(emails[1]);const reset=readCallback(await linkFor(emails[1],'recovery'),origin);assert.ok(reset);
  const unrelatedDevice=make();assert.equal(await unrelatedDevice.beginRecovery(reset),true);assert.equal(await unrelatedDevice.getToken(),null);
  assert.equal(await unrelatedDevice.changePassword(newPw,newPw),true);assert.equal(await unrelatedDevice.getToken(),null);
  assert.equal(await bOtherDevice.signIn(emails[1],pw),false);assert.equal(await bOtherDevice.signIn(emails[1],newPw),true);
  handler=createPrivateSharedLeagueRuntime(deps);
  assert.deepEqual(await cb.view(worldId),view);await assert.rejects(cb.view(other),/World or invitation unavailable/);
  // Admission revocation takes effect on the very next server request, without local JWT trust.
  const {error:revokeError}=await adminAuth.auth.admin.updateUserById(friend,{app_metadata:{hardwood_beta_admission:'withdrawn'}});assert.ok(!revokeError);
  await assert.rejects(cb.campaigns(),/Sign in required/);
  await aOtherDevice.signOut();await bOtherDevice.signOut();
  console.log('Actual isolated Public schema, Auth+Mailpit+PostgreSQL: two independent verification emails, cross-device reset, admission, invite redemption, Ready day, durable reconnect and revocation verified.');
 }finally{await vite.close();if(runtimePool)await runtimePool.end();if(provisionPool)await provisionPool.end();await admin.end()}
});
