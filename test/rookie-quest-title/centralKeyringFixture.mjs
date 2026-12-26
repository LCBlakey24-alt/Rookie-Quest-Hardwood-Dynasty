/** Separate bounded backchannel HMAC key ring. No raw key in approval SQL,
 * response, logs or metadata. Existing title signer wire format unchanged.
 */
import {Buffer} from 'node:buffer';
import {createHash,timingSafeEqual,createHmac} from 'node:crypto';
import {sha256} from '../../server/rookieQuestTitle/titleOidcClient.mjs';
const keyId=/^[A-Za-z0-9_-]{1,32}$/,hex=/^[a-f0-9]{64}$/;
export function parseBackchannelKeyring(raw){
 if(typeof raw!=='string'||raw.length>400)return null;
 try{
  const parsed=JSON.parse(raw);
  if(!parsed||typeof parsed!=='object'||Array.isArray(parsed))return null;
  const entries=Object.entries(parsed);
  if(entries.length<1||entries.length>2||entries.some(([id,value])=>!keyId.test(id)||typeof value!=='string'||!/^[A-Za-z0-9+/]{43}=$/.test(value)))return null;
  const keys=entries.map(([id,value])=>{const bytes=Buffer.from(value,'base64');if(bytes.length!==32||bytes.toString('base64')!==value)throw Error();
   return {id,bytes,digest:createHash('sha256').update(bytes).digest('hex')};});
  if(new Set(keys.map(k=>k.digest)).size!==keys.length)return null;
  return Object.freeze({
   fingerprints:Object.freeze(keys.map(k=>Object.freeze({id:k.id,digest:k.digest})).sort((a,b)=>a.id.localeCompare(b.id))),
   match(timestamp,nonce,rawBody,mac){
    if(typeof mac!=='string'||!hex.test(mac))return null;
    let match=null;const supplied=Buffer.from(mac,'hex');
    // Compare every configured key; never reveal which key matched externally.
    for(const k of keys){
     const candidate=createHmac('sha256',k.bytes).update(JSON.stringify(['rq-hardwood-backchannel-v1','POST','/api/account-backchannel',timestamp,nonce,sha256(rawBody)])).digest();
     if(timingSafeEqual(candidate,supplied))match={id:k.id,digest:k.digest};
    }
    return match?Object.freeze(match):null;
   }
  });
 }catch{return null;}
}
export function createBackchannelApprovalGate({runner,scope,clock=Date.now}={}){
 if(!runner||typeof runner.transaction!=='function'||!scope||!Array.isArray(scope.fingerprints)||
   scope.fingerprints.length<1||scope.fingerprints.length>2)return null;
 const allowed=(key)=>key&&scope.fingerprints.some(k=>k.id===key.id&&k.digest===key.digest);
 const current=()=>clock()<scope.expiresAt;
 const params=key=>[key.id,key.digest,scope.commitSha,scope.origin,scope.clientId,new Date(scope.expiresAt).toISOString()];
 const filter=`key_id=$1 and key_digest=decode($2,'hex') and stage_sha=$3 and stage_origin=$4
   and client_id=$5::uuid and enabled and approved_from<=clock_timestamp() and expires_at>clock_timestamp() and expires_at<=$6::timestamptz`;
 async function allows(key){
  if(!allowed(key)||!current())return false;
  try{return await runner.transaction(async tx=>(await tx.query('select exists(select 1 from rq_account_internal.backchannel_key_approvals where '+filter+') as ok',params(key))).rows[0]?.ok===true);}catch{return false;}
 }
 async function ready(){
  if(!current())return false;
  try{
   const rows=await runner.transaction(async tx=>(await tx.query(`select key_id,encode(key_digest,'hex') as digest,stage_sha,stage_origin,client_id::text,
    floor(extract(epoch from expires_at)*1000)::bigint as expires_ms from rq_account_internal.backchannel_key_approvals
    where enabled and approved_from<=clock_timestamp() and expires_at>clock_timestamp()`)).rows);
   return rows.length>=1&&rows.length<=2&&rows.every(r=>allowed({id:r.key_id,digest:r.digest})&&r.stage_sha===scope.commitSha&&r.stage_origin===scope.origin&&r.client_id===scope.clientId&&Number(r.expires_ms)<=scope.expiresAt&&Number(r.expires_ms)>clock());
  }catch{return false;}
 }
 async function claimNonce(key,nonceDigest){
  if(!allowed(key)||!current()||typeof nonceDigest!=='string'||!hex.test(nonceDigest))return false;
  try{return await runner.transaction(async tx=>{
   await tx.query('delete from rq_account_internal.title_backchannel_nonces where expires_at<=clock_timestamp()');
   // Approval and replay consumption share one actual statement. An in-flight
   // previously authenticated request is rechecked before the sensitive step.
   const result=await tx.query(`with stamp as(select clock_timestamp() as t)
    insert into rq_account_internal.title_backchannel_nonces(nonce_digest,created_at,expires_at)
    select decode($7,'hex'),t,t+interval '2 minutes' from stamp
    where exists(select 1 from rq_account_internal.backchannel_key_approvals where ${filter})
    on conflict do nothing returning 1 as written`,[...params(key),nonceDigest]);
   return result.rows.length===1;
  });}catch{return false;}
 }
 return Object.freeze({ready,allows,claimNonce});
}
