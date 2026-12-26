/** Read-only title-owned app session rehearsal. Independent current native
 * admission evidence AND verified central lease are mandatory for every
 * issuance and protected read. No native JWT, admin access or write adapter. */
import {randomBytes} from 'node:crypto';
import {HARDWOOD_ISSUER,TITLE_OIDC_STAGE,opaque,uuid,sha256} from './titleOidcClient.mjs';
const denied=()=>({status:'denied'});
const safeOpaque=v=>typeof v==='string'&&opaque.test(v);
const exactIdentity=(v,subject)=>v?.issuer===HARDWOOD_ISSUER&&v.subject===subject&&typeof subject==='string'&&uuid.test(subject);
const validAdmission=(v,subject,now)=>v?.subject===subject&&Number.isSafeInteger(v.generation)&&v.generation>0&&
 Number.isSafeInteger(v.verifiedAt)&&v.verifiedAt<=now&&v.verifiedAt>=now-30000&&Number.isSafeInteger(v.expiresAt)&&
 v.expiresAt>now&&v.expiresAt<=v.verifiedAt+30000;
const unchanged=(a,row)=>a?.digest===row.digest&&a.subject===row.subject&&a.generation===row.generation&&a.createdAt===row.createdAt&&a.expiresAt===row.expiresAt&&a.grant===row.grant;
function project(value){
 if(!value||!Array.isArray(value.campaigns)||value.campaigns.length>25||
    (value.nextCursor!==null&&(typeof value.nextCursor!=='string'||!uuid.test(value.nextCursor))))throw Error('Title projection unavailable');
 const campaigns=value.campaigns.map(v=>{
  if(typeof v?.worldId!=='string'||!uuid.test(v.worldId)||!['lobby','match','complete'].includes(v.phase)||
    !Number.isSafeInteger(v.revision)||v.revision<0||!['rookie','standard','veteran'].includes(v.difficulty)||
    typeof v.isHost!=='boolean'||(v.clubId!==null&&typeof v.clubId!=='string'))throw Error('Title projection unavailable');
  return {worldId:v.worldId,phase:v.phase,revision:v.revision,difficulty:v.difficulty,isHost:v.isHost,clubId:v.clubId};
 });
 return {campaigns,nextCursor:value.nextCursor};
}
export function createTitleAppSessionService({mode,authorityConfirmed=false,verifyAdmission,store,backchannel,readOwnCampaigns,clock=Date.now}={}){
 if(mode!==TITLE_OIDC_STAGE||authorityConfirmed!==true||typeof verifyAdmission!=='function'||
  !store||!['put','read','remove'].every(k=>typeof store[k]==='function')||typeof backchannel!=='function'||
  typeof readOwnCampaigns!=='function')return null;
 async function lease(grant,subject,hardExpiry){
  const result=await backchannel({action:'introspect-title-grant',grant,nativeSubject:subject}),now=clock();
  if(result?.status!=='active'||!exactIdentity(result.titleIdentity,subject)||!Number.isSafeInteger(result.leaseExpiresAt)||
    result.leaseExpiresAt<=now||result.leaseExpiresAt>now+30000||hardExpiry<=now)return null;
  return Math.min(result.leaseExpiresAt,hardExpiry);
 }
 async function revoke(row){
  try{return (await backchannel({action:'revoke-title-grant',grant:row.grant,nativeSubject:row.subject}))?.status==='revoked';}
  catch{return false;}
 }
 async function invalidate(digest,row){
  try{await store.remove(digest);}catch{/* fail closed even if storage unavailable */}
  if(row)await revoke(row);
  return denied();
 }
 async function issue(issued){
  let row;
  try{
   const now=clock(),subject=issued?.titleIdentity?.subject,grant=issued?.grant,expiresAt=issued?.expiresAt;
   if(issued?.status!=='grant-issued'||!safeOpaque(grant)||!exactIdentity(issued.titleIdentity,subject)||
    !Number.isSafeInteger(expiresAt)||expiresAt<=now+1000||expiresAt>now+300000)return denied();
   row={grant,subject};
   const first=await verifyAdmission(subject);
   if(!validAdmission(first,subject,clock())||!await lease(grant,subject,expiresAt)){await revoke(row);return denied();}
   const again=await verifyAdmission(subject),createdAt=clock();
   if(!validAdmission(again,subject,createdAt)||again.generation!==first.generation||expiresAt<=createdAt+1000){await revoke(row);return denied();}
   const sessionToken=randomBytes(32).toString('base64url'),digest=sha256(sessionToken);
   row={digest,subject,generation:again.generation,grant,createdAt,expiresAt};
   if(!await store.put({digest,subject,generation:row.generation,createdAt,expiresAt},grant)){await revoke(row);return denied();}
   // Recheck both authorities and committed session after insertion. This
   // denies concurrent admission change, central revoke or local logout.
   const finalLease=await lease(grant,subject,expiresAt),final=await verifyAdmission(subject),stored=await store.read(digest);
   if(!finalLease||!validAdmission(final,subject,clock())||final.generation!==row.generation||!unchanged(stored,row)||
    Math.min(finalLease,final.expiresAt)<=clock())return invalidate(digest,row);
   return {status:'title-session-issued',sessionToken,expiresAt};
  }catch{if(row?.digest)return invalidate(row.digest,row);if(row)await revoke(row);return denied();}
 }
 async function campaigns(sessionToken){
  if(!safeOpaque(sessionToken))return denied();
  const digest=sha256(sessionToken);let row;
  try{
   row=await store.read(digest);if(!row)return denied();
   const first=await verifyAdmission(row.subject);
   if(!validAdmission(first,row.subject,clock())||first.generation!==row.generation||!await lease(row.grant,row.subject,row.expiresAt))
    return invalidate(digest,row);
   const beforeRead=await verifyAdmission(row.subject),beforeSession=await store.read(digest);
   if(!validAdmission(beforeRead,row.subject,clock())||beforeRead.generation!==row.generation||!unchanged(beforeSession,row))return invalidate(digest,row);
   const value=project(await readOwnCampaigns(row.subject));
   // Do not return a projection fetched during an async revoke, generation
   // change or logout. Re-inspect central after the scoped read.
   const lastLease=await lease(row.grant,row.subject,row.expiresAt),last=await verifyAdmission(row.subject),still=await store.read(digest);
   if(!lastLease||!validAdmission(last,row.subject,clock())||last.generation!==row.generation||!unchanged(still,row)||
    Math.min(lastLease,last.expiresAt)<=clock())return invalidate(digest,row);
   return {status:'signed-in',...value};
  }catch{return invalidate(digest,row);}
 }
 async function logout(sessionToken){
  if(!safeOpaque(sessionToken))return {status:'signed-out',centralRevoked:false};
  try{
   const removed=await store.remove(sha256(sessionToken));
   return {status:'signed-out',centralRevoked:removed?await revoke(removed):false};
  }catch{return {status:'denied'};}
 }
 return Object.freeze({issue,campaigns,logout});
}
