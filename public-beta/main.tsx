import {createRoot} from 'react-dom/client';
import {PublicBetaApp} from './PublicBetaApp';
import {createPublicAccountAuth,readCallback,validPublicBetaConfig} from './accountAuth';
const root=createRoot(document.querySelector('#root')!);
function takeLink(){
 const callback=readCallback(location.href,location.origin);
 // Never retain link material in history, including unexpected parameters.
 if(location.hash||location.search)history.replaceState(null,'','/');
 return callback;
}
const initialCallback=takeLink();
async function boot(){
 try{
  const response=await fetch('/public-beta-config.json',{credentials:'omit',cache:'no-store',redirect:'error'});
  const config:unknown=await response.json();if(!response.ok||!validPublicBetaConfig(config))throw Error();
  const auth=createPublicAccountAuth(config.supabaseUrl,config.publishableKey,location.origin);
  let flow=0;
  const show=(callback:ReturnType<typeof takeLink>)=>root.render(<PublicBetaApp key={flow} auth={auth} config={config} callback={callback}/>);
  show(initialCallback);
  // An email link opened in this tab may be a same-document navigation.
  // Treat it like a fresh account entry, never an inherited signed-in session.
  window.addEventListener('hashchange',()=>{const callback=takeLink();if(!callback)return;const current=++flow;void auth.cancel().then(()=>{if(flow===current)show(callback)})});
 }catch{root.render(<main><h1>Hardwood account beta is unavailable</h1><p>Solo careers remain unchanged.</p></main>)}
}
void boot();
