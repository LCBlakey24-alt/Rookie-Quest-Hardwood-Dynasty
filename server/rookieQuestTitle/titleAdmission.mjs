/** Narrow title-local admission evidence reader. No native Auth table,
 * admin credential, admission writer or automatic user provisioning. Missing
 * separately verified actual native status source must deny in production. */
import {uuid} from './titleOidcClient.mjs';
import {listPrivateCampaigns} from '../sharedLeagueBetaRuntime.mjs';
import {scopePublicLeaguePool} from '../publicLeagueNamespace.mjs';
export function createTitleAdmissionVerifier({runner,authorityConfirmed=false,clock=Date.now}={}){
 if(authorityConfirmed!==true||!runner||typeof runner.transaction!=='function')return null;
 return async subject=>{
  try{
   if(typeof subject!=='string'||!uuid.test(subject))return null;
   const row=await runner.transaction(async tx=>{
    await tx.query("select set_config('rq_title.subject',$1,true)",[subject]);
    return (await tx.query("select native_subject::text,status,generation,floor(extract(epoch from verified_at)*1000)::bigint as verified_ms,floor(extract(epoch from evidence_until)*1000)::bigint as until_ms from rq_title_app_internal.admission_evidence where native_subject=$1::uuid and verified_at<=clock_timestamp() and evidence_until>clock_timestamp()",[subject])).rows[0]??null;
   });
   const now=clock(),generation=Number(row?.generation),verifiedAt=Number(row?.verified_ms),expiresAt=Number(row?.until_ms);
   if(!row||row.native_subject!==subject||row.status!=='approved'||!Number.isSafeInteger(generation)||generation<1||
    !Number.isSafeInteger(verifiedAt)||verifiedAt>now||verifiedAt<now-30000||!Number.isSafeInteger(expiresAt)||expiresAt<=now||expiresAt>verifiedAt+30000)return null;
   return Object.freeze({subject,generation,verifiedAt,expiresAt});
  }catch{return null;}
 };
}
export function createOwnCampaignProjection({runner}={}){
 if(!runner||typeof runner.transaction!=='function')return null;
 // Reuse the existing summary-only implementation on a distinct read-only
 // connection whose role has row policy bound to this exact subject.
 return async subject=>{
  if(typeof subject!=='string'||!uuid.test(subject))throw Error('Title account unavailable');
  return runner.transaction(async tx=>{
   await tx.query("select set_config('rq_title.subject',$1,true)",[subject]);
   const singleTransactionPool={async connect(){return {query:(sql,params)=>tx.query(sql,params),release(){/* outer transaction owns connection */}}}};
   return listPrivateCampaigns(scopePublicLeaguePool(singleTransactionPool),subject,null);
  });
 };
}
