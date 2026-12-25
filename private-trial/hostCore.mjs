/** Isolated private trial host utilities. No listener, database connection or
 * authentication account is created by importing this module. */
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {join} from 'node:path';
import {privateLeaguePoolOptions} from '../server/sharedLeaguePrivateService.mjs';
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
export const apiBasePath='/api/private-league';
const generic='Private trial unavailable';
const validWriteMode=value=>['readonly','safe','live'].includes(value);
export function trialPort(value='10000'){const p=Number(value);if(!Number.isSafeInteger(p)||p<1024||p>65535)throw Error('Invalid private trial port');return p;}
/** Disabled Render process: health-only, no project, SDK, engine, auth or database configuration consulted. */
export function createDisabledTrialHost(){const server=createServer((req,res)=>{
 const healthy=req.method==='GET'&&req.url==='/healthz';res.writeHead(healthy?204:404,{'Content-Type':'application/json','Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Content-Security-Policy':"default-src 'none'; frame-ancestors 'none'",'X-Robots-Tag':'noindex, nofollow'});res.end(healthy?'':JSON.stringify({error:generic}));
 });server.requestTimeout=10000;server.headersTimeout=5000;server.keepAliveTimeout=5000;server.maxHeadersCount=32;return server;}

/** Explicit operator configuration, no fallback to public project/env. */
export function parseTrialConfig(env={}){
 if(env.HC_PRIVATE_TRIAL_ENABLED!=='1')return {enabled:false};
 try{
  // No upgraded native write is permitted until the operator has verified
  // backup/rollback readiness. An absent or invalid setting never enables it.
  const writeMode=env.HC_PRIVATE_TRIAL_WRITE_MODE??'readonly';
  if(!validWriteMode(writeMode))throw Error();
  const origin=env.HC_PRIVATE_TRIAL_ORIGIN,u=new URL(origin);
  if(u.origin!==origin||u.protocol!=='https:'||u.pathname!=='/'||u.username||u.password||u.search||u.hash)throw Error();
  const projectRef=env.HC_PRIVATE_TRIAL_PROJECT_REF,key=env.HC_PRIVATE_TRIAL_PUBLISHABLE_KEY;
  if(typeof projectRef!=='string'||!/^[a-z0-9]{20}$/.test(projectRef)||typeof key!=='string'||!/^sb_publishable_[A-Za-z0-9_-]{20,200}$/.test(key))throw Error();
  const allowedAccountIds=JSON.parse(env.HC_PRIVATE_TRIAL_ALLOWED_ACCOUNT_IDS??'[]');
  if(!Array.isArray(allowedAccountIds)||!allowedAccountIds.length||allowedAccountIds.length>16||new Set(allowedAccountIds).size!==allowedAccountIds.length||allowedAccountIds.some(id=>typeof id!=='string'||!uuid.test(id)))throw Error();
  const port=trialPort(env.PORT??'10000');
  const transport=env.HC_PRIVATE_TRIAL_DB_TRANSPORT;
  if(transport!=='direct'&&transport!=='session-pooler')throw Error();
  const database={transport,host:transport==='session-pooler'?env.HC_PRIVATE_TRIAL_DB_POOLER_HOST:'db.'+projectRef+'.supabase.co',port:5432,database:'postgres',user:env.HC_PRIVATE_TRIAL_DB_USER,password:env.HC_PRIVATE_TRIAL_DB_PASSWORD,ca:env.HC_PRIVATE_TRIAL_DB_CA};
  privateLeaguePoolOptions(database,projectRef);
  const projectUrl='https://'+projectRef+'.supabase.co';
  return {enabled:true,origin,port,database,writeMode,
   auth:{projectRef,projectUrl,publishableKey:key,allowedAccountIds},
   publicConfig:{supabaseUrl:projectUrl,publishableKey:key,apiBasePath,timedDaysAvailable:false,writeMode}};
 }catch{throw Error('Explicit private trial server configuration is incomplete')}
}
/** Free/sleeping service is strictly untimed: block every timed configuration
 * action and start of a timed lobby; active timed worlds are not accessible.
 * Existing general engine and stored worlds are never rewritten. */
export function makeUntimedTrialEngine({applySharedWorldCommand,projectSharedWorld}={},writeMode='readonly'){
 if(typeof applySharedWorldCommand!=='function'||typeof projectSharedWorld!=='function'||!validWriteMode(writeMode))throw Error('Compiled engine and valid write mode required');
 return {
  applyCommand(state,actorId,actionId,revision,command,now,receiptAuthority){
   if(writeMode==='readonly')return {ok:false,reason:'Private trial is read only',state};
   // Safe mode prevents new live campaigns, including a previously enabled
   // but unstarted lobby. Started live worlds retain their match engine and
   // progress; no forced conversion, deletion or pause of those campaigns.
   if(writeMode==='safe'&&((command?.kind==='fixture-live'&&command.enabled===true)||
      (command?.kind==='start'&&state.phase==='lobby'&&state.fixtureLive))){
    // Preserve committed retries when the operator changes mode. A receipt is
    // checked only by the existing authenticated, canonical replay machinery.
    const known=receiptAuthority?.receipt||state.receipts.some(r=>r.actorId===actorId&&r.actionId===actionId);
    if(known){
     const replay=applySharedWorldCommand(state,actorId,actionId,revision,command,now,receiptAuthority);
     if(replay.duplicate||!replay.ok)return replay;
    }
    return {ok:false,reason:'New live campaigns are disabled in compatible safe mode',state};
   }
   if(command?.kind==='send-message'||command?.kind==='block-manager')return {ok:false,reason:'Manager messaging is unavailable in this private trial',state};
   if(command?.kind==='timed-days'||(state.timedDays&&(command?.kind==='start'||state.phase!=='lobby')))
    return {ok:false,reason:'Timed days are unavailable in this private trial',state};
   return applySharedWorldCommand(state,actorId,actionId,revision,command,now,receiptAuthority);
  },
  projectWorld(state,actorId){
   if(state.timedDays&&state.phase!=='lobby')throw Error('Timed world unavailable in untimed trial');
   const view=projectSharedWorld(state,actorId);
   if(!view)return view;
   const {managerContact:_privateContact,...safeView}=view;
   return safeView;
  },
  // A mistaken scheduler call cannot settle a timed date in this host.
  advanceExpired(state){return {ok:false,reason:'Timed days disabled',state}},
 };
}
const security=projectUrl=>({
 'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer',
 'X-Frame-Options':'DENY','X-Robots-Tag':'noindex, nofollow',
 'Content-Security-Policy':"default-src 'self'; script-src 'self'; style-src 'self'; connect-src 'self' "+projectUrl+"; img-src 'self' data:; font-src 'self'; object-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'",
 'Permissions-Policy':'camera=(), microphone=(), geolocation=()',
});
async function boundedBody(req){
 const claim=req.headers['content-length'];
 if(claim!==undefined&&(!/^\d+$/.test(String(claim))||Number(claim)>16384))throw Error('Too large');
 const chunks=[];let total=0;
 for await(const chunk of req){total+=chunk.length;if(total>16384)throw Error('Too large');chunks.push(chunk);}
 return Buffer.concat(chunks);
}
/** Build-only assets and same-origin API. Never serve project root, arbitrary
 * paths, environment, secrets, cookies, public game or a scheduler endpoint.
 * Node receives local proxy HTTP; exact configured hostname/origin are checked,
 * and service handle receives canonical HTTPS Requests. Direct socket peer is
 * conservative; arbitrary forwarded IP headers are never trusted. */
export function createPrivateTrialHost({origin,publicConfig,uiDir,service,publicBeta=false}={}){
 const u=new URL(origin);
 if(u.origin!==origin||u.protocol!=='https:'||typeof uiDir!=='string'||typeof service?.handle!=='function'||
   !publicConfig||!validWriteMode(publicConfig.writeMode)||typeof publicConfig.supabaseUrl!=='string'||!/^https:\/\/[a-z0-9]{20}\.supabase\.co$/.test(publicConfig.supabaseUrl)||
   typeof publicConfig.publishableKey!=='string'||!/^sb_publishable_[A-Za-z0-9_-]{20,200}$/.test(publicConfig.publishableKey))throw Error('Explicit private host configuration required');
 // Exact projection. Even accidental extra keys in configuration cannot leak.
 if(publicBeta&&(publicConfig.accountMode!=='verified-approved-invite-v1'||publicConfig.privacyScope!=='owner-internal-v1'||publicConfig.writeMode==='live'||typeof publicConfig.admissionsOpen!=='boolean'||typeof publicConfig.supportEmail!=='string'||! /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(publicConfig.supportEmail)||publicConfig.supportEmail.length>254))throw Error('Explicit approved public beta configuration required');
 const safeConfig={supabaseUrl:publicConfig.supabaseUrl,publishableKey:publicConfig.publishableKey,apiBasePath,timedDaysAvailable:false,writeMode:publicConfig.writeMode,...(publicBeta?{accountMode:publicConfig.accountMode,privacyScope:publicConfig.privacyScope,admissionsOpen:publicConfig.admissionsOpen,supportEmail:publicConfig.supportEmail}:{})};
 const headers=security(safeConfig.supabaseUrl);
 const send=(res,status,body,type='application/json',extra={})=>{if(res.destroyed||res.headersSent)return;res.writeHead(status,{...headers,'Content-Type':type,...extra});res.end(body)};
 const deny=(res,status=404)=>send(res,status,JSON.stringify({error:generic}));
 const server=createServer(async(req,res)=>{
  try{
   // Minimal process-only health check for private hosting probes; no DB or account detail.
   if(req.method==='GET'&&req.url==='/healthz')return send(res,204,'','text/plain');
   if(req.headers.host!==u.host)return deny(res);
   const url=new URL(req.url,origin);
   if(url.origin!==origin||url.username||url.password)return deny(res);
   if(req.headers.origin&&req.headers.origin!==origin)return deny(res,403);
   if(url.pathname===apiBasePath+'/worlds'||url.pathname.startsWith(apiBasePath+'/worlds/')){
    if(!['GET','POST'].includes(req.method))return deny(res,405);
    // Browser same-origin JSON POST has Origin. No cross-origin/CORS support.
    if(req.method==='POST'&&req.headers.origin!==origin)return deny(res,403);
    // Gate every write operation including invitation redemption/issue/revoke,
    // clock actions, retries and unknown POST routes before service dispatch.
    if(req.method==='POST'&&safeConfig.writeMode==='readonly')return deny(res,503);
    let body;try{if(req.method==='POST')body=await boundedBody(req)}catch{return deny(res,413);}
    const forwarded=new Headers();
    for(const name of ['authorization','content-type','x-account-id','x-account','x-user-id'])if(typeof req.headers[name]==='string')forwarded.set(name,req.headers[name]);
    const request=new Request(url,{method:req.method,headers:forwarded,...(body?{body}:{})});
    const result=await service.handle(request,{trustedPeerKey:req.socket.remoteAddress??''});
    const extra={};for(const name of ['Retry-After']){const value=result.headers.get(name);if(value)extra[name]=value;}
    return send(res,result.status,Buffer.from(await result.arrayBuffer()),'application/json',extra);
   }
   if(req.method!=='GET'||url.search)return deny(res,404);
   if(url.pathname===(publicBeta?'/public-beta-config.json':'/private-trial-config.json'))return send(res,200,JSON.stringify(safeConfig));
   if(url.pathname==='/'||url.pathname==='/index.html')return send(res,200,await readFile(join(uiDir,publicBeta?'public-beta/index.html':'private-trial/index.html')),'text/html; charset=utf-8');
   if(/^\/assets\/[A-Za-z0-9_-]+\.(?:js|css)$/.test(url.pathname)){
    const type=url.pathname.endsWith('.js')?'text/javascript; charset=utf-8':'text/css; charset=utf-8';
    return send(res,200,await readFile(join(uiDir,url.pathname)),type);
   }
   return deny(res);
  }catch{return deny(res,503)}
 });
 server.requestTimeout=15000;server.headersTimeout=10000;server.keepAliveTimeout=5000;server.maxHeadersCount=64;
 return server;
}
