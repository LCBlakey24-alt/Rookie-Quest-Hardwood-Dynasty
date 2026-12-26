/** Server-only separate title-flow AES-256-GCM key ring.
 * AAD binds the encrypted PKCE/verified identity envelope to exact attempt
 * digest, browser binding, operation kind and dates. No raw provider tokens.
 */
import {Buffer} from 'node:buffer';
import {createCipheriv,createDecipheriv,randomBytes} from 'node:crypto';
import {CENTRAL_ISSUER,HARDWOOD_ISSUER,opaque,uuid} from './titleOidcClient.mjs';
const hex=/^[a-f0-9]{64}$/,keyId=/^[A-Za-z0-9_-]{1,32}$/;
const duration={oauth:300000,confirm:120000};
const fail=()=>new Error('Title authorization store unavailable.');
function keysOnly(value,allowed){
 return value&&typeof value==='object'&&!Array.isArray(value)&&Object.keys(value).every(key=>allowed.includes(key));
}
function identity(value,issuer){
 return keysOnly(value,['issuer','subject','sessionId','authAt','expiresAt'])&&value.issuer===issuer&&
  typeof value.subject==='string'&&uuid.test(value.subject)&&typeof value.sessionId==='string'&&uuid.test(value.sessionId)&&
  Number.isSafeInteger(value.authAt)&&value.authAt>=0&&Number.isSafeInteger(value.expiresAt)&&value.expiresAt>value.authAt;
}
export function validTitleAttemptMetadata(value){
 return value&&typeof value.digest==='string'&&hex.test(value.digest)&&typeof value.binding==='string'&&hex.test(value.binding)&&
  Object.hasOwn(duration,value.kind)&&Number.isSafeInteger(value.createdAt)&&value.createdAt>=0&&
  Number.isSafeInteger(value.expiresAt)&&value.expiresAt>value.createdAt&&value.expiresAt-value.createdAt<=duration[value.kind];
}
export function validTitleAttempt(digest,row){
 if(!row||!validTitleAttemptMetadata({...row,digest}))return false;
 if(row.kind==='oauth')return keysOnly(row,['kind','operation','native','binding','nonce','verifier','createdAt','expiresAt'])&&
   ['sign-in','link'].includes(row.operation)&&typeof row.nonce==='string'&&opaque.test(row.nonce)&&
   typeof row.verifier==='string'&&opaque.test(row.verifier)&&
   (row.operation==='link'?identity(row.native,HARDWOOD_ISSUER):row.native===undefined);
 if(row.backchannelReceipt!==undefined||row.transactionDigest!==undefined)
  return keysOnly(row,['kind','backchannelReceipt','transactionDigest','native','binding','createdAt','expiresAt'])&&
    typeof row.backchannelReceipt==='string'&&opaque.test(row.backchannelReceipt)&&typeof row.transactionDigest==='string'&&hex.test(row.transactionDigest)&&
    identity(row.native,HARDWOOD_ISSUER)&&row.expiresAt<=row.native.expiresAt;
 return keysOnly(row,['kind','central','native','binding','createdAt','expiresAt'])&&
   identity(row.native,HARDWOOD_ISSUER)&&identity(row.central,CENTRAL_ISSUER)&&row.expiresAt<=row.native.expiresAt&&row.expiresAt<=row.central.expiresAt;
}
function aad(id,meta){
 if(!validTitleAttemptMetadata(meta))throw fail();
 return Buffer.from(JSON.stringify(['rq-title-attempt-aes-v1',id,meta.digest,meta.binding,meta.kind,meta.createdAt,meta.expiresAt]),'utf8');
}
function decodeKey(value){
 if(typeof value!=='string'||!/^[A-Za-z0-9+/]{43}=$/.test(value))throw fail();
 const key=Buffer.from(value,'base64');if(key.length!==32||key.toString('base64')!==value)throw fail();return key;
}
export function createTitleAttemptCipher({activeKeyId,keys}={}){
 if(typeof activeKeyId!=='string'||!keyId.test(activeKeyId)||!keys||typeof keys!=='object'||Array.isArray(keys))throw fail();
 const entries=Object.entries(keys);
 if(entries.length<1||entries.length>8||entries.some(([id])=>!keyId.test(id)))throw fail();
 const ring=new Map(entries.map(([id,key])=>[id,decodeKey(key)]));if(!ring.has(activeKeyId))throw fail();
 function seal(digest,row){
  if(!validTitleAttempt(digest,row))throw fail();
  const bytes=Buffer.from(JSON.stringify(row),'utf8');if(bytes.length>4096)throw fail();
  const id=Buffer.from(activeKeyId,'ascii'),nonce=randomBytes(12);
  const enc=createCipheriv('aes-256-gcm',ring.get(activeKeyId),nonce,{authTagLength:16});
  enc.setAAD(aad(activeKeyId,{...row,digest}));
  const ciphertext=Buffer.concat([enc.update(bytes),enc.final()]);
  return Buffer.concat([Buffer.from([1,id.length]),id,nonce,enc.getAuthTag(),ciphertext]);
 }
 function open(envelope,meta){
  try{
   if(!(envelope instanceof Uint8Array)||envelope.length<=32||envelope.length>4160||!validTitleAttemptMetadata(meta))return null;
   const bytes=Buffer.from(envelope),length=bytes[1];
   if(bytes[0]!==1||length<1||length>32||bytes.length<=30+length)return null;
   const id=bytes.subarray(2,2+length).toString('ascii');if(!keyId.test(id)||!ring.has(id))return null;
   const start=2+length,nonce=bytes.subarray(start,start+12),tag=bytes.subarray(start+12,start+28);
   const dec=createDecipheriv('aes-256-gcm',ring.get(id),nonce,{authTagLength:16});
   dec.setAAD(aad(id,meta));dec.setAuthTag(tag);
   const row=JSON.parse(Buffer.concat([dec.update(bytes.subarray(start+28)),dec.final()]).toString('utf8'));
   if(!validTitleAttempt(meta.digest,row)||row.binding!==meta.binding||row.kind!==meta.kind||
      row.createdAt!==meta.createdAt||row.expiresAt!==meta.expiresAt)return null;
   return row;
  }catch{return null;}
 }
 return Object.freeze({seal,open});
}
export function titleAttemptCipherFromEnvironment(env){
 const raw=env?.RQ_TITLE_ATTEMPT_KEYS_JSON;
 if(typeof raw!=='string'||raw.length>2048)throw fail();
 let keys;try{keys=JSON.parse(raw);}catch{throw fail();}
 return createTitleAttemptCipher({activeKeyId:env.RQ_TITLE_ATTEMPT_ACTIVE_KEY_ID,keys});
}
