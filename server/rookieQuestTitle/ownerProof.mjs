/** Reuse Hardwood's native verified-user/admission gate in addition to the
 * central contract's fresh password/OTP AMR and exact title issuer checks.
 * An authenticated but unadmitted user cannot link via this alternate route. */
import {createHardwoodPublicBetaIdentityVerifier} from '../sharedLeagueBetaRuntime.mjs';
import {createHardwoodNativeOwnershipVerifier} from './titleNativeOwnership.mjs';
import {HARDWOOD_ISSUER,TITLE_OIDC_STAGE} from './titleOidcClient.mjs';
export function createOwnerOnlyHardwoodProof({mode,publishableKey,internalEmailDigests,fetchImpl=globalThis.fetch,clock=Date.now}={}){
 if(mode!==TITLE_OIDC_STAGE)return null;
 const native=createHardwoodNativeOwnershipVerifier({mode,publishableKey,fetchImpl,clock});
 if(!native)return null;
 const admission=createHardwoodPublicBetaIdentityVerifier({
  projectRef:'xlnejhkwbflismfijwqx',projectUrl:new URL(HARDWOOD_ISSUER).origin,publishableKey,fetchImpl,
  authorization:'verified-approved-invite-v1',authorizationScope:'owner-internal-v1',internalEmailDigests,
 });
 return async token=>{
  try{
   const proof=await native(token);if(!proof)return null;
   const permitted=await admission(token);
   return permitted?.accountId===proof.subject?proof:null;
  }catch{return null;}
 };
}
