/** Isolated entry: never imported by the public Hardwood game. */
import {createRoot} from 'react-dom/client';
import {createClient} from '@supabase/supabase-js';
import {PrivateTrialApp} from './PrivateTrialApp';
import {validTrialConfig,type ExistingAccountAuth} from './trialAuth';
const root=createRoot(document.querySelector('#root')!);
async function launch(){
 try{
  const response=await fetch('/private-trial-config.json',{cache:'no-store',credentials:'omit',redirect:'error'});
  const config:unknown=await response.json();
  if(!response.ok||!validTrialConfig(config))throw Error('Private trial unavailable');
  // Only the dedicated project publishable key is present in browser code.
  // Password sign-in goes straight to the Auth server, not the Node host.
  const sdk=createClient(config.supabaseUrl,config.publishableKey,{auth:{persistSession:false,autoRefreshToken:true,detectSessionInUrl:false}});
  const auth:ExistingAccountAuth={
   async signIn(email,password){const {error,data}=await sdk.auth.signInWithPassword({email,password});return !error&&!!data.session},
   async getToken(){const {data,error}=await sdk.auth.getSession();return !error?data.session?.access_token??null:null},
   async signOut(){await sdk.auth.signOut({scope:'local'})},
   onSignedOut(listener){const {data}=sdk.auth.onAuthStateChange(event=>{if(event==='SIGNED_OUT')listener()});return()=>data.subscription.unsubscribe()},
  };
  root.render(<PrivateTrialApp auth={auth} writeMode={config.writeMode}/>);
 }catch{root.render(<main className="private-trial-login"><section><h1>Private trial unavailable</h1><p>Contact the trial operator.</p></section></main>)}
}
void launch();
