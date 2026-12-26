import test from 'node:test';
import assert from 'node:assert/strict';
import {randomBytes,randomUUID,createHmac,createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {createHardwoodRookieQuestHandler,TITLE_ORIGIN,TITLE_PATH} from '../server/rookieQuestTitle/titleHttp.mjs';
import {createTitleSessionCipher} from '../server/rookieQuestTitle/titleSessionStore.mjs';
import {createTitleAttemptCipher,validTitleAttempt} from '../server/rookieQuestTitle/titleAttemptCipher.mjs';
import {createTitleBackchannel,CENTRAL_BACKCHANNEL} from '../server/rookieQuestTitle/titleBackchannel.mjs';
import {signTitleBackchannelRequest} from '../server/rookieQuestTitle/backchannelSigner.mjs';
import {createIsolatedHardwoodTitleAssembly} from '../server/rookieQuestTitle/isolatedAssembly.mjs';
import {TITLE_OIDC_STAGE,HARDWOOD_ISSUER} from '../server/rookieQuestTitle/titleOidcClient.mjs';
import hardOff from '../api/auth/rookie-quest/[...route].js';
const token=()=>randomBytes(32).toString('base64url');
const hash=v=>createHash('sha256').update(v).digest('hex');
test('canonical deployment stays hard-off regardless of environment and no game imports the isolated controller',async()=>{
 const request=new Request(TITLE_ORIGIN+TITLE_PATH+'/callback?state='+token());
 const disabled=createHardwoodRookieQuestHandler({mode:TITLE_OIDC_STAGE,flow:{begin(){throw Error('must not call');}}});
 assert.equal((await disabled(request)).status,404);
 assert.equal(createIsolatedHardwoodTitleAssembly({mode:TITLE_OIDC_STAGE,enabled:true,scope:'public'}),null);
 const response={headers:{},setHeader(k,v){this.headers[k]=v;},end(x){this.payload=x;}};
 hardOff({query:{code:'should-not-read'}},response);assert.equal(response.statusCode,404);assert.deepEqual(JSON.parse(response.payload),{status:'unavailable'});
 assert.equal(response.headers['Cache-Control'],'no-store');
 for(const path of ['src/App.tsx','public-beta/PublicBetaApp.tsx','public-beta/main.tsx','private-trial/PrivateTrialApp.tsx','private-trial/main.tsx']){
  assert.doesNotMatch(readFileSync(new URL('../'+path,import.meta.url),'utf8'),/rookieQuestTitle|rookie-quest-title-link|\/api\/auth\/rookie-quest/);
 }
});
test('attempt encryption binds exact digest, browser, kind, metadata; token fields not persisted',()=>{
 const active='v1',key=randomBytes(32).toString('base64'),cipher=createTitleAttemptCipher({activeKeyId:active,keys:{v1:key}});
 const now=Date.now(),digest=hash(token()),binding=hash(token());
 const row={kind:'oauth',operation:'sign-in',binding,nonce:token(),verifier:token(),createdAt:now,expiresAt:now+300000};
 const meta={digest,binding,kind:row.kind,createdAt:row.createdAt,expiresAt:row.expiresAt};
 assert.equal(validTitleAttempt(digest,row),true);
 const sealed=cipher.seal(digest,row);assert.deepEqual(cipher.open(sealed,meta),row);
 assert.ok(!sealed.toString('utf8').includes(row.verifier)&&!sealed.toString('utf8').includes(row.nonce));
 for(const changed of [{digest:hash(token())},{binding:hash(token())},{kind:'confirm'},{expiresAt:now+200000}])assert.equal(cipher.open(sealed,{...meta,...changed}),null);
 const tamper=Buffer.from(sealed);tamper[tamper.length-1]^=1;assert.equal(cipher.open(tamper,meta),null);
 assert.throws(()=>cipher.seal(digest,{...row,accessToken:token()}));
 const rotated=createTitleAttemptCipher({activeKeyId:'v2',keys:{v1:key,v2:randomBytes(32).toString('base64')}});
 assert.deepEqual(rotated.open(sealed,meta),row);
 const confirm={kind:'confirm',backchannelReceipt:token(),transactionDigest:hash(token()),native:{issuer:HARDWOOD_ISSUER,subject:randomUUID(),sessionId:randomUUID(),authAt:now,expiresAt:now+300000},binding,createdAt:now,expiresAt:now+120000};
 assert.equal(validTitleAttempt(digest,confirm),true);assert.equal(validTitleAttempt(digest,{...confirm,nativeAccessToken:token()}),false);
});
test('title backchannel signs exact body, requires confirmed canonical HTTPS, validates response and never trusts caller URLs',async()=>{
 const key=randomBytes(32).toString('base64'),now=Date.now(),body={action:'stage-central',operation:'link',transactionDigest:hash(token()),proof:{idToken:'synthetic',accessToken:'synthetic',nonce:token(),createdAt:now}};
 const signed=signTitleBackchannelRequest({sharedKey:key,body,clock:()=>now,nonce:token()});
 assert.equal(signed.path,'/api/account-backchannel');assert.equal(signed.body,JSON.stringify(body));
 const expected=createHmac('sha256',Buffer.from(key,'base64')).update(JSON.stringify(['rq-hardwood-backchannel-v1','POST',signed.path,signed.headers['x-rq-timestamp'],signed.headers['x-rq-nonce'],hash(signed.body)])).digest('hex');
 assert.equal(signed.headers['x-rq-signature'],expected);
 const args={mode:TITLE_OIDC_STAGE,target:CENTRAL_BACKCHANNEL,transportConfirmed:true,sharedKey:key,clock:()=>now};
 assert.equal(createTitleBackchannel({...args,target:'https://evil.invalid/api/account-backchannel'}),null);
 assert.equal(createTitleBackchannel({...args,transportConfirmed:false}),null);
 let captured;
 const receipt=token();
 const transport=createTitleBackchannel({...args,fetchImpl:async(url,options)=>{captured={url,options};return new Response(JSON.stringify({status:'confirm-link',receipt}),{status:200,headers:{'content-type':'application/json'}})}});
 assert.deepEqual(await transport(body),{status:'confirm-link',receipt});
 assert.equal(captured.url,CENTRAL_BACKCHANNEL);assert.equal(captured.options.redirect,'error');assert.equal(captured.options.body,JSON.stringify(body));
 const wrong=createTitleBackchannel({...args,fetchImpl:async()=>new Response(JSON.stringify({status:'confirm-link',receipt,accessToken:'do-not-return'}),{headers:{'content-type':'application/json'}})});
 assert.deepEqual(await wrong(body),{status:'denied'});
});

test('central grant transport refuses wrong title subject, overlong/expired lease, and extra response fields',async()=>{
 const now=Date.now(),subject=randomUUID(),grant=token();
 const args={mode:TITLE_OIDC_STAGE,target:CENTRAL_BACKCHANNEL,transportConfirmed:true,sharedKey:randomBytes(32).toString('base64'),clock:()=>now};
 const body={action:'introspect-title-grant',grant,nativeSubject:subject};
 const identity={issuer:HARDWOOD_ISSUER,subject};
 const response=v=>new Response(JSON.stringify(v),{headers:{'content-type':'application/json'}});
 const inspect=value=>createTitleBackchannel({...args,fetchImpl:async()=>response(value)})(body);
 assert.deepEqual(await inspect({status:'active',leaseExpiresAt:now+30000,titleIdentity:identity}),{status:'active',leaseExpiresAt:now+30000,titleIdentity:identity});
 for(const v of [
   {status:'active',leaseExpiresAt:now+30001,titleIdentity:identity},
   {status:'active',leaseExpiresAt:now,titleIdentity:identity},
   {status:'active',leaseExpiresAt:now+1000,titleIdentity:{...identity,subject:randomUUID()}},
   {status:'active',leaseExpiresAt:now+1000,titleIdentity:identity,accessToken:'forbidden'}
 ])assert.deepEqual(await inspect(v),{status:'denied'});
});

test('opaque title app-session grant encryption authenticates subject, admission generation, lifetime and cookie digest',()=>{
 const key=randomBytes(32).toString('base64'),cipher=createTitleSessionCipher({activeKeyId:'app',keys:{app:key}});
 const now=Date.now(),meta={digest:hash(token()),subject:randomUUID(),generation:7,createdAt:now,expiresAt:now+300000},grant=token();
 const sealed=cipher.seal(meta,grant);assert.equal(cipher.open(sealed,meta),grant);assert.ok(!sealed.toString('utf8').includes(grant));
 for(const patch of [{subject:randomUUID()},{generation:8},{digest:hash(token())},{expiresAt:now+200000}])assert.equal(cipher.open(sealed,{...meta,...patch}),null);
 const damaged=Buffer.from(sealed);damaged[damaged.length-1]^=1;assert.equal(cipher.open(damaged,meta),null);
 assert.throws(()=>cipher.seal(meta,'not-an-opaque-grant'));
 const rotated=createTitleSessionCipher({activeKeyId:'next',keys:{app:key,next:randomBytes(32).toString('base64')}});
 assert.equal(rotated.open(sealed,meta),grant);
});
