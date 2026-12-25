/** Disabled, server-only deployment composition: no listener, credentials
 * lookup, network connection or scheduler starts on import. */
import {createPrivateSharedLeagueRuntime} from './sharedLeagueBetaRuntime.mjs';
import {createSharedLeagueDeadlinePoller} from './sharedLeagueDeadlinePoller.mjs';
import {scopePublicLeaguePool,verifyPublicLeagueIsolation} from './publicLeagueNamespace.mjs';
const reply=(status,message,extra={})=>new Response(JSON.stringify({error:message}),{status,headers:{'Content-Type':'application/json','Cache-Control':'no-store','X-Content-Type-Options':'nosniff',...extra}});
/** Operator supplies the exact dashboard session-pooler hostname. Project-ref
 * suffix binds the restricted role to the correct Supavisor tenant. Direct TLS
 * remains available only on hosts with IPv6 connectivity; transaction port
 * 6543, arbitrary URLs/hosts and privileged logins are never accepted. */
export function privateLeagueLogin(database,projectRef){
 if(!database||typeof projectRef!=='string'||!/^[a-z0-9]{20}$/.test(projectRef)||database.database!=='postgres'||typeof database.user!=='string')
  throw Error('Reviewed project-specific restricted database configuration required');
 const session=database.transport==='session-pooler';
 if(session){
  if(database.port!==5432||typeof database.host!=='string'||!/^aws-[0-9]+-[a-z0-9-]{3,60}\.pooler\.supabase\.com$/.test(database.host)||!database.user.endsWith('.'+projectRef))
   throw Error('Exact dashboard session pooler and project-bound login required');
 }else if((database.transport!==undefined&&database.transport!=='direct')||database.host!=='db.'+projectRef+'.supabase.co'||(database.port!==undefined&&database.port!==5432))
  throw Error('Reviewed project-specific restricted database configuration required');
 const login=session?database.user.slice(0,-projectRef.length-1):database.user;
 if(!/^hardwood_[a-z0-9_]{3,48}$/.test(login)||['hardwood_shared_server','hardwood_shared_provisioner'].includes(login))
  throw Error('Reviewed project-specific restricted database configuration required');
 return login;
}
export function privateLeaguePoolOptions(database,projectRef){
 privateLeagueLogin(database,projectRef);
 if(typeof database.password!=='string'||!database.password||typeof database.ca!=='string'||!database.ca.includes('BEGIN CERTIFICATE'))
  throw Error('Reviewed project-specific restricted database configuration required');
 return {host:database.host,port:5432,database:'postgres',user:database.user,password:database.password,
  ssl:{rejectUnauthorized:true,ca:database.ca},application_name:'hardwood-private-beta',
  max:6,connectionTimeoutMillis:5000,query_timeout:20000,
  ...(database.transport==='session-pooler'?{}:{statement_timeout:15000,lock_timeout:2500,idle_in_transaction_session_timeout:60000}),
  idleTimeoutMillis:30000,keepAlive:true};
}
/** Supavisor session connections may not honor startup parameters. Each
 * checked-out lease explicitly applies and verifies server-side timeouts using
 * the session mode documented by Supabase. Refuse the lease on any mismatch. */
const durationMs=value=>{
 const m=/^(\d+(?:\.\d+)?)\s*(ms|s|min|h)?$/.exec(String(value??''));
 return m?Number(m[1])*({ms:1,s:1000,min:60000,h:3600000}[m[2]??'ms']):NaN;
};
export function createVerifiedSessionTimeoutPool(pool){
 if(typeof pool?.connect!=='function')throw Error('Session pool required');
 return {async connect(){
  const c=await pool.connect();
  try{
   await c.query("SELECT set_config('statement_timeout','15000ms',false),set_config('lock_timeout','2500ms',false),set_config('idle_in_transaction_session_timeout','60000ms',false)");
   const {rows}=await c.query("SELECT current_setting('statement_timeout') AS statement,current_setting('lock_timeout') AS lock,current_setting('idle_in_transaction_session_timeout') AS idle");
   const r=rows?.[0];
   if(rows?.length!==1||durationMs(r?.statement)!==15000||durationMs(r?.lock)!==2500||durationMs(r?.idle)!==60000)throw Error('Private session timeout verification failed');
   return c;
  }catch(e){c.release(e);throw Error('Private session timeout verification failed')}
 }};
}
/** Single-process beta guard. trusted peer comes from host transport, never
 * arbitrary HTTP headers. Bounded memory, global quota and concurrent work.
 * A reviewed shared upstream limiter is mandatory for multi-instance hosting. */
export function createPrivateLeagueRequestGuard({now=Date.now,peerLimit=180,globalLimit=600,maxPeers=128,maxInFlight=8}={}){
 for(const [n,min,max] of [[peerLimit,1,600],[globalLimit,1,5000],[maxPeers,1,1024],[maxInFlight,1,32]])if(!Number.isSafeInteger(n)||n<min||n>max)throw Error('Invalid private request limits');
 if(typeof now!=='function')throw Error('Trusted rate clock required');
 let window=-1,count=0,inFlight=0;const peers=new Map();
 return {enter(key){
   if(typeof key!=='string'||!key||key.length>128)return {status:403};
   const at=now();if(!Number.isSafeInteger(at)||at<0)return {status:503};
   const epoch=Math.floor(at/60000);
   if(epoch>window){window=epoch;count=0;peers.clear()}
   if(inFlight>=maxInFlight)return {status:503,retryAfter:2};
   if((!peers.has(key)&&peers.size>=maxPeers)||count>=globalLimit||(peers.get(key)??0)>=peerLimit)
    return {status:429,retryAfter:Math.max(1,Math.ceil((60000-at%60000)/1000))};
   count++;peers.set(key,(peers.get(key)??0)+1);inFlight++;let released=false;
   return {status:200,release(){if(!released){released=true;inFlight--}}};
  }};
}
/** Name convention alone is not authorization. Verify the actual connected
 * login has the private server membership but no owner/provisioner privileges.
 * No secrets or role details are returned from the service on failure. */
export async function verifyPrivateLeagueRole(pool,expectedUser){
 const c=await pool.connect();let discard;
 try{
  const r=await c.query("SELECT current_user AS login, rolsuper, rolbypassrls, rolcreaterole, rolcreatedb, rolreplication,"+
   " pg_has_role(current_user,'hardwood_shared_server','MEMBER') AS server_member,"+
   " CASE WHEN to_regrole('hardwood_shared_provisioner') IS NULL THEN false ELSE pg_has_role(current_user,to_regrole('hardwood_shared_provisioner'),'MEMBER') END AS provisioner_member,"+
   " has_any_column_privilege(current_user,'hardwood_private.worlds','INSERT') AS world_insert,"+
   " has_table_privilege(current_user,'hardwood_private.worlds','DELETE') AS world_delete,"+
   " has_table_privilege(current_user,'hardwood_private.worlds','SELECT') AS world_select,"+
   " (has_column_privilege(current_user,'hardwood_private.worlds','id','UPDATE') OR has_column_privilege(current_user,'hardwood_private.worlds','host_id','UPDATE')) AS identity_update,"+
   " (has_table_privilege(current_user,'hardwood_private.memberships','DELETE') OR has_table_privilege(current_user,'hardwood_private.action_receipts','DELETE') OR has_any_column_privilege(current_user,'hardwood_private.action_receipts','UPDATE') OR has_table_privilege(current_user,'hardwood_private.fixture_settlements','DELETE') OR has_any_column_privilege(current_user,'hardwood_private.fixture_settlements','UPDATE')) AS ledger_mutation"+
   " FROM pg_roles WHERE rolname=current_user");
  const row=r.rows?.[0];
  if(r.rows?.length!==1||!row||row.login!==expectedUser||row.rolsuper!==false||row.rolbypassrls!==false||row.rolcreaterole!==false||
    row.rolcreatedb!==false||row.rolreplication!==false||row.server_member!==true||row.provisioner_member!==false||
    row.world_insert!==false||row.world_delete!==false||row.world_select!==true||row.identity_update!==false||row.ledger_mutation!==false)throw Error('Configured login is not the restricted private server role');
  return true;
 }catch(e){discard=e;throw e;}finally{c.release(discard);}
}
/** Operator supplies a pinned Pool constructor, reviewed secrets/TLS CA, and
 * trusted mounted HTTPS route. Explicit startScheduler() is separate from HTTP.
 * Never mount publicly or use the test Auth fetch with real accounts. */
export function createPrivateLeagueService({enabled=false,basePath,serviceOrigin,Pool,database,auth,applyCommand,projectWorld,advanceExpired,now=Date.now,onMetrics=()=>{},rateLimits={}}={}){
 if(enabled!==true)return {handle:async()=>reply(404,'Private league unavailable'),async startScheduler(){return false},stop:async()=>{},pollOnce:async()=>({disabled:true})};
 if(typeof basePath!=='string'||!/^\/(?:[a-z0-9_-]+\/)*[a-z0-9_-]+$/i.test(basePath)||typeof Pool!=='function'||
   typeof applyCommand!=='function'||typeof projectWorld!=='function'||typeof advanceExpired!=='function'||typeof now!=='function')throw Error('Explicit private server configuration required');
 let origin;try{const parsed=new URL(serviceOrigin);if(parsed.protocol!=='https:'||parsed.origin!==serviceOrigin||parsed.pathname!=='/'||parsed.username||parsed.password||parsed.search||parsed.hash)throw Error('invalid origin');origin=parsed.origin;}catch{throw Error('Explicit canonical HTTPS service origin required');}
 const opts=privateLeaguePoolOptions(database,auth?.projectRef),expectedLogin=privateLeagueLogin(database,auth?.projectRef);
 const guard=createPrivateLeagueRequestGuard({...rateLimits,now});
 const publicBeta=auth?.authorization==='verified-approved-invite-v1';
 if(publicBeta&&!/^hardwood_public_beta_[a-z0-9_]{3,32}$/.test(expectedLogin))throw Error('Dedicated public-beta database login required');
 let pool,rawPool,activePool,runtime,poller;
 try{
  pool=new Pool(opts);
  rawPool=database.transport==='session-pooler'?createVerifiedSessionTimeoutPool(pool):pool;
  activePool=publicBeta?scopePublicLeaguePool(rawPool):rawPool;
  pool.on?.('error',()=>{try{onMetrics({databasePoolError:true})}catch{/* metrics only */}});
  runtime=createPrivateSharedLeagueRuntime({enabled:true,auth,pool:activePool,applyCommand,projectWorld,now});
  poller=createSharedLeagueDeadlinePoller({pool:{async connect(){if(!await restricted())throw Error('Private role verification unavailable');return activePool.connect()}},advanceExpired,now,onMetrics});
 }catch{
  if(pool?.end)try{void Promise.resolve(pool.end()).catch(()=>{})}catch{/* no raw driver errors */}
  throw Error('Invalid private service configuration');
 }
 let closed=false,verifiedUntil=-1,checking;
 const restricted=async()=>{
  const at=now();if(Number.isSafeInteger(at)&&at>=0&&at<verifiedUntil)return true;
  if(!checking)checking=(async()=>{if(publicBeta)await verifyPublicLeagueIsolation(rawPool,expectedLogin);await verifyPrivateLeagueRole(activePool,expectedLogin);verifiedUntil=now()+60000;return true})().catch(()=>false).finally(()=>{checking=undefined});
  return checking;
 };
 return {
  async handle(request,{trustedPeerKey}={}){
   if(closed)return reply(503,'Private league unavailable');
   try{
    const url=new URL(request.url);
    if(url.origin!==origin||!(url.pathname===basePath+'/worlds'||url.pathname.startsWith(basePath+'/worlds/')))return reply(404,'Private league unavailable');
    const lease=guard.enter(trustedPeerKey);
    if(lease.status!==200)return reply(lease.status,lease.status===429?'Too many private league requests':lease.status===403?'Private league unavailable':'Private league busy; retry shortly',lease.retryAfter?{'Retry-After':String(lease.retryAfter)}:{});
    try{
     if(!await restricted())return reply(503,'Private league unavailable; reconnect before retrying');
     url.pathname=url.pathname.slice(basePath.length);
     const forwarded=new Request(url,{method:request.method,headers:request.headers,signal:request.signal,...(request.body?{body:request.body,duplex:'half'}:{})});
     return await runtime(forwarded);
    }finally{lease.release();}
   }catch{return reply(503,'Private league unavailable; reconnect before retrying');}
  },
  async startScheduler(){if(closed||!await restricted())return false;poller.start();return true},
  pollOnce:async()=>closed||!await restricted()?{disabled:true}:poller.pollOnce(),
  async stop(){if(closed)return;closed=true;await poller.stop();await pool.end();},
 };
}
