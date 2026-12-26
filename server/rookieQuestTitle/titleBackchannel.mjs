/** Title-side HTTPS transport for central #40. It is not mounted or configured. */
import {Buffer} from 'node:buffer';
import {BACKCHANNEL_PATH,signTitleBackchannelRequest} from './backchannelSigner.mjs';
import {HARDWOOD_ISSUER,TITLE_OIDC_STAGE,opaque,uuid} from './titleOidcClient.mjs';
export const CENTRAL_BACKCHANNEL='https://rookie.quest'+BACKCHANNEL_PATH;
const only=(v,keys)=>v&&typeof v==='object'&&!Array.isArray(v)&&Object.keys(v).length===keys.length&&keys.every(k=>Object.hasOwn(v,k));
const deny=()=>({status:'denied'});
/** Explicit transport confirmation is required even in the staged assembly.
 * fetchImpl is supplied only by the isolated HTTP fixture; no alternate target. */
export function createTitleBackchannel({mode,target,transportConfirmed=false,sharedKey,fetchImpl=globalThis.fetch,clock=Date.now}={}){
 if(mode!==TITLE_OIDC_STAGE||target!==CENTRAL_BACKCHANNEL||transportConfirmed!==true||
   typeof sharedKey!=='string'||typeof fetchImpl!=='function')return null;
 // Fail at configuration time for a malformed key, not halfway through a callback.
 try{signTitleBackchannelRequest({sharedKey,body:{},clock})}catch{return null;}
 return async body=>{
  try{
   const signed=signTitleBackchannelRequest({sharedKey,body,clock});
   const r=await fetchImpl(CENTRAL_BACKCHANNEL,{method:signed.method,headers:signed.headers,
     body:signed.body,redirect:'error',signal:globalThis.AbortSignal.timeout(10000)});
   if(!r.ok||r.redirected||!r.headers.get('content-type')?.includes('application/json'))return deny();
   // Bounded streaming response. Never log provider response or raw proof.
   const reader=r.body?.getReader();if(!reader)return deny();
   const chunks=[];let bytes=0;
   try{for(;;){const {done,value}=await reader.read();if(done)break;bytes+=value.length;if(bytes>4096){await reader.cancel();return deny();}chunks.push(value);}}
   finally{reader.releaseLock();}
   const result=JSON.parse(Buffer.concat(chunks).toString('utf8'));
   const identity=v=>only(v,['issuer','subject'])&&v.issuer===HARDWOOD_ISSUER&&typeof v.subject==='string'&&uuid.test(v.subject);
   if(body?.action==='stage-central'&&body.operation==='sign-in'){
    if(only(result,['status'])&&result.status==='unlinked')return result;
    if(only(result,['status','grant','expiresAt','titleIdentity'])&&result.status==='grant-issued'&&identity(result.titleIdentity)&&
      typeof result.grant==='string'&&opaque.test(result.grant)&&Number.isSafeInteger(result.expiresAt)&&result.expiresAt>clock()&&result.expiresAt<=clock()+300000)return result;
    if(only(result,['status','titleIdentity'])&&result.status==='verified-linked-title'&&
      only(result.titleIdentity,['issuer','subject'])&&result.titleIdentity.issuer===HARDWOOD_ISSUER&&
      typeof result.titleIdentity.subject==='string'&&uuid.test(result.titleIdentity.subject))return result;
   }
   if(body?.action==='stage-central'&&body.operation==='link'&&only(result,['status','receipt'])&&
     result.status==='confirm-link'&&typeof result.receipt==='string'&&opaque.test(result.receipt))return result;
   if(body?.action==='confirm-link'&&only(result,['status'])&&['linked','already-linked','conflict'].includes(result.status))return result;
   if(body?.action==='introspect-title-grant'&&only(result,['status','leaseExpiresAt','titleIdentity'])&&result.status==='active'&&
     identity(result.titleIdentity)&&result.titleIdentity.subject===body.nativeSubject&&Number.isSafeInteger(result.leaseExpiresAt)&&
     result.leaseExpiresAt>clock()&&result.leaseExpiresAt<=clock()+30000)return result;
   if(body?.action==='revoke-title-grant'&&only(result,['status'])&&result.status==='revoked')return result;
   return deny();
  }catch{return deny();}
 };
}
