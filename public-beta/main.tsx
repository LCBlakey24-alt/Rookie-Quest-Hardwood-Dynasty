import {createRoot} from 'react-dom/client';
import {PublicBetaApp} from './PublicBetaApp';
import {createPublicAccountAuth,readCallback,validPublicBetaConfig} from './accountAuth';
const root=createRoot(document.querySelector('#root')!);
const callback=readCallback(location.href,location.origin);
// Fragment secrets are only used in memory, never persisted. Reject unexpected query or redirect parameters.
if(location.hash||location.search)history.replaceState(null,'','/');
async function boot(){
 try{
  const response=await fetch('/public-beta-config.json',{credentials:'omit',cache:'no-store',redirect:'error'});
  const config:unknown=await response.json();if(!response.ok||!validPublicBetaConfig(config))throw Error();
  root.render(<PublicBetaApp auth={createPublicAccountAuth(config.supabaseUrl,config.publishableKey,location.origin)} config={config} callback={callback}/>);
 }catch{root.render(<main><h1>Hardwood account beta is unavailable</h1><p>Solo careers remain unchanged.</p></main>)}
}
void boot();
