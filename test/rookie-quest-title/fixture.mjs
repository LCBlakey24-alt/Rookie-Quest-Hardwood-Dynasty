/** Disposable loopback provider and central service fixture. No hosted
 * provider, email, central DB or real accounts are touched. Central proof and
 * HMAC validation run the exact central #40 service; its stores are mock maps
 * here (the central repository separately rehearsed their PG transaction store). */
import assert from 'node:assert/strict';
import {Buffer} from 'node:buffer';
import {createServer} from 'node:http';
import {once} from 'node:events';
import {generateKeyPairSync,sign,randomBytes,randomUUID,createHash} from 'node:crypto';
import {CENTRAL_ISSUER,HARDWOOD_ISSUER,HARDWOOD_CALLBACK,TITLE_OIDC_STAGE,createCentralOidcProofVerifier,pkce} from '../../server/rookieQuestTitle/titleOidcClient.mjs';
import {createHardwoodNativeOwnershipVerifier} from '../../server/rookieQuestTitle/titleNativeOwnership.mjs';
import {createCentralBackchannelService} from './centralServiceFixture.mjs';
import {createCentralTitleGrantService} from './centralGrantFixture.mjs';
import {parseBackchannelKeyring} from './centralKeyringFixture.mjs';
const random=()=>randomBytes(32).toString('base64url');
const b64=v=>Buffer.from(JSON.stringify(v)).toString('base64url');
const mode=TITLE_OIDC_STAGE;
const digest=v=>createHash('sha256').update(v).digest('hex');
export async function createLoopbackAccountFixture({withGrants=false}={}){
 const clientId=randomUUID(),clientSecret=randomBytes(24).toString('base64url'),sharedKey=randomBytes(32).toString('base64');
 const publishableKey='sb_publishable_'+randomBytes(24).toString('base64url');
 const {privateKey,publicKey}=generateKeyPairSync('rsa',{modulusLength:2048});
 const jwk={...publicKey.export({format:'jwk'}),kid:'fixture-rsa-v1',alg:'RS256',use:'sig'};
 const ownerA={id:randomUUID(),email:'owner-a@example.invalid'},ownerB={id:randomUUID(),email:'owner-b@example.invalid'},other={id:randomUUID(),email:'other@example.invalid'};
 const internalEmailDigests=[ownerA.email,ownerB.email].map(digest);
 const centralSubject=randomUUID(),centralSession=randomUUID();
 const jwt=claims=>{const part=b64({alg:'RS256',typ:'JWT',kid:jwk.kid})+'.'+b64(claims);return part+'.'+sign('sha256',Buffer.from(part),privateKey).toString('base64url');};
 const codes=new Map(),centralTokens=new Map(),nativeTokens=new Map(),links=new Map(),receipts=new Map();
 const nonces=new Set(),transactions=new Set(),proofs=new Set();
 const calls={exchange:0,backchannel:0,link:0,centralVerify:0,nativeVerify:0,grantIssue:0,introspect:0,revoke:0};
 const bindings=new Map(),grants=new Map(),liveCentralSessions=new Map();
 let lastGrant,keyApproved=true,introspectHook;
 let appOrigin;
 function nativeToken(owner=ownerA,{sessionId=randomUUID(),admitted=owner!==other,old=false}={}){
  const now=Math.floor(Date.now()/1000);
  const token=jwt({iss:HARDWOOD_ISSUER,sub:owner.id,aud:'authenticated',role:'authenticated',is_anonymous:false,session_id:sessionId,iat:now,exp:now+1800,amr:[{method:'password',timestamp:old?now-600:now}]});
  nativeTokens.set(token,{id:owner.id,email:owner.email,role:'authenticated',aud:'authenticated',is_anonymous:false,
   email_confirmed_at:new Date().toISOString(),created_at:new Date().toISOString(),
   app_metadata:admitted?{hardwood_beta_admission:'approved-adult-v1'}:{},user_metadata:{hardwood_beta_admission:'approved-adult-v1'}});
  return {token,sessionId,subject:owner.id};
 }
 function issueCode(authUrl,{subject=centralSubject,session=centralSession,old=false,bind=true}={}){
  const u=new URL(authUrl);assert.equal(u.origin+u.pathname,CENTRAL_ISSUER+'/oauth/authorize');
  assert.equal(u.searchParams.get('redirect_uri'),HARDWOOD_CALLBACK);assert.equal(u.searchParams.get('client_id'),clientId);
  assert.equal(u.searchParams.get('scope'),'openid');assert.equal(u.searchParams.get('response_type'),'code');
  assert.equal(u.searchParams.get('code_challenge_method'),'S256');
  const state=u.searchParams.get('state'),nonce=u.searchParams.get('nonce'),challenge=u.searchParams.get('code_challenge');
  assert.ok([state,nonce,challenge].every(v=>/^[A-Za-z0-9_-]{43}$/.test(v)));
  const code=random();codes.set(code,{nonce,challenge,subject,session,old});
  if(withGrants&&bind){
   const now=Date.now(),sessionDigest=digest(random());
   bindings.set(digest(state),{clientId,subject,sessionDigest,providerSessionId:session,expiresAt:now+300000});
   liveCentralSessions.set(sessionDigest,{subject,sessionId:session,expiresAt:now+300000,active:!old});
  }
  return {code,state};
 }
 const reserve=(transaction,proof)=>{
  if(transactions.has(transaction)||proofs.has(proof))return false;
  transactions.add(transaction);proofs.add(proof);return true;
 };
 const receiptStore={
  async claimNonce(nonce){if(nonces.has(nonce))return false;nonces.add(nonce);return true;},
  async reserveTransaction(transaction,proof){return reserve(transaction,proof);},
  async putVerification(row){if(!reserve(row.transactionDigest,row.proofDigest))return false;
   const now=Date.now();receipts.set(row.receiptDigest,{...row,createdAt:now,expiresAt:Math.min(now+120000,row.central.expiresAt,row.central.authAt+300000)});return true;},
  async claimVerification({receiptDigest,transactionDigest,nativeSubject,nativeSessionId,backchannelKeyDigest}){
   const row=receipts.get(receiptDigest);
   if(!row||row.transactionDigest!==transactionDigest||row.nativeSubject!==nativeSubject||row.nativeSessionId!==nativeSessionId||row.backchannelKeyDigest!==backchannelKeyDigest||row.expiresAt<=Date.now())return null;
   receipts.delete(receiptDigest);return row;
  },
 };
 const grantStore={
  async claimBinding({stateDigest,clientId:client,subject}){const b=bindings.get(stateDigest);if(!b||b.clientId!==client||b.subject!==subject||b.expiresAt<=Date.now())return null;bindings.delete(stateDigest);return b;},
  async createGrant({grantDigest,binding,nativeSubject,backchannelKeyDigest,expiresAt}){if(grants.has(grantDigest))return false;grants.set(grantDigest,{...binding,nativeSubject,backchannelKeyDigest,expiresAt});return true;},
  async readGrant({grantDigest,clientId:client,nativeSubject,backchannelKeyDigest}){const g=grants.get(grantDigest);return g&&g.clientId===client&&g.nativeSubject===nativeSubject&&g.backchannelKeyDigest===backchannelKeyDigest&&g.expiresAt>Date.now()?{...g}:null;},
  async revokeGrant(selector){const g=grants.get(selector.grantDigest);if(!g||g.clientId!==selector.clientId||g.nativeSubject!==selector.nativeSubject||g.backchannelKeyDigest!==selector.backchannelKeyDigest)return false;return grants.delete(selector.grantDigest);},
 };
 const linkStore={
  async findByCentral(id){return links.get(id)??null;},
  async link({central,native}){calls.link++;const old=links.get(central.subject);
   if(old)return old.issuer===native.issuer&&old.subject===native.subject?'already-linked':'conflict';
   if([...links.values()].some(v=>v.issuer===native.issuer&&v.subject===native.subject))return 'conflict';
   links.set(central.subject,{issuer:native.issuer,subject:native.subject});return 'linked';
  },
 };
 let base,service;
 const send=(res,status,value)=>{res.writeHead(status,{'Content-Type':'application/json','Cache-Control':'no-store'});res.end(JSON.stringify(value));};
 const rawBody=async req=>{const chunks=[];for await(const piece of req)chunks.push(piece);return Buffer.concat(chunks).toString('utf8');};
 const server=createServer(async(req,res)=>{
  try{
   const url=new URL(req.url,base);
   if(url.pathname==='/fixture-authorize'&&req.method==='GET'){
    assert.ok(appOrigin);const authUrl=CENTRAL_ISSUER+'/oauth/authorize'+url.search;
    const {state,code}=issueCode(authUrl);
    // Browser-only fixture redirects to local origin while retaining the exact
    // callback path/query. The production client still verifies canonical URI.
    res.writeHead(303,{Location:appOrigin+new URL(HARDWOOD_CALLBACK).pathname+'?'+new URLSearchParams({state,code})});return res.end();
   }
   if(url.pathname==='/central/oauth/token'&&req.method==='POST'){
    calls.exchange++;
    const params=new URLSearchParams(await rawBody(req)),code=params.get('code'),row=codes.get(code);
    if(row)codes.delete(code);
    if(req.headers.authorization!=='Basic '+Buffer.from(clientId+':'+clientSecret).toString('base64')||!row||
      params.get('grant_type')!=='authorization_code'||params.get('redirect_uri')!==HARDWOOD_CALLBACK||
      pkce(params.get('code_verifier')??'')!==row.challenge)return send(res,400,{error:'invalid_grant'});
    const now=Math.floor(Date.now()/1000),baseClaims={iss:CENTRAL_ISSUER,sub:row.subject,iat:now,exp:now+1800};
    const idToken=jwt({...baseClaims,aud:clientId,auth_time:now-(row.old?600:0),nonce:row.nonce});
    const accessToken=jwt({...baseClaims,aud:'authenticated',role:'authenticated',client_id:clientId,is_anonymous:false,session_id:row.session});
    centralTokens.set(accessToken,row.subject);
    return send(res,200,{id_token:idToken,access_token:accessToken,refresh_token:'fixture-discard',token_type:'bearer'});
   }
   if(url.pathname==='/central/.well-known/jwks.json'&&req.method==='GET')return send(res,200,{keys:[jwk]});
   if(url.pathname==='/central/oauth/userinfo'&&req.method==='GET'){
    const sub=centralTokens.get(req.headers.authorization?.replace(/^Bearer /,''));
    if(!sub)return send(res,401,{error:'invalid'});return send(res,200,{sub});
   }
   if(url.pathname==='/native/user'&&req.method==='GET'){
    const user=nativeTokens.get(req.headers.authorization?.replace(/^Bearer /,''));
    if(req.headers.apikey!==publishableKey||!user)return send(res,401,{error:'invalid'});return send(res,200,user);
   }
   if(url.pathname==='/api/account-backchannel'&&req.method==='POST'){
    calls.backchannel++;
    const result=await service.process({method:req.method,path:url.pathname,headers:req.headers,rawBody:await rawBody(req)});
    if(result.body?.status==='grant-issued')lastGrant=result.body.grant;
    return send(res,result.status,result.body);
   }
   return send(res,404,{error:'fixture-only'});
  }catch{return send(res,500,{error:'fixture-failure'});}
 });
 server.listen(0,'127.0.0.1');await once(server,'listening');base='http://127.0.0.1:'+server.address().port;
 async function fixtureFetch(input,init){
  const request=new Request(input,init),url=new URL(request.url);
  let path;
  if(request.url.startsWith(CENTRAL_ISSUER+'/'))path='/central'+request.url.slice(CENTRAL_ISSUER.length);
  else if(request.url===HARDWOOD_ISSUER+'/user')path='/native/user';
  else if(request.url==='https://rookie.quest/api/account-backchannel')path=url.pathname;
  else throw Error('Unexpected outbound target');
  const headers=new Headers(request.headers);headers.delete('host');
  return fetch(base+path,{method:request.method,headers,redirect:'error',...(request.body?{body:await request.arrayBuffer()}:{}),signal:request.signal});
 }
 const verifyCentral=createCentralOidcProofVerifier({mode,clientId,fetchImpl:fixtureFetch});
 const verifyNative=createHardwoodNativeOwnershipVerifier({mode,publishableKey,fetchImpl:fixtureFetch});
 let extras={};
 if(withGrants){
  const keyring=parseBackchannelKeyring(JSON.stringify({fixture:sharedKey}));
  const allowed=key=>keyApproved&&key?.digest===keyring.fingerprints[0].digest;
  const strict=createCentralTitleGrantService({mode,clientId,store:grantStore,links:linkStore,verifyLiveSession:async digest=>{
   const row=liveCentralSessions.get(digest);if(!row||!row.active)return null;
   return {nativeRevocationVerified:true,subject:row.subject,sessionId:row.sessionId,verifiedAt:Date.now(),expiresAt:row.expiresAt};
  }});
  extras={keyring,approvalGate:{allows:async key=>allowed(key),claimNonce:async(key,nonce)=>allowed(key)&&await receiptStore.claimNonce(nonce)},
   titleGrants:{issue:async args=>{calls.grantIssue++;return strict.issue(args);},introspect:async args=>{calls.introspect++;if(introspectHook)await introspectHook(calls.introspect);return strict.introspect(args);},revoke:async args=>{calls.revoke++;return strict.revoke(args);}}};
 }
 service=createCentralBackchannelService({mode,sharedKey,...extras,verifyCentralProof:async p=>{calls.centralVerify++;return verifyCentral(p);},
  verifyNativeTitleSession:async t=>{calls.nativeVerify++;return verifyNative(t);},receipts:receiptStore,links:linkStore});
 return {clientId,clientSecret,sharedKey,publishableKey,internalEmailDigests,ownerA,ownerB,other,centralSubject,
   issueCode,nativeToken,fixtureFetch,links,calls,providerOrigin:base,getLastGrant(){return lastGrant;},
   revokeCentral(){for(const row of liveCentralSessions.values())row.active=false;},expireGrants(){for(const row of grants.values())row.expiresAt=Date.now()-1;},
   setKeyApproved(v){keyApproved=v===true;},setIntrospectHook(v){introspectHook=v;},setAppOrigin(value){appOrigin=value;},close(){server.closeAllConnections();return new Promise(r=>server.close(r));}};
}
