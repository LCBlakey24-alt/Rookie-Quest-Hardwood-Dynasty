/** Staged canonical Hardwood HTTP boundary. Not mounted in Vercel, Render,
 * private-beta/ordinary game or production bundles. All default requests 404. */
import {Buffer} from 'node:buffer';
import {HARDWOOD_CALLBACK,TITLE_OIDC_STAGE,opaque} from './titleOidcClient.mjs';
import {LINK_CONSENT_VERSION,FLOW_COOKIE,CONFIRM_COOKIE,flowCookie,confirmCookie} from './titleFlow.mjs';
export const TITLE_ORIGIN=new URL(HARDWOOD_CALLBACK).origin;
export const TITLE_PATH='/api/auth/rookie-quest';
export const SESSION_COOKIE='__Host-rq-title-session';
const sessionCookie=(v,seconds)=>SESSION_COOKIE+'='+v+'; Path=/; Secure; HttpOnly; SameSite=Strict; Max-Age='+seconds;
const clearSession=[sessionCookie('',0)];
const security={'Cache-Control':'no-store','Referrer-Policy':'no-referrer','X-Content-Type-Options':'nosniff',
 'X-Robots-Tag':'noindex, nofollow','Content-Security-Policy':"default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'"};
const returnCopy=Object.freeze({
 confirm:['Confirmation required','Return to your original Hardwood tab. Review and explicitly confirm linking while your original native sign-in remains active. No account has been linked yet.'],
 unlinked:['Use your existing Hardwood sign-in','If you have an existing Hardwood account, sign in there and opt in to link it. No account or save has been created.'],
 'signed-in':['Staged sign-in return','If your isolated title session was established, return to the original Hardwood tab and open your own campaign summaries. This page itself is not proof of authentication.'],
 unavailable:['Shared sign-in is not available yet','Keep using your existing Hardwood sign-in. A linked reference cannot grant access until independent title session issuance and revocation are reviewed.'],
 denied:['Unable to continue','No sign-in or link was completed by this page. Return to Hardwood and restart if needed.'],
});
const clear=[flowCookie('',0),confirmCookie('',0)];
function headers(type,cookies=[]){
 const h=new Headers({...security,'Content-Type':type});for(const cookie of cookies)h.append('Set-Cookie',cookie);return h;
}
const json=(status,value,cookies=[])=>new Response(JSON.stringify(value),{status,headers:headers('application/json; charset=utf-8',cookies)});
const notFound=()=>json(404,{status:'unavailable'});
const denied=(cookies=[])=>json(403,{status:'denied'},cookies);
function redirect(kind,cookies=[]){
 const h=headers('text/plain; charset=utf-8',cookies);h.set('Location',TITLE_PATH+'/return/'+kind);return new Response(null,{status:303,headers:h});
}
const only=(v,keys)=>v&&typeof v==='object'&&!Array.isArray(v)&&Object.keys(v).length===keys.length&&keys.every(k=>Object.hasOwn(v,k));
function cookie(request,name){
 const raw=request.headers.get('cookie')??'';
 if(raw.length>8192)return null;
 const values=raw.split(';').map(p=>p.trim()).filter(p=>p.startsWith(name+'=')).map(p=>p.slice(name.length+1));
 return values.length===1&&opaque.test(values[0])?values[0]:null;
}
function bearer(request){
 const h=request.headers.get('authorization');
 if(typeof h!=='string'||h.length>16007)return null;
 return /^Bearer ([A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+)$/.exec(h)?.[1]??null;
}
async function smallJson(request){
 if(request.headers.get('content-type')?.split(';')[0].trim()!=='application/json')return null;
 const length=request.headers.get('content-length');if(length!==null&&(!/^\d+$/.test(length)||Number(length)>2048))return null;
 const reader=request.body?.getReader();if(!reader)return null;
 const chunks=[];let bytes=0;
 try{for(;;){const {done,value}=await reader.read();if(done)break;bytes+=value.length;if(bytes>2048){await reader.cancel();return null;}chunks.push(value);}}
 catch{return null;}finally{reader.releaseLock();}
 try{return JSON.parse(Buffer.concat(chunks).toString('utf8'));}catch{return null;}
}
function returnPage(kind){
 if(!Object.hasOwn(returnCopy,kind))return notFound();const words=returnCopy[kind];
 // Only fixed text; never interpolate callback fields, subjects or tokens.
 return new Response('<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Hardwood Champions • Rookie Quest</title><style>body{margin:0;background:#15112c;color:#f7f1fe;font:18px/1.5 system-ui,sans-serif;min-height:100vh;display:grid;place-items:center;padding:18px;box-sizing:border-box}main{max-width:42rem;border:1px solid #735ca5;border-radius:1.1rem;padding:1.5rem;background:#211941}small{color:#e0c763}h1{font-size:clamp(24px,5vw,40px);line-height:1.15}</style><main><small>ROOKIE QUEST · HARDWOOD CHAMPIONS</small><h1>'+words[0]+'</h1><p>'+words[1]+'</p><p>You can close this tab.</p></main></html>',
  {status:200,headers:headers('text/html; charset=utf-8')});
}
export function createHardwoodRookieQuestHandler({enabled=false,mode,flow,appSessions}={}){
 if(enabled!==true||mode!==TITLE_OIDC_STAGE||!flow||typeof flow.begin!=='function'||typeof flow.complete!=='function'||typeof flow.confirm!=='function')
  return async()=>notFound();
 return async request=>{
  try{
   const url=new URL(request.url);
   if(url.origin!==TITLE_ORIGIN||url.username||url.password||url.hash)return notFound();
   const method=request.method,path=url.pathname;
   if(method==='GET'&&path===TITLE_PATH+'/callback'){
    // Top-level cross-site OAuth return may supply Lax browser cookie. No
    // native bearer or Strict confirmation cookie is needed here.
    const origin=request.headers.get('origin');if(origin!==null&&origin!==TITLE_ORIGIN)return denied();
    const browserToken=cookie(request,FLOW_COOKIE);
    const result=await flow.complete({callbackUrl:request.url,browserToken});
    if(result.status==='confirm-link')return redirect('confirm',[confirmCookie(result.confirmation)]);
    if(result.status==='title-session-issued'&&appSessions&&typeof result.sessionToken==='string'&&opaque.test(result.sessionToken)){
     const seconds=Math.min(300,Math.floor((result.expiresAt-Date.now())/1000));
     if(seconds>0)return redirect('signed-in',[...clear,sessionCookie(result.sessionToken,seconds)]);
    }
    if(result.status==='unlinked')return redirect('unlinked',clear);
    if(result.status==='linked-session-unavailable')return redirect('unavailable',clear);
    return redirect('denied');
   }
   if(method==='GET'&&path.startsWith(TITLE_PATH+'/return/')&&!url.search)return returnPage(path.slice((TITLE_PATH+'/return/').length));
   if(method!=='POST'||url.search||![TITLE_PATH+'/start',TITLE_PATH+'/confirm',TITLE_PATH+'/campaigns',TITLE_PATH+'/logout'].includes(path))return notFound();
   const fetchSite=request.headers.get('sec-fetch-site');
   if(request.headers.get('origin')!==TITLE_ORIGIN||(fetchSite!==null&&fetchSite!=='same-origin'))return denied();
   // Caller-supplied IDs, arbitrary next/return URLs and browser auth tokens
   // in JSON are unsupported: native proof only via authenticated header.
   if(['x-account','x-account-id','x-user-id','x-title-subject'].some(k=>request.headers.has(k)))return denied();
   const body=await smallJson(request);if(!body)return json(400,{status:'denied'});
   if(path===TITLE_PATH+'/campaigns'||path===TITLE_PATH+'/logout'){
    if(!appSessions)return notFound();
    if(!only(body,[])||request.headers.has('authorization'))return json(400,{status:'denied'});
    const sessionToken=cookie(request,SESSION_COOKIE);
    if(path===TITLE_PATH+'/logout'){
     const result=await appSessions.logout(sessionToken);
     return result.status==='signed-out'?json(200,result,clearSession):denied(clearSession);
    }
    const result=await appSessions.campaigns(sessionToken);
    return result.status==='signed-in'?json(200,result):denied(clearSession);
   }
   if(path===TITLE_PATH+'/start'){
    let args;
    if(only(body,['operation'])&&body.operation==='sign-in'&&!request.headers.has('authorization'))args={operation:'sign-in'};
    else if(only(body,['operation','accept','consentVersion'])&&body.operation==='link'&&body.accept===true&&body.consentVersion===LINK_CONSENT_VERSION){
     const titleSession=bearer(request);if(!titleSession)return denied();
     args={operation:'link',accept:true,consentVersion:LINK_CONSENT_VERSION,titleSession};
    }else return json(400,{status:'denied'});
    const result=await flow.begin(args);
    if(result.status!=='redirect')return denied();
    return json(200,{status:'redirect',authorizationUrl:result.authorizationUrl},[flowCookie(result.browser),confirmCookie('',0)]);
   }
   if(!only(body,['accept','consentVersion'])||typeof body.accept!=='boolean'||body.consentVersion!==LINK_CONSENT_VERSION)return json(400,{status:'denied'});
   const result=await flow.confirm({confirmation:cookie(request,CONFIRM_COOKIE),browserToken:cookie(request,FLOW_COOKIE),
     titleSession:bearer(request),accept:body.accept,consentVersion:LINK_CONSENT_VERSION});
   if(result.status==='linked'||result.status==='already-linked')return json(200,{status:result.status},clear);
   if(result.status==='conflict')return json(409,{status:'conflict'},clear);
   return denied(clear);
  }catch{return denied();}
 };
}
/** A Node adapter for a future separately reviewed API mount; exact Host
 * rather than arbitrary forwarding headers. Never consult env or mount itself. */
export function createHardwoodRookieQuestNodeHandler(handler){
 if(typeof handler!=='function')throw Error('Title route unavailable');
 return async (req,res)=>{
  let response;
  try{
   const host=new URL(TITLE_ORIGIN).host;
   const hostCount=req.rawHeaders?.filter((x,i)=>i%2===0&&x.toLowerCase()==='host').length;
   if(req.headers.host!==host||hostCount!==1||typeof req.url!=='string'||!/^\/(?!\/)/.test(req.url)||req.url.includes('\\')||req.url.includes('#'))response=notFound();
   else{
    const h=new Headers();for(const [k,v] of Object.entries(req.headers)){if(Array.isArray(v))for(const value of v)h.append(k,value);else if(typeof v==='string')h.set(k,v);}
    let body;
    if(req.method==='POST'){
     const chunks=[];let length=0;
     for await(const piece of req){length+=piece.length;if(length>2048)break;chunks.push(piece);}
     if(length>2048)response=json(413,{status:'denied'});else body=Buffer.concat(chunks);
    }
    if(!response)response=await handler(new Request(TITLE_ORIGIN+req.url,{method:req.method,headers:h,...(body!==undefined?{body}:{} )}));
   }
  }catch{response=denied();}
  const out=Object.fromEntries(response.headers.entries());delete out['set-cookie'];
  const cookies=response.headers.getSetCookie();if(cookies.length)out['set-cookie']=cookies;
  if(!res.headersSent){res.writeHead(response.status,out);res.end(Buffer.from(await response.arrayBuffer()));}
 };
}
