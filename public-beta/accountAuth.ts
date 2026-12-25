import {createClient,type User} from '@supabase/supabase-js';
import {type ExistingAccountAuth} from '../private-trial/trialAuth';
import {betaPrivacyNoticeVersion,betaPrivacyScope} from './privacyNotice';

export const accountMode='verified-approved-invite-v1' as const;
export type PublicBetaConfig={accountMode:typeof accountMode;privacyScope:typeof betaPrivacyScope;supabaseUrl:string;publishableKey:string;apiBasePath:'/api/private-league';timedDaysAvailable:false;writeMode:'readonly'|'safe';supportEmail:string;admissionsOpen:boolean};
export function validPublicBetaConfig(v:unknown):v is PublicBetaConfig{
 if(!v||typeof v!=='object')return false;
 const c=v as Partial<PublicBetaConfig>;
 return c.accountMode===accountMode&&c.privacyScope===betaPrivacyScope&&typeof c.supabaseUrl==='string'&&/^https:\/\/[a-z0-9]{20}\.supabase\.co$/.test(c.supabaseUrl)&&
 typeof c.publishableKey==='string'&&/^sb_publishable_[a-zA-Z0-9_-]{20,200}$/.test(c.publishableKey)&&c.apiBasePath==='/api/private-league'&&c.timedDaysAvailable===false&&['readonly','safe'].includes(c.writeMode??'')&&typeof c.supportEmail==='string'&&validEmail(c.supportEmail)&&typeof c.admissionsOpen==='boolean';
}
export const validEmail=(s:string)=>s.length<=254&&/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s);
export type Callback={kind:'email'|'recovery';tokenHash:string};
export const validPassword=(s:string)=>s.length>=12&&s.length<=128;
export function readCallback(href:string,origin:string):Callback|null{
 try{
  const u=new URL(href);if(u.origin!==origin||u.pathname!=='/'||u.search||u.username||u.password)return null;
  const fields=[...new URLSearchParams(u.hash.slice(1))];if(fields.length!==2||new Set(fields.map(x=>x[0])).size!==2||fields.some(x=>!['type','token_hash'].includes(x[0])))return null;
  const p=new URLSearchParams(u.hash.slice(1)),kind=p.get('type'),tokenHash=p.get('token_hash');
  if((kind!=='email'&&kind!=='recovery')||!tokenHash||! /^[A-Za-z0-9_-]{32,256}$/.test(tokenHash))return null;
  return {kind,tokenHash};
 }catch{return null}
}
export function callbackOrigin(origin:string){
 const u=new URL(origin);if(u.origin!==origin||!['https:','http:'].includes(u.protocol)||u.protocol==='http:'&&!['localhost','127.0.0.1'].includes(u.hostname))throw Error('Canonical account origin required');
 return origin+'/';
}
const confirmed=(u:User|null|undefined)=>!!u&&u.is_anonymous===false&&!!u.email_confirmed_at;
export type PublicAccountAuth=ExistingAccountAuth&{
 register(email:string,password:string,adult:boolean):Promise<void>;
 requestReset(email:string):Promise<void>;
 resend(email:string):Promise<void>;
 confirm(callback:Callback):Promise<boolean>;
 beginRecovery(callback:Callback):Promise<boolean>;
 changePassword(password:string,repeat:string):Promise<boolean>;
 cancel():Promise<void>;
};
/** Only memory storage. Callback token hash appears in a fragment (never server query),
 * is consumed once on an explicit click, and never becomes a campaign transport.
 * Every campaign request still calls the server's independently verified identity gate. */
export function createPublicAccountAuth(url:string,key:string,origin:string,fetchImpl?:typeof fetch):PublicAccountAuth{
 const redirect=callbackOrigin(origin);
 const sdk=createClient(url,key,{auth:{persistSession:false,autoRefreshToken:true,detectSessionInUrl:false,flowType:'implicit'},...(fetchImpl?{global:{fetch:fetchImpl}}:{})});
 let phase:'idle'|'signed-in'|'recovery'='idle',generation=0,recoveryAccount:string|null=null,locked=false;
 const invalidate=()=>{phase='idle';recoveryAccount=null;generation++};
 async function signOut(scope:'local'|'global'='local'){
  invalidate();try{await sdk.auth.signOut({scope})}catch{/* memory transport remains blocked */}
 }
 async function verified(){const {data,error}=await sdk.auth.getUser();return !error&&confirmed(data.user)?data.user:null;}
 const guard=async<T>(work:()=>Promise<T>,fallback:T):Promise<T>=>{if(locked)return fallback;locked=true;try{return await work()}catch{return fallback}finally{locked=false}};
 return {
  async signIn(email,password){return guard(async()=>{await signOut();const attempt=generation; if(!validEmail(email)||!password||password.length>128)return false;
   const {data,error}=await sdk.auth.signInWithPassword({email,password});if(error||!data.session||attempt!==generation)return false;
   const user=await verified();if(!user||attempt!==generation){await signOut();return false}
   phase='signed-in';return true;
  },false)},
  async getToken(){if(phase!=='signed-in')return null;const attempt=generation;const {data,error}=await sdk.auth.getSession();return phase==='signed-in'&&attempt===generation&&!error?data.session?.access_token??null:null;},
  async register(email,password,adult){if(!validEmail(email)||!validPassword(password)||adult!==true)return;
   await guard(async()=>{await signOut();const {data}=await sdk.auth.signUp({email,password,options:{emailRedirectTo:redirect,data:{hardwood_adult_declaration:true,hardwood_beta_notice_version:betaPrivacyNoticeVersion,hardwood_beta_notice_scope:betaPrivacyScope}}});
    // Autoconfirm misconfiguration never grants a campaign session.
    if(data.session)await signOut();},undefined);
  },
  async requestReset(email){if(!validEmail(email))return;await guard(async()=>{await signOut();await sdk.auth.resetPasswordForEmail(email,{redirectTo:redirect});},undefined)},
  async resend(email){if(!validEmail(email))return;await guard(async()=>{await signOut();await sdk.auth.resend({type:'signup',email,options:{emailRedirectTo:redirect}});},undefined)},
  async confirm(callback){if(callback.kind!=='email')return false;return guard(async()=>{await signOut();const attempt=generation;const {error}=await sdk.auth.verifyOtp({token_hash:callback.tokenHash,type:'email'});const user=!error&&attempt===generation?await verified():null;await signOut();return !!user;},false)},
  async beginRecovery(callback){if(callback.kind!=='recovery')return false;return guard(async()=>{await signOut();const attempt=generation;const {error}=await sdk.auth.verifyOtp({token_hash:callback.tokenHash,type:'recovery'});const user=!error?await verified():null;
   if(!user||attempt!==generation){await signOut();return false}phase='recovery';recoveryAccount=user.id;return true;},false)},
  async changePassword(password,repeat){if(!validPassword(password)||password!==repeat||phase!=='recovery'||!recoveryAccount)return false;
   return guard(async()=>{const attempt=generation,id=recoveryAccount;const user=await verified();if(!user||user.id!==id||attempt!==generation||phase!=='recovery'){await signOut();return false}
    const {data,error}=await sdk.auth.updateUser({password});if(error||data.user?.id!==id||attempt!==generation)return false;
    // Invalidate old refresh sessions, then force ordinary sign in again.
    await signOut('global');return true;},false)
  },
  async signOut(){await signOut();},
  async cancel(){await signOut();},
  onSignedOut(listener){const {data}=sdk.auth.onAuthStateChange(event=>{if(event==='SIGNED_OUT'&&phase!=='idle'){invalidate();listener()}});return()=>data.subscription.unsubscribe()},
 };
}
