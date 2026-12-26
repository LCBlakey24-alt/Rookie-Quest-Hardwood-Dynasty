/** Title-local private SQL store; no connection to the central Website DB.
 * Atomic DELETE ... RETURNING is the one-use claim. The claimant cannot
 * consume another browser's state, expired code or different operation kind.
 */
import {validTitleAttempt} from './titleAttemptCipher.mjs';
const hex=/^[a-f0-9]{64}$/;
const table='rq_title_oidc_internal.attempts';
const date=value=>new Date(value).toISOString();
export function createPostgresTitleAttemptStore({runner,cipher,clock=Date.now}={}){
 if(!runner||typeof runner.transaction!=='function'||!cipher||typeof cipher.seal!=='function'||typeof cipher.open!=='function')return null;
 async function put(digest,row){
  if(!validTitleAttempt(digest,row)||row.expiresAt<=clock()||row.createdAt>clock())return false;
  const sealed=cipher.seal(digest,row);
  return runner.transaction(async tx=>{
   // Bound the isolated realm even if a caller discards browser cookies.
   // This is capacity protection, not public abuse/rate-limit approval.
   await tx.query("select pg_advisory_xact_lock(hashtextextended('hardwood-title-attempt-budget-v1',0))");
   // Expired payloads need not survive beyond the next successful insert.
   await tx.query('delete from '+table+' where expires_at<=clock_timestamp()');
   const total=(await tx.query('select count(*)::int as n from '+table+' where expires_at>clock_timestamp()')).rows[0]?.n;
   if(!Number.isSafeInteger(total)||total>=128)return false;
   // Serialize per browser to cap retained outstanding attempts. The digest
   // is random, state-specific; the separate browser digest is only metadata.
   await tx.query('select pg_advisory_xact_lock(hashtextextended($1::text,0))',[row.binding]);
   const count=(await tx.query('select count(*)::int as n from '+table+' where browser_digest=decode($1,\'hex\') and expires_at>clock_timestamp()',[row.binding])).rows[0]?.n;
   if(!Number.isSafeInteger(count)||count>=8)return false;
   const result=await tx.query(`insert into ${table}
    (attempt_digest,browser_digest,kind,created_at,expires_at,sealed_payload)
    select decode($1,'hex'),decode($2,'hex'),$3,$4::timestamptz,$5::timestamptz,$6
    where $4::timestamptz<=clock_timestamp() and $5::timestamptz>clock_timestamp()
    on conflict do nothing returning 1 as written`,[digest,row.binding,row.kind,date(row.createdAt),date(row.expiresAt),sealed]);
   return result.rows.length===1;
  });
 }
 async function claim(digest,binding,kind){
  if(typeof digest!=='string'||!hex.test(digest)||typeof binding!=='string'||!hex.test(binding)||!['oauth','confirm'].includes(kind))return null;
  const result=await runner.transaction(async tx=>(await tx.query(`delete from ${table}
   where attempt_digest=decode($1,'hex') and browser_digest=decode($2,'hex') and kind=$3
     and expires_at>clock_timestamp()
   returning sealed_payload, floor(extract(epoch from created_at)*1000)::bigint as created_ms,
     floor(extract(epoch from expires_at)*1000)::bigint as expires_ms`,[digest,binding,kind])).rows[0]??null);
  if(!result)return null;
  const expiresAt=Number(result.expires_ms),createdAt=Number(result.created_ms);
  if(!Number.isSafeInteger(expiresAt)||!Number.isSafeInteger(createdAt)||expiresAt<=clock())return null;
  // Cipher failure still leaves the proof consumed; never reinsert on error.
  return cipher.open(result.sealed_payload,{digest,binding,kind,createdAt,expiresAt});
 }
 return Object.freeze({put,claim});
}
