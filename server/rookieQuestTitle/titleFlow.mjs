/** Title-local one-use authorization-code orchestration. No native session is
 * minted; optional staged title app sessions read only separately admitted
 * owned summaries, never mutate saves/campaigns/entitlements. Central's private
 * link database is accessible only by the authenticated backchannel. */
import {randomBytes} from 'node:crypto';
import {CENTRAL_ISSUER,HARDWOOD_ISSUER,HARDWOOD_CALLBACK,TITLE_OIDC_STAGE,uuid,opaque,sha256} from './titleOidcClient.mjs';
export const LINK_CONSENT_VERSION='link-hardwood-v1';
const ttl=300000,confirmTtl=120000,token=()=>randomBytes(32).toString('base64url');
const safeOpaque=v=>typeof v==='string'&&opaque.test(v);
const safeIdentity=(v,issuer,now,fresh=true)=>v&&v.issuer===issuer&&typeof v.subject==='string'&&uuid.test(v.subject)&&
 typeof v.sessionId==='string'&&uuid.test(v.sessionId)&&Number.isSafeInteger(v.authAt)&&v.authAt<=now+10000&&
 (!fresh||v.authAt>=now-ttl)&&Number.isSafeInteger(v.expiresAt)&&v.expiresAt>now;
const sameIdentity=(a,b)=>a&&b&&a.issuer===b.issuer&&a.subject===b.subject&&a.sessionId===b.sessionId;
const denied=()=>({status:'denied'});
export const FLOW_COOKIE='__Host-rq-title-flow';
export const CONFIRM_COOKIE='__Host-rq-link-confirm';
export const flowCookie=(value,seconds=300)=>FLOW_COOKIE+'='+value+'; Path=/; Secure; HttpOnly; SameSite=Lax; Max-Age='+seconds;
export const confirmCookie=(value,seconds=120)=>CONFIRM_COOKIE+'='+value+'; Path=/; Secure; HttpOnly; SameSite=Strict; Max-Age='+seconds;
export function createBackchannelTitleFlow({mode,oidc,verifyNativeTitleSession,attempts,backchannel,appSessions,clock=Date.now}={}){
 if(mode!==TITLE_OIDC_STAGE||!oidc||typeof oidc.authorization!=='function'||typeof oidc.exchangeForBackchannel!=='function'||
  typeof verifyNativeTitleSession!=='function'||!attempts||typeof attempts.put!=='function'||typeof attempts.claim!=='function'||
  typeof backchannel!=='function')return null;
 async function begin({operation,accept,consentVersion,titleSession}={}){
  try{
   let native;
   if(operation==='link'){
    if(accept!==true||consentVersion!==LINK_CONSENT_VERSION)return denied();
    native=await verifyNativeTitleSession(titleSession);
    if(!safeIdentity(native,HARDWOOD_ISSUER,clock()))return denied();
   }else if(operation!=='sign-in'||accept!==undefined||consentVersion!==undefined||titleSession!==undefined)return denied();
   // Rotate on every start; any older callback or confirmation from this
   // browser is invalid once its response sets a different browser binding.
   const now=clock(),state=token(),nonce=token(),verifier=token(),browser=token();
   const row={kind:'oauth',operation,...(native?{native}:{}),binding:sha256(browser),nonce,verifier,createdAt:now,expiresAt:now+ttl};
   if(!await attempts.put(sha256(state),row))return denied();
   return {status:'redirect',authorizationUrl:oidc.authorization({state,nonce,verifier}),browser};
  }catch{return denied();}
 }
 async function complete({callbackUrl,browserToken}={}){
  try{
   if(!safeOpaque(browserToken)||typeof callbackUrl!=='string'||callbackUrl.length>1600)return denied();
   const url=new URL(callbackUrl),base=new URL(HARDWOOD_CALLBACK);
   if(url.origin!==base.origin||url.pathname!==base.pathname||url.hash||url.username||url.password||
     [...url.searchParams.keys()].some(k=>!['code','state','error','error_description'].includes(k))||
     [...new Set(url.searchParams.keys())].some(k=>url.searchParams.getAll(k).length!==1)||
     !safeOpaque(url.searchParams.get('state')))return denied();
   const transactionDigest=sha256(url.searchParams.get('state'));
   const row=await attempts.claim(transactionDigest,sha256(browserToken),'oauth');
   if(!row||row.expiresAt<=clock()||url.searchParams.has('error')||url.searchParams.has('error_description')||
     !url.searchParams.has('code'))return denied();
   const native=row.native;
   if(row.operation==='link'&&!safeIdentity(native,HARDWOOD_ISSUER,clock()))return denied();
   return await oidc.exchangeForBackchannel({code:url.searchParams.get('code'),nonce:row.nonce,verifier:row.verifier,createdAt:row.createdAt},
    async (central,proof)=>{
     // Both client and central backchannel independently check cryptographic
     // issuer, audience, nonce, provider userinfo and freshness.
     if(!safeIdentity(central,CENTRAL_ISSUER,clock(),row.operation==='link'))return denied();
     const body={action:'stage-central',operation:row.operation,transactionDigest,proof};
     if(row.operation==='link')Object.assign(body,{nativeSubject:native.subject,nativeSessionId:native.sessionId,consentVersion:LINK_CONSENT_VERSION});
     const result=await backchannel(body);
     if(row.operation==='sign-in'){
      if(result?.status==='unlinked')return {status:'unlinked'};
      if(result?.status==='grant-issued'){
       if(appSessions&&typeof appSessions.issue==='function'){
        const issued=await appSessions.issue(result);
        if(issued?.status==='title-session-issued')return issued;
       }else if(safeOpaque(result.grant)&&result.titleIdentity?.issuer===HARDWOOD_ISSUER&&uuid.test(result.titleIdentity.subject)){
        // A centrally granted handle must not linger when the title's current
        // authority/session service is not configured.
        await backchannel({action:'revoke-title-grant',grant:result.grant,nativeSubject:result.titleIdentity.subject});
       }
       return {status:'linked-session-unavailable'};
      }
      if(result?.status==='verified-linked-title'&&result.titleIdentity?.issuer===HARDWOOD_ISSUER&&
        typeof result.titleIdentity.subject==='string'&&uuid.test(result.titleIdentity.subject)){
       // Never promote a linked reference to an authenticated title session.
       // Existing native authorization checks /user and owner-only admission
       // on every campaign request. Neither a native exchange nor ongoing
       // revocation/admission lookup for a central identity is approved.
       return {status:'linked-session-unavailable'};
      }
      return denied();
     }
     if(result?.status!=='confirm-link'||!safeOpaque(result.receipt))return denied();
     const now=clock(),confirmation=token(),expiresAt=Math.min(now+confirmTtl,row.expiresAt,central.expiresAt,native.expiresAt,central.authAt+ttl,native.authAt+ttl);
     if(expiresAt<=now||!await attempts.put(sha256(confirmation),{kind:'confirm',backchannelReceipt:result.receipt,transactionDigest,
       native,binding:sha256(browserToken),createdAt:now,expiresAt}))return denied();
     return {status:'confirm-link',confirmation};
    });
  }catch{return denied();}
 }
 async function confirm({confirmation,browserToken,titleSession,accept,consentVersion}={}){
  try{
   if(!safeOpaque(confirmation)||!safeOpaque(browserToken))return denied();
   const row=await attempts.claim(sha256(confirmation),sha256(browserToken),'confirm');
   if(!row||row.expiresAt<=clock()||accept!==true||consentVersion!==LINK_CONSENT_VERSION||
     !safeOpaque(row.backchannelReceipt)||typeof row.transactionDigest!=='string')return denied();
   const native=await verifyNativeTitleSession(titleSession),now=clock();
   if(!safeIdentity(native,HARDWOOD_ISSUER,now)||!sameIdentity(native,row.native))return denied();
   const result=await backchannel({action:'confirm-link',receipt:row.backchannelReceipt,transactionDigest:row.transactionDigest,
     nativeAccessToken:titleSession,consentVersion:LINK_CONSENT_VERSION,accept:true});
   return ['linked','already-linked','conflict'].includes(result?.status)?{status:result.status}:denied();
  }catch{return denied();}
 }
 return Object.freeze({begin,complete,confirm});
}
