/** Central-only verified title admission. Mandatory strict live-session
 * verifier and separate exact existing link lookup. No OAuth/provider tokens,
 * raw cookies, emails or central account identifiers returned to title.
 */
import {randomBytes} from 'node:crypto';
import {TITLE_OIDC_STAGE,HARDWOOD_ISSUER,uuid,opaque,sha256} from '../../server/rookieQuestTitle/titleOidcClient.mjs';
const hex=/^[a-f0-9]{64}$/;
const h=v=>typeof v==='string'&&hex.test(v),u=v=>typeof v==='string'&&uuid.test(v),token=v=>typeof v==='string'&&opaque.test(v);
const denied=()=>({status:'denied'});
export function createCentralTitleGrantService({mode,clientId,store,verifyLiveSession,links,clock=Date.now}={}){
 if(mode!==TITLE_OIDC_STAGE||!u(clientId)||!store||typeof store.claimBinding!=='function'||typeof store.createGrant!=='function'||
   typeof store.readGrant!=='function'||typeof store.revokeGrant!=='function'||typeof verifyLiveSession!=='function'||!links||typeof links.findByCentral!=='function')return null;
 async function active(binding,nativeSubject){
  if(!binding||binding.clientId!==clientId||!h(binding.sessionDigest)||!u(binding.subject)||!u(binding.providerSessionId)||
    !Number.isSafeInteger(binding.expiresAt)||binding.expiresAt<=clock())return null;
  const linked=await links.findByCentral(binding.subject);
  if(linked?.issuer!==HARDWOOD_ISSUER||linked.subject!==nativeSubject)return null;
  const verified=await verifyLiveSession(binding.sessionDigest),now=clock();
  if(verified?.nativeRevocationVerified!==true||verified.subject!==binding.subject||verified.sessionId!==binding.providerSessionId||
   !Number.isSafeInteger(verified.verifiedAt)||verified.verifiedAt>now||verified.verifiedAt<now-30000||
   !Number.isSafeInteger(verified.expiresAt)||verified.expiresAt<=now)return null;
  return {expiresAt:Math.min(binding.expiresAt,verified.expiresAt),verifiedAt:verified.verifiedAt};
 }
 async function issue({transactionDigest,centralSubject,nativeSubject,backchannelKeyDigest}={}){
  try{
   if(!h(transactionDigest)||!u(centralSubject)||!u(nativeSubject)||!h(backchannelKeyDigest))return denied();
   const binding=await store.claimBinding({stateDigest:transactionDigest,clientId,subject:centralSubject});
   const first=await active(binding,nativeSubject);
   if(!first||first.expiresAt<=clock())return denied();
   const grant=randomBytes(32).toString('base64url'),grantDigest=sha256(grant);
   const expiresAt=Math.min(first.expiresAt,clock()+300000);
   if(!await store.createGrant({grantDigest,binding,nativeSubject,backchannelKeyDigest,expiresAt}))return denied();
   // Re-verify after durable insert. If a concurrent revoke or link removal
   // happened, remove the newly written grant and never hand the handle out.
   const check=await active(binding,nativeSubject);
   if(!check||check.expiresAt<=clock()){
    await store.revokeGrant({grantDigest,clientId,nativeSubject,backchannelKeyDigest});return denied();
   }
   return Object.freeze({status:'grant-issued',grant,expiresAt:Math.min(expiresAt,check.expiresAt),
    titleIdentity:Object.freeze({issuer:HARDWOOD_ISSUER,subject:nativeSubject})});
  }catch{return denied();}
 }
 async function introspect({grant,nativeSubject,backchannelKeyDigest}={}){
  try{
   if(!token(grant)||!u(nativeSubject)||!h(backchannelKeyDigest))return denied();
   const selector={grantDigest:sha256(grant),clientId,nativeSubject,backchannelKeyDigest};
   const row=await store.readGrant(selector),check=await active(row,nativeSubject);
   if(!check)return denied();
   // Check the grant itself again after the provider lookup, so concurrent
   // title revoke does not hand out a new lease from a removed handle.
   const still=await store.readGrant(selector);
   if(!still||still.sessionDigest!==row.sessionDigest||still.providerSessionId!==row.providerSessionId||still.subject!==row.subject)return denied();
   const final=await active(still,nativeSubject),now=clock();
   if(!final)return denied();
   const leaseExpiresAt=Math.min(still.expiresAt,check.expiresAt,final.expiresAt,now+30000,final.verifiedAt+30000);
   if(leaseExpiresAt<=now)return denied();
   return Object.freeze({status:'active',leaseExpiresAt,titleIdentity:Object.freeze({issuer:HARDWOOD_ISSUER,subject:nativeSubject})});
  }catch{return denied();}
 }
 async function revoke({grant,nativeSubject,backchannelKeyDigest}={}){
  try{
   if(!token(grant)||!u(nativeSubject)||!h(backchannelKeyDigest))return denied();
   return await store.revokeGrant({grantDigest:sha256(grant),clientId,nativeSubject,backchannelKeyDigest})?{status:'revoked'}:denied();
  }catch{return denied();}
 }
 return Object.freeze({issue,introspect,revoke});
}
