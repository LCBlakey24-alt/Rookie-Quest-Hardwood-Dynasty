/** Verify the existing Hardwood identity with its own native auth provider.
 * Input is a server-derived current title session credential, never a browser
 * supplied user ID. It is not a Rookie Quest token and cannot be interchanged.
 */
import {Buffer} from 'node:buffer';
import {HARDWOOD_ISSUER,uuid,TITLE_OIDC_STAGE} from './titleOidcClient.mjs';
export function createHardwoodNativeOwnershipVerifier({mode,publishableKey,fetchImpl=globalThis.fetch,clock=Date.now}={}){
 if(mode!==TITLE_OIDC_STAGE||typeof publishableKey!=='string'||!/^sb_publishable_[A-Za-z0-9_-]+$/.test(publishableKey)||typeof fetchImpl!=='function')return null;
 return async function verifyFreshTitleSession(serverAccessToken){
  try{
   if(typeof serverAccessToken!=='string'||serverAccessToken.length>16000)return null;
   const parts=serverAccessToken.split('.');if(parts.length!==3||parts.some(p=>!/^[A-Za-z0-9_-]+$/.test(p)))return null;
   const claims=JSON.parse(Buffer.from(parts[1],'base64url').toString('utf8')),now=Math.floor(clock()/1000);
   if(claims.iss!==HARDWOOD_ISSUER||claims.aud!=='authenticated'||claims.role!=='authenticated'||
    claims.is_anonymous!==false||!uuid.test(claims.sub)||!uuid.test(claims.session_id)||
    !Number.isSafeInteger(claims.iat)||claims.iat>now+10||!Number.isSafeInteger(claims.exp)||claims.exp<=now||
    !Array.isArray(claims.amr)||claims.amr.length>16)return null;
   // Refreshed JWT iat is NOT fresh authentication. Require an original
   // password/OTP authentication event on the provider-verified token.
   const events=claims.amr.filter(e=>['password','otp'].includes(e?.method)&&Number.isSafeInteger(e.timestamp)&&e.timestamp<=now+10);
   const authTime=Math.max(...events.map(e=>e.timestamp));
   if(!Number.isFinite(authTime)||authTime<now-300||authTime>claims.iat+10)return null;
   const response=await fetchImpl(HARDWOOD_ISSUER+'/user',{method:'GET',redirect:'error',signal:globalThis.AbortSignal.timeout(10000),
    headers:{apikey:publishableKey,Authorization:'Bearer '+serverAccessToken,Accept:'application/json'}});
   if(!response.ok||!response.headers.get('content-type')?.includes('application/json'))return null;
   const raw=await response.text();if(raw.length>65536)return null;
   const user=JSON.parse(raw);
   if(user.id!==claims.sub||user.role!=='authenticated'||user.is_anonymous===true||typeof user.email_confirmed_at!=='string'||
    !Number.isFinite(Date.parse(user.email_confirmed_at)))return null;
   return Object.freeze({issuer:HARDWOOD_ISSUER,subject:claims.sub.toLowerCase(),sessionId:claims.session_id.toLowerCase(),authAt:authTime*1000,expiresAt:claims.exp*1000});
  }catch{return null;}
 };
}
