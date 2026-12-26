/** Separate opaque title app-session store. Only a central grant handle is
 * encrypted; not a provider JWT/token or password, never a native session. */
import {Buffer} from 'node:buffer';
import {createCipheriv,createDecipheriv,randomBytes} from 'node:crypto';
import {opaque,uuid} from './titleOidcClient.mjs';
const hex=/^[a-f0-9]{64}$/,idPattern=/^[A-Za-z0-9_-]{1,32}$/;
const fail=()=>Error('Title app session unavailable');
const table='rq_title_app_internal.app_sessions';
const date=v=>new Date(v).toISOString();
function meta(m){
 return m&&typeof m.digest==='string'&&hex.test(m.digest)&&typeof m.subject==='string'&&uuid.test(m.subject)&&
  Number.isSafeInteger(m.generation)&&m.generation>0&&Number.isSafeInteger(m.createdAt)&&m.createdAt>=0&&
  Number.isSafeInteger(m.expiresAt)&&m.expiresAt>m.createdAt&&m.expiresAt-m.createdAt<=300000;
}
const safeGrant=v=>typeof v==='string'&&opaque.test(v);
const authData=(id,m)=>Buffer.from(JSON.stringify(['hc-title-session-grant-v1',id,m.digest,m.subject,m.generation,m.createdAt,m.expiresAt]),'utf8');
function decodeKey(v){
 if(typeof v!=='string'||!/^[A-Za-z0-9+/]{43}=$/.test(v))throw fail();
 const b=Buffer.from(v,'base64');if(b.length!==32||b.toString('base64')!==v)throw fail();return b;
}
export function createTitleSessionCipher({activeKeyId,keys}={}){
 if(typeof activeKeyId!=='string'||!idPattern.test(activeKeyId)||!keys||typeof keys!=='object'||Array.isArray(keys))throw fail();
 const entries=Object.entries(keys);if(!entries.length||entries.length>4||entries.some(([id])=>!idPattern.test(id)))throw fail();
 const ring=new Map(entries.map(([id,k])=>[id,decodeKey(k)]));if(!ring.has(activeKeyId))throw fail();
 function seal(m,grant){
  if(!meta(m)||!safeGrant(grant))throw fail();
  const id=Buffer.from(activeKeyId,'ascii'),nonce=randomBytes(12),enc=createCipheriv('aes-256-gcm',ring.get(activeKeyId),nonce);
  enc.setAAD(authData(activeKeyId,m));
  const ciphertext=Buffer.concat([enc.update(Buffer.from(grant,'ascii')),enc.final()]);
  return Buffer.concat([Buffer.from([1,id.length]),id,nonce,enc.getAuthTag(),ciphertext]);
 }
 function open(blob,m){
  try{
   if(!meta(m)||!(blob instanceof Uint8Array)||blob.length<74||blob.length>512)return null;
   const b=Buffer.from(blob),len=b[1];
   if(b[0]!==1||len<1||len>32||b.length!==30+len+43)return null;
   const id=b.subarray(2,2+len).toString('ascii');if(!idPattern.test(id)||!ring.has(id))return null;
   const start=2+len,nonce=b.subarray(start,start+12),tag=b.subarray(start+12,start+28);
   const dec=createDecipheriv('aes-256-gcm',ring.get(id),nonce);dec.setAAD(authData(id,m));dec.setAuthTag(tag);
   const grant=Buffer.concat([dec.update(b.subarray(start+28)),dec.final()]).toString('ascii');
   return safeGrant(grant)?grant:null;
  }catch{return null;}
 }
 return Object.freeze({seal,open});
}
export function createPgTitleAppSessionStore({runner,cipher,clock=Date.now}={}){
 if(!runner||typeof runner.transaction!=='function'||!cipher||typeof cipher.open!=='function'||typeof cipher.seal!=='function')return null;
 function rowFor(digest,row){
  if(!row)return null;
  const m={digest,subject:row.native_subject,generation:Number(row.admission_generation),createdAt:Number(row.created_ms),expiresAt:Number(row.expires_ms)};
  if(!meta(m)||m.expiresAt<=clock())return null;
  const grant=cipher.open(row.sealed_grant,m);return grant?Object.freeze({...m,grant}):null;
 }
 const columns="native_subject::text,admission_generation,floor(extract(epoch from created_at)*1000)::bigint as created_ms,floor(extract(epoch from expires_at)*1000)::bigint as expires_ms,sealed_grant";
 return Object.freeze({
  async put(m,grant){
   if(!meta(m)||m.expiresAt<=clock()||m.createdAt>clock())return false;
   const encrypted=cipher.seal(m,grant);
   return runner.transaction(async tx=>{
    await tx.query("select pg_advisory_xact_lock(hashtextextended('hardwood-title-app-session-budget-v1',0))");
    await tx.query('delete from '+table+' where expires_at<=clock_timestamp()');
    const total=(await tx.query('select count(*)::int as n from '+table)).rows[0]?.n;
    const own=(await tx.query('select count(*)::int as n from '+table+' where native_subject=$1::uuid',[m.subject])).rows[0]?.n;
    if(!Number.isSafeInteger(total)||total>=128||!Number.isSafeInteger(own)||own>=4)return false;
    const r=await tx.query("insert into "+table+" (session_digest,native_subject,admission_generation,created_at,expires_at,sealed_grant) select decode($1,'hex'),$2::uuid,$3::bigint,$4::timestamptz,$5::timestamptz,$6 where $4::timestamptz<=clock_timestamp() and $5::timestamptz>clock_timestamp() on conflict do nothing returning 1 as written",
     [m.digest,m.subject,m.generation,date(m.createdAt),date(m.expiresAt),encrypted]);
    return r.rows.length===1;
   });
  },
  async read(digest){
   if(typeof digest!=='string'||!hex.test(digest))return null;
   const row=await runner.transaction(async tx=>(await tx.query("select "+columns+" from "+table+" where session_digest=decode($1,'hex') and expires_at>clock_timestamp()",[digest])).rows[0]??null);
   return rowFor(digest,row);
  },
  async remove(digest){
   if(typeof digest!=='string'||!hex.test(digest))return null;
   // Local signout is durable before attempting any remote revocation.
   const row=await runner.transaction(async tx=>(await tx.query("delete from "+table+" where session_digest=decode($1,'hex') returning "+columns,[digest])).rows[0]??null);
   return rowFor(digest,row);
  },
 });
}
