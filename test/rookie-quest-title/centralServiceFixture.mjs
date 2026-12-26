/** Authenticated server-to-server contract. No public API mount. Both proof
 * verification functions must call their fixed native providers; no trusted
 * raw browser subject IDs or emailed-account matching. The short-lived receipt
 * contains only stable verified identity references; raw tokens never persist.
 */
import {Buffer} from 'node:buffer';
import {createHmac,randomBytes,timingSafeEqual} from 'node:crypto';
import {CENTRAL_ISSUER,HARDWOOD_ISSUER,TITLE_OIDC_STAGE,sha256,uuid,opaque} from '../../server/rookieQuestTitle/titleOidcClient.mjs';
import {LINK_CONSENT_VERSION} from '../../server/rookieQuestTitle/titleFlow.mjs';
export const BACKCHANNEL_PATH='/api/account-backchannel';
const hex=/^[a-f0-9]{64}$/;
const safeHex=v=>typeof v==='string'&&hex.test(v);
const safeUuid=v=>typeof v==='string'&&uuid.test(v);
const safeOpaque=v=>typeof v==='string'&&opaque.test(v);
function key(raw){
 if(typeof raw!=='string'||!/^[A-Za-z0-9+/]{43}=$/.test(raw))return null;
 const bytes=Buffer.from(raw,'base64');return bytes.length===32&&bytes.toString('base64')===raw?bytes:null;
}
const signature=(secret,timestamp,nonce,body)=>createHmac('sha256',secret).update(JSON.stringify(['rq-hardwood-backchannel-v1','POST',BACKCHANNEL_PATH,timestamp,nonce,sha256(body)])).digest('hex');
const fail=()=>({status:403,body:{status:'denied'}});
const keysOnly=(v,allowed)=>v&&typeof v==='object'&&!Array.isArray(v)&&Object.keys(v).every(k=>allowed.includes(k));
export function signTitleBackchannelRequest({sharedKey,body,clock=Date.now,nonce=randomBytes(32).toString('base64url')}={}){
 const secret=key(sharedKey);
 if(!secret||!safeOpaque(nonce))throw Error('Backchannel unavailable.');
 const raw=JSON.stringify(body),timestamp=String(clock());
 if(typeof raw!=='string'||Buffer.byteLength(raw,'utf8')>40000||!/^\d{13}$/.test(timestamp))throw Error('Backchannel unavailable.');
 return Object.freeze({method:'POST',path:BACKCHANNEL_PATH,headers:Object.freeze({'content-type':'application/json','x-rq-timestamp':timestamp,'x-rq-nonce':nonce,'x-rq-signature':signature(secret,timestamp,nonce,raw)}),body:raw});
}
const validIdentity=(identity,issuer,now,fresh)=>identity?.issuer===issuer&&safeUuid(identity.subject)&&safeUuid(identity.sessionId)&&
 Number.isSafeInteger(identity.authAt)&&identity.authAt<=now+10000&&(!fresh||identity.authAt>=now-300000)&&
 Number.isSafeInteger(identity.expiresAt)&&identity.expiresAt>now;
export function createCentralBackchannelService({mode,sharedKey,keyring,approvalGate,probeOnly=false,verifyCentralProof,verifyNativeTitleSession,receipts,links,titleGrants,clock=Date.now}={}){
 const secret=key(sharedKey);
 if(mode!==TITLE_OIDC_STAGE)return null;
 const protectedKeys=Boolean(keyring&&typeof keyring.match==='function'&&approvalGate&&
  typeof approvalGate.claimNonce==='function'&&typeof approvalGate.allows==='function');
 // Single unapproved key supports only the earlier isolated fixture. Mounted
 // runtime must provide the independent DB approval gate with a key ring.
 if(!protectedKeys&&!secret)return null;
 if(probeOnly===true&&!protectedKeys)return null;
 if(probeOnly!==true&&(typeof verifyCentralProof!=='function'||typeof verifyNativeTitleSession!=='function'||
  !receipts||typeof receipts.claimNonce!=='function'||typeof receipts.reserveTransaction!=='function'||
  typeof receipts.putVerification!=='function'||typeof receipts.claimVerification!=='function'||
  !links||typeof links.findByCentral!=='function'||typeof links.link!=='function'))return null;
 async function process({method,path,headers={},rawBody}={}){
  try{
   if(method!=='POST'||path!==BACKCHANNEL_PATH||headers.origin!==undefined||headers.cookie!==undefined||headers['sec-fetch-site']!==undefined||
      headers['content-type']!=='application/json'||typeof rawBody!=='string'||Buffer.byteLength(rawBody,'utf8')>40000)return fail();
   const stamp=headers['x-rq-timestamp'],nonce=headers['x-rq-nonce'],mac=headers['x-rq-signature'],now=clock();
   if(typeof stamp!=='string'||!/^\d{13}$/.test(stamp)||Math.abs(Number(stamp)-now)>30000||
      !safeOpaque(nonce)||!safeHex(mac))return fail();
   let matched;
   if(protectedKeys){
    matched=keyring.match(stamp,nonce,rawBody,mac);
    if(!matched||!await approvalGate.claimNonce(matched,sha256(nonce)))return fail();
   }else{
    const expected=signature(secret,stamp,nonce,rawBody);
    if(!timingSafeEqual(Buffer.from(expected,'hex'),Buffer.from(mac,'hex'))||!await receipts.claimNonce(sha256(nonce)))return fail();
   }
   const stillApproved=async()=>!protectedKeys||await approvalGate.allows(matched);
   const backchannelKeyDigest=matched?.digest;
   const body=JSON.parse(rawBody);
   if(probeOnly===true){
    if(!keysOnly(body,['action','marker'])||body.action!=='transport-probe'||body.marker!=='rq-backchannel-raw-v1'||!await stillApproved())return fail();
    return {status:200,body:{status:'verified-transport'}};
   }
   if(body?.action==='stage-central'){
    if(!keysOnly(body,['action','operation','transactionDigest','proof','nativeSubject','nativeSessionId','consentVersion'])||
      !['sign-in','link'].includes(body.operation)||!safeHex(body.transactionDigest)||
      !keysOnly(body.proof,['idToken','accessToken','nonce','createdAt'])||
      !Number.isSafeInteger(body.proof.createdAt)||body.proof.createdAt>now+10000||body.proof.createdAt<now-300000)return fail();
    const central=await verifyCentralProof(body.proof);
    if(!validIdentity(central,CENTRAL_ISSUER,clock(),body.operation==='link')||!await stillApproved())return fail();
    if(body.operation==='sign-in'){
     if(body.nativeSubject!==undefined||body.nativeSessionId!==undefined||body.consentVersion!==undefined||
       !await receipts.reserveTransaction(body.transactionDigest,sha256(JSON.stringify([central.issuer,central.subject,central.sessionId,body.proof.nonce]))))return fail();
     const existing=await links.findByCentral(central.subject);
     if(!await stillApproved())return fail();
     if(!existing)return {status:200,body:{status:'unlinked'}};
     if(existing.issuer!==HARDWOOD_ISSUER||!safeUuid(existing.subject))return fail();
     if(titleGrants){
      if(!protectedKeys||typeof titleGrants.issue!=='function')return fail();
      const issued=await titleGrants.issue({transactionDigest:body.transactionDigest,centralSubject:central.subject,nativeSubject:existing.subject,backchannelKeyDigest});
      if(issued?.status!=='grant-issued'||!await stillApproved())return fail();
      return {status:200,body:issued};
     }
     // Identity-only result is not admission. Existing title worker remains
     // fail-closed until actual strict central grant support is approved.
     return {status:200,body:{status:'verified-linked-title',titleIdentity:{issuer:existing.issuer,subject:existing.subject}}};
    }
    if(body.consentVersion!==LINK_CONSENT_VERSION||!safeUuid(body.nativeSubject)||!safeUuid(body.nativeSessionId))return fail();
    const receipt=randomBytes(32).toString('base64url');
    if(!await receipts.putVerification({receiptDigest:sha256(receipt),transactionDigest:body.transactionDigest,proofDigest:sha256(JSON.stringify([central.issuer,central.subject,central.sessionId,body.proof.nonce])),central,
      nativeSubject:body.nativeSubject,nativeSessionId:body.nativeSessionId,backchannelKeyDigest}))return fail();
    if(!await stillApproved())return fail();
    return {status:200,body:{status:'confirm-link',receipt}};
   }
   if(body?.action==='introspect-title-grant'||body?.action==='revoke-title-grant'){
    if(!protectedKeys||!titleGrants||!keysOnly(body,['action','grant','nativeSubject'])||
      !safeOpaque(body.grant)||!safeUuid(body.nativeSubject)||!await stillApproved())return fail();
    const action=body.action==='introspect-title-grant'?'introspect':'revoke';
    if(typeof titleGrants[action]!=='function')return fail();
    const result=await titleGrants[action]({grant:body.grant,nativeSubject:body.nativeSubject,backchannelKeyDigest});
    if(!['active','revoked'].includes(result?.status)||!await stillApproved())return fail();
    return {status:200,body:result};
   }
   if(body?.action==='confirm-link'){
    if(!keysOnly(body,['action','receipt','transactionDigest','nativeAccessToken','consentVersion','accept'])||
      !safeOpaque(body.receipt)||!safeHex(body.transactionDigest)||body.consentVersion!==LINK_CONSENT_VERSION||body.accept!==true||
      typeof body.nativeAccessToken!=='string'||body.nativeAccessToken.length>16000)return fail();
    const native=await verifyNativeTitleSession(body.nativeAccessToken);
    if(!validIdentity(native,HARDWOOD_ISSUER,clock(),true)||!await stillApproved())return fail();
    const digest=sha256(body.receipt);
    const receipt=await receipts.claimVerification({receiptDigest:digest,transactionDigest:body.transactionDigest,nativeSubject:native.subject,nativeSessionId:native.sessionId,backchannelKeyDigest});
    if(!receipt||receipt.expiresAt<=clock()||!validIdentity(receipt.central,CENTRAL_ISSUER,clock(),true)||!await stillApproved())return fail();
    const outcome=await links.link({central:receipt.central,native,consentDigest:digest,createdAt:receipt.createdAt,expiresAt:receipt.expiresAt});
    return {status:200,body:{status:['linked','already-linked'].includes(outcome)?outcome:'conflict'}};
   }
   return fail();
  }catch{return fail();}
 }
 return Object.freeze({process});
}
