import {createSharedLeagueClient} from '../src/game/sharedLeagueClient';
export type TrialWriteMode='readonly'|'safe'|'live';
export type TrialPublicConfig={supabaseUrl:string;publishableKey:string;apiBasePath:'/api/private-league';timedDaysAvailable:false;writeMode:TrialWriteMode};
export type ExistingAccountAuth={
 signIn(email:string,password:string):Promise<boolean>;
 getToken():Promise<string|null>;
 signOut():Promise<void>;
 onSignedOut(listener:()=>void):()=>void;
};
export function validTrialConfig(v:unknown):v is TrialPublicConfig{
 if(!v||typeof v!=='object')return false;
 const c=v as Partial<TrialPublicConfig>;
 return typeof c.supabaseUrl==='string'&&/^https:\/\/[a-z0-9]{20}\.supabase\.co$/.test(c.supabaseUrl)&&
  typeof c.publishableKey==='string'&&/^sb_publishable_[a-zA-Z0-9_-]{20,200}$/.test(c.publishableKey)&&
  c.apiBasePath==='/api/private-league'&&c.timedDaysAvailable===false&&['readonly','safe','live'].includes(c.writeMode??'');
}
/** Auth is memory-only. A successful password login is not sufficient:
 * the private campaign-list endpoint must also verify the account allowlist.
 * A sign-out/error instantly cuts off token delivery, even if SDK logout fails. */
export function createTrialSession(auth:ExistingAccountAuth,fetchImpl:typeof fetch=fetch){
 let allowed=false,epoch=0;
 const client=createSharedLeagueClient({basePath:'/api/private-league',fetchImpl,getToken:async()=>allowed?auth.getToken():null});
 return {
  client,
  async signIn(email:string,password:string){
   const attempt=++epoch;allowed=false;
   try{
    if(!await auth.signIn(email,password)||attempt!==epoch)return false;
    allowed=true;await client.campaigns();
    if(attempt!==epoch){allowed=false;return false}
    return true;
   }catch{
    if(attempt===epoch){allowed=false;try{await auth.signOut()}catch{/* memory transport still locked */}}
    return false;
   }
  },
  async signOut(){epoch++;allowed=false;try{await auth.signOut()}catch{/* do not restore token access */}},
  invalidate(){epoch++;allowed=false;},
 };
}
