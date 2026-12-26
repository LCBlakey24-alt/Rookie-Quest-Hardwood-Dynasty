/** Isolated staged UI controller, never imported by the released game.
 * The original Hardwood tab retains its existing in-memory native SDK session.
 * No provider token, password, identity or receipt in URL/storage/postMessage. */
const prefix='/api/auth/rookie-quest';
const consentVersion='link-hardwood-v1';
const issuer='https://uqufkjfpsyskronraszi.supabase.co/auth/v1/oauth/authorize';
const callback='https://hoop-dynasty-manager.vercel.app/api/auth/rookie-quest/callback';
function trustedAuthorization(value){
 try{
  const u=new URL(value);
  return u.origin+u.pathname===issuer&&!u.username&&!u.password&&!u.hash&&
    u.searchParams.get('redirect_uri')===callback&&u.searchParams.get('response_type')==='code'&&
    u.searchParams.get('scope')==='openid'&&u.searchParams.get('code_challenge_method')==='S256'&&
    ['state','nonce','code_challenge'].every(key=>/^[A-Za-z0-9_-]{43}$/.test(u.searchParams.get(key)??''));
 }catch{return false;}
}
export function createStagedTitleLinkController({getNativeAccessToken,fetchImpl=globalThis.fetch,
  openPopup=()=>globalThis.window.open('about:blank','_blank'),navigate=(popup,url)=>popup.location.replace(url)}={}){
 if(typeof getNativeAccessToken!=='function')throw Error('Existing Hardwood sign-in required');
 let busy=false,started=false;
 const message=status=>({status});
 async function call(endpoint,body,token){
  // Existing native token stays only in its authenticated SDK memory except
  // transient transmission to this exact same-origin verified title handler.
  if(typeof token!=='string'||!token)return {status:'denied'};
  const response=await fetchImpl(prefix+'/'+endpoint,{method:'POST',credentials:'same-origin',redirect:'error',
    headers:{'Content-Type':'application/json',Authorization:'Bearer '+token},body:JSON.stringify(body)});
  const result=await response.json();return result;
 }
 return Object.freeze({
  async beginLink(){
   // Explicit click in the original tab opens a separate popup before awaiting.
   // Navigating the original tab would lose the current memory-only SDK token.
   if(busy)return message('busy');busy=true;started=false;
   let popup;
   try{
    popup=openPopup();if(!popup)return message('popup-blocked');
    popup.opener=null;
    const result=await call('start',{operation:'link',accept:true,consentVersion},await getNativeAccessToken());
    if(result?.status!=='redirect'||!trustedAuthorization(result.authorizationUrl)){popup.close();return message('denied');}
    navigate(popup,result.authorizationUrl);started=true;return message('continue-in-popup');
   }catch{try{popup?.close();}catch{/* no credential exposed */}return message('denied');}
   finally{busy=false;}
  },
  async confirmLink(accept){
   if(busy||!started)return message('denied');
   busy=true;started=false;
   try{
    const result=await call('confirm',{accept:accept===true,consentVersion},await getNativeAccessToken());
    return message(['linked','already-linked','conflict'].includes(result?.status)?result.status:'denied');
   }catch{return message('denied');}finally{busy=false;}
  },
 });
}
