import {trialPort,apiBasePath} from '../private-trial/hostCore.mjs';
import {privateLeaguePoolOptions} from '../server/sharedLeaguePrivateService.mjs';
const refPattern=/^[a-z0-9]{20}$/;
/** No reference to private or solo credential variables. Every enabled deployment
 * explicitly attests its isolated league schema, email and privacy settings. */
export function parsePublicBetaConfig(env={}){
 if(env.HC_PUBLIC_BETA_ENABLED!=='1')return {enabled:false};
 try{
  const origin=env.HC_PUBLIC_BETA_ORIGIN,u=new URL(origin);
  if(u.origin!==origin||u.protocol!=='https:'||u.username||u.password||u.search||u.hash||u.pathname!=='/')throw Error();
  const projectRef=env.HC_PUBLIC_BETA_PROJECT_REF,key=env.HC_PUBLIC_BETA_PUBLISHABLE_KEY;
  // Reuse existing dedicated Hardwood Auth project; isolate the league schema and login.
  if(typeof projectRef!=='string'||!refPattern.test(projectRef)||projectRef!==env.HC_PUBLIC_BETA_EXPECTED_HARDWOOD_PROJECT_REF||
     typeof key!=='string'||!/^sb_publishable_[A-Za-z0-9_-]{20,200}$/.test(key))throw Error();
  // Only the isolated owner smoke can be enabled by this candidate. A future
  // adult beta requires a separate reviewed rollout; this is not that gate.
  if(env.HC_PUBLIC_BETA_SCOPE!=='owner-internal-v1'||env.HC_PUBLIC_BETA_INTERNAL_PRIVACY_REVIEWED!=='1'||
     env.HC_PUBLIC_BETA_PRIVACY_REVIEWED==='1'||env.HC_PUBLIC_BETA_AUTH_CONFIG_VERIFIED!=='1'||env.HC_PUBLIC_BETA_SCHEMA_VERIFIED!=='1')throw Error();
  const internalEmailDigests=(env.HC_PUBLIC_BETA_INTERNAL_EMAIL_DIGESTS??'').split(',');
  if(internalEmailDigests.length!==2||new Set(internalEmailDigests).size!==2||internalEmailDigests.some(x=>! /^[a-f0-9]{64}$/.test(x)))throw Error();
  const admissionsOpen=env.HC_PUBLIC_BETA_ADMISSIONS_OPEN==='1';
  if(admissionsOpen&&(env.HC_PUBLIC_BETA_ADMISSION_HOOK_VERIFIED!=='1'||env.HC_PUBLIC_BETA_INTERNAL_SLOTS_VERIFIED!=='1'))throw Error();
  const writeMode=env.HC_PUBLIC_BETA_WRITE_MODE??'readonly';
  if(!['readonly','safe'].includes(writeMode)||(writeMode==='safe'&&env.HC_PUBLIC_BETA_BACKUP_READY!=='1'))throw Error();
  const supportEmail=env.HC_PUBLIC_BETA_SUPPORT_EMAIL;if(typeof supportEmail!=='string'||supportEmail.length>254||!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(supportEmail))throw Error();
  const transport=env.HC_PUBLIC_BETA_DB_TRANSPORT;if(!['direct','session-pooler'].includes(transport))throw Error();
  const database={transport,host:transport==='session-pooler'?env.HC_PUBLIC_BETA_DB_POOLER_HOST:'db.'+projectRef+'.supabase.co',port:5432,database:'postgres',user:env.HC_PUBLIC_BETA_DB_USER,password:env.HC_PUBLIC_BETA_DB_PASSWORD,ca:env.HC_PUBLIC_BETA_DB_CA};
  privateLeaguePoolOptions(database,projectRef);
  const login=transport==='session-pooler'?database.user.slice(0,-projectRef.length-1):database.user;
  if(!/^hardwood_public_beta_[a-z0-9_]{3,32}$/.test(login))throw Error();
  const projectUrl='https://'+projectRef+'.supabase.co';
  return {enabled:true,origin,port:trialPort(env.PORT??'10000'),database,writeMode,
   auth:{projectRef,projectUrl,publishableKey:key,authorization:'verified-approved-invite-v1',authorizationScope:'owner-internal-v1',internalEmailDigests},
   publicConfig:{accountMode:'verified-approved-invite-v1',privacyScope:'owner-internal-v1',supabaseUrl:projectUrl,publishableKey:key,apiBasePath,timedDaysAvailable:false,writeMode,supportEmail,admissionsOpen}};
 }catch{throw Error('Explicit isolated public beta configuration is incomplete')}
}
