/** Staged server-only native Supabase OIDC relying-party adapter.
 * Fixed issuer/endpoints, one confidential Hardwood client, no browser tokens.
 * No route is mounted and no OAuth server/provider is enabled by this module.
 */
import {Buffer} from 'node:buffer';
import {URLSearchParams} from 'node:url';
import {createHash,createPublicKey,verify,timingSafeEqual} from 'node:crypto';
export const CENTRAL_ISSUER='https://uqufkjfpsyskronraszi.supabase.co/auth/v1';
export const HARDWOOD_ISSUER='https://xlnejhkwbflismfijwqx.supabase.co/auth/v1';
export const HARDWOOD_CALLBACK='https://hoop-dynasty-manager.vercel.app/api/auth/rookie-quest/callback';
export const TITLE_OIDC_STAGE='hardwood-oidc-rehearsal-v1';
export const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const opaque=/^[A-Za-z0-9_-]{43}$/;
export const sha256=value=>createHash('sha256').update(value,'utf8').digest('hex');
export const pkce=value=>createHash('sha256').update(value,'utf8').digest('base64url');
const same=(a,b)=>typeof a==='string'&&typeof b==='string'&&a.length===b.length&&timingSafeEqual(Buffer.from(a),Buffer.from(b));
const fail=()=>new Error('Rookie Quest identity was not verified.');
function parsePart(raw){
 if(!/^[A-Za-z0-9_-]+$/.test(raw))throw fail();
 const bytes=Buffer.from(raw,'base64url');if(bytes.toString('base64url')!==raw)throw fail();
 const obj=JSON.parse(bytes.toString('utf8'));
 if(!obj||Array.isArray(obj)||typeof obj!=='object')throw fail();return obj;
}
function decodeAndVerify(jwt,jwks){
 if(typeof jwt!=='string'||jwt.length>16000)throw fail();
 const [h,p,s,...other]=jwt.split('.');
 if(!h||!p||!s||other.length)throw fail();
 const header=parsePart(h),claims=parsePart(p);
 if(typeof header.kid!=='string'||header.kid.length>128||!['RS256','ES256'].includes(header.alg)||
    header.crit!==undefined||header.jku!==undefined||header.jwk!==undefined||header.x5u!==undefined)throw fail();
 if(!Array.isArray(jwks?.keys)||jwks.keys.length>32)throw fail();
 const keys=jwks.keys.filter(key=>key?.kid===header.kid);
 if(keys.length!==1)throw fail();
 const key=keys[0];
 if((key.alg!==undefined&&key.alg!==header.alg)||(key.use!==undefined&&key.use!=='sig')||
  (key.key_ops!==undefined&&(!Array.isArray(key.key_ops)||!key.key_ops.includes('verify')))||
  (header.alg==='ES256'&&(key.kty!=='EC'||key.crv!=='P-256'))||(header.alg==='RS256'&&key.kty!=='RSA')||
  ['d','p','q','dp','dq','qi','oth','k'].some(field=>key[field]!==undefined))throw fail();
 const publicKey=createPublicKey({key,format:'jwk'});
 if(header.alg==='RS256'&&(!publicKey.asymmetricKeyDetails?.modulusLength||publicKey.asymmetricKeyDetails.modulusLength<2048))throw fail();
 if(!/^[A-Za-z0-9_-]+$/.test(s))throw fail();
 const signature=Buffer.from(s,'base64url');
 if(signature.toString('base64url')!==s||(header.alg==='ES256'&&signature.length!==64))throw fail();
 const options=header.alg==='ES256'?{key:publicKey,dsaEncoding:'ieee-p1363'}:publicKey;
 if(!verify('sha256',Buffer.from(h+'.'+p),options,signature))throw fail();
 return claims;
}
function singleAudience(actual,expected){return actual===expected||(Array.isArray(actual)&&actual.length===1&&actual[0]===expected);}
function commonClaims(claims,now,createdAt){
 if(claims.iss!==CENTRAL_ISSUER||!uuid.test(claims.sub)||!Number.isSafeInteger(claims.iat)||
  !Number.isSafeInteger(claims.exp)||claims.iat>now+10||claims.iat<Math.floor(createdAt/1000)-10||
  claims.exp<=now||claims.exp<=claims.iat||claims.exp-claims.iat>3660||
  (claims.nbf!==undefined&&(!Number.isSafeInteger(claims.nbf)||claims.nbf>now)))throw fail();
}
function tokenValue(token){return typeof token==='string'&&token.length<=16000&&/^[A-Za-z0-9._-]+$/.test(token);}
async function json(response){
 if(!response.ok||!response.headers.get('content-type')?.includes('application/json'))throw fail();
 const raw=await response.text();if(raw.length>65536)throw fail();
 return JSON.parse(raw);
}
/** Server-only independent proof verification, used by both the title exchange
 * and central backchannel. Same exact claim checks as the original OIDC client. */
export function createCentralOidcProofVerifier({mode,clientId,fetchImpl=globalThis.fetch,clock=Date.now}={}){
 if(mode!==TITLE_OIDC_STAGE||typeof clientId!=='string'||!uuid.test(clientId)||typeof fetchImpl!=='function')return null;
 return async function verifyProof({idToken,accessToken,nonce,createdAt}={}){
  try{
   if(!tokenValue(idToken)||!tokenValue(accessToken)||typeof nonce!=='string'||!opaque.test(nonce)||!Number.isSafeInteger(createdAt)||
     createdAt>clock()+10000||createdAt<clock()-300000)throw fail();
   const tokens={id_token:idToken,access_token:accessToken};
   const options={redirect:'error',signal:globalThis.AbortSignal.timeout(10000)};
   const jwks=await json(await fetchImpl(CENTRAL_ISSUER+'/.well-known/jwks.json',{...options,headers:{Accept:'application/json'}}));
   const identity=decodeAndVerify(tokens.id_token,jwks),access=decodeAndVerify(tokens.access_token,jwks),now=Math.floor(clock()/1000);
   commonClaims(identity,now,createdAt);commonClaims(access,now,createdAt);
   if(!singleAudience(identity.aud,clientId)||(identity.azp!==undefined&&identity.azp!==clientId)||
     !same(identity.nonce,nonce)||!Number.isSafeInteger(identity.auth_time)||identity.auth_time>now+10||
     identity.auth_time>identity.iat+10||identity.auth_time<0||
     !singleAudience(access.aud,'authenticated')||access.client_id!==clientId||access.role!=='authenticated'||
     access.is_anonymous!==false||access.sub!==identity.sub||!uuid.test(access.session_id))throw fail();
   // Provider independently validates the exchanged access token; compare the
   // stable subject, never an email/name, and discard every raw token.
   const user=await json(await fetchImpl(CENTRAL_ISSUER+'/oauth/userinfo',{...options,headers:{Authorization:'Bearer '+tokens.access_token,Accept:'application/json'}}));
   if(user.sub!==identity.sub)throw fail();
   return Object.freeze({issuer:CENTRAL_ISSUER,subject:identity.sub.toLowerCase(),sessionId:access.session_id.toLowerCase(),authAt:identity.auth_time*1000,expiresAt:Math.min(identity.exp,access.exp)*1000});
  }catch{throw fail();}
 };
}
export function createNativeRookieOidcClient({mode,clientId,clientSecret,fetchImpl=globalThis.fetch,clock=Date.now}={}){
 // Not a production activation switch. Only a staged injected relying-party
 // adapter, with a reviewed durable flow store, can run this contract.
 if(mode!==TITLE_OIDC_STAGE||!uuid.test(clientId)||typeof clientSecret!=='string'||
    !/^[\x21-\x7e]{16,256}$/.test(clientSecret)||typeof fetchImpl!=='function')return null;
 const verifyProof=createCentralOidcProofVerifier({mode,clientId,fetchImpl,clock});
 const authorization=({state,nonce,verifier})=>{
   if(![state,nonce,verifier].every(v=>typeof v==='string'&&opaque.test(v)))throw fail();
   const url=new URL(CENTRAL_ISSUER+'/oauth/authorize');
   for(const [key,value] of Object.entries({response_type:'code',client_id:clientId,redirect_uri:HARDWOOD_CALLBACK,
    scope:'openid',state,nonce,code_challenge:pkce(verifier),code_challenge_method:'S256'}))url.searchParams.set(key,value);
   return url.toString();
 };
 async function exchangeVerified({code,nonce,verifier,createdAt},handoff){
  try{
   if(typeof code!=='string'||! /^[A-Za-z0-9._~-]{16,256}$/.test(code)||!opaque.test(nonce)||!opaque.test(verifier)||!Number.isSafeInteger(createdAt))throw fail();
   const params=new URLSearchParams({grant_type:'authorization_code',code,redirect_uri:HARDWOOD_CALLBACK,code_verifier:verifier});
   const options={redirect:'error',signal:globalThis.AbortSignal.timeout(10000)};
   const tokens=await json(await fetchImpl(CENTRAL_ISSUER+'/oauth/token',{...options,method:'POST',headers:{
    Authorization:'Basic '+Buffer.from(clientId+':'+clientSecret).toString('base64'),'Content-Type':'application/x-www-form-urlencoded',Accept:'application/json'},body:params.toString()}));
   if(!tokenValue(tokens.id_token)||!tokenValue(tokens.access_token)||String(tokens.token_type).toLowerCase()!=='bearer')throw fail();
   const proof={idToken:tokens.id_token,accessToken:tokens.access_token,nonce,createdAt};
   const identity=await verifyProof(proof);
   // A trusted title-server callback can send the proof directly to the
   // central authenticated backchannel. Never return proof to a browser or
   // persist these raw tokens; existing exchange returns identity only.
   return handoff?await handoff(identity,proof):identity;
  }catch{throw fail();}
 }
 return Object.freeze({authorization,exchange:args=>exchangeVerified(args),exchangeForBackchannel:(args,handoff)=>{if(typeof handoff!=='function')throw fail();return exchangeVerified(args,handoff);}});
}
