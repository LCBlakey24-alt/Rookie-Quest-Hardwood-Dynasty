/** Optional private beta boundary. No listener, route registration, environment
 * reading, database credentials or public feature flag is created by this module.
 * Call only from a trusted server deployment after native DB and private identity
 * checks. Never import from the browser or register this behind a public toggle.
 */
import {createClient} from '@supabase/supabase-js';
import {createHash} from 'node:crypto';
import {createSupabaseIdentityVerifier,createSharedLeagueRequestAdapter} from './sharedLeagueRequestAdapter.mjs';
import {createSharedLeaguePostgresStore} from './sharedLeaguePostgresStore.mjs';
import {createPlayerHostedLeagueHandler} from './playerHostedLeagueService.mjs';

const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const answer=(status,value)=>new Response(JSON.stringify(value),{status,headers:{'Content-Type':'application/json','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}});
const error=(status,message)=>answer(status,{error:message});
const spoofed=request=>['x-account-id','x-account','x-user-id'].some(name=>request.headers.has(name));
function allowlist(ids){
  if(!Array.isArray(ids)||!ids.length||ids.some(id=>typeof id!=='string'||!uuid.test(id)))throw new Error('Explicit private Hardwood beta account allowlist required');
  return new Set(ids);
}

/** Actual SDK calls the configured project's Auth server on every request.
 * Documentation: https://supabase.com/docs/reference/javascript/auth-getuser .
 * The ref + HTTPS URL are provisioned solely by the operator, never from clients.
 * Synthetic fetch injection is for isolated runtime tests only.
 */
function verifiedAuthClient({projectRef,projectUrl,publishableKey,fetchImpl=globalThis.fetch}={}){
  if(typeof projectRef!=='string'||!/^[a-z0-9]{20}$/.test(projectRef))throw new Error('Dedicated Hardwood project ref required');
  const url=new URL(projectUrl);
  if(url.origin!=='https://'+projectRef+'.supabase.co'||url.pathname!=='/'||url.search||url.hash||url.username||url.password)
    throw new Error('Hardwood Auth must use the configured project HTTPS URL');
  if(typeof publishableKey!=='string'||!/^sb_publishable_[A-Za-z0-9_-]{20,200}$/.test(publishableKey))
    throw new Error('Use a Supabase publishable key, never a privileged key');
  if(typeof fetchImpl!=='function')throw new Error('Server fetch required');
  return createClient(url.origin,publishableKey,{
    auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false},
    global:{fetch:(input,init={})=>fetchImpl(input,{...init,signal:init.signal?AbortSignal.any([init.signal,AbortSignal.timeout(10000)]):AbortSignal.timeout(10000)})},
  });
}
export function createHardwoodBetaIdentityVerifier(config={}){
  const permitted=allowlist(config.allowedAccountIds);
  const verify=createSupabaseIdentityVerifier(verifiedAuthClient(config));
  return async token=>{
    const identity=await verify(token);
    return identity&&permitted.has(identity.accountId)?identity:null;
  };
}

/** Explicit distinct early-public-beta policy. Supabase verifies the actual user
 * on every request. Operators admit adults via service-side app_metadata; an
 * editable user_metadata declaration is never trusted as permission. */
export function createHardwoodPublicBetaIdentityVerifier(config={}){
 if(config.authorization!=='verified-approved-invite-v1'||config.allowedAccountIds!==undefined)throw Error('Explicit public beta identity policy required');
 const scope=config.authorizationScope;
 if(scope!==undefined&&scope!=='owner-internal-v1')throw Error('Invalid account authorization scope');
 const digests=config.internalEmailDigests;
 if(scope==='owner-internal-v1'&&(!Array.isArray(digests)||digests.length!==2||new Set(digests).size!==2||digests.some(x=>typeof x!=='string'||! /^[a-f0-9]{64}$/.test(x)))||scope===undefined&&digests!==undefined)throw Error('Invalid internal account scope');
 const permitted=scope==='owner-internal-v1'?new Set(digests):null;
 const authClient=verifiedAuthClient(config);
 return async token=>{
  const {data,error}=await authClient.auth.getUser(token);const user=data?.user;
  if(error||!user||!uuid.test(user.id)||user.is_anonymous!==false||!user.email_confirmed_at||
     user.app_metadata?.hardwood_beta_admission!=='approved-adult-v1')return null;
  if(permitted&&(typeof user.email!=='string'||user.email.length>254||!permitted.has(createHash('sha256').update(user.email.trim().toLowerCase(),'utf8').digest('hex'))))return null;
  return {accountId:user.id};
 };
}

/** Paginate only the requesting account's membership rows. No raw snapshots,
 * other account identifiers, invitation hashes, tactics or messages are fetched.
 * Existing restricted server role already permits this SELECT.
 */
export async function listPrivateCampaigns(pool,accountId,after=null){
  if(!uuid.test(accountId)||(after!==null&&!uuid.test(after)))throw new Error('Invalid membership lookup');
  const client=await pool.connect();
  let discard;
  try{
    const {rows}=await client.query(`SELECT w.id AS world_id, w.phase, w.revision, w.difficulty,
      (w.host_id=m.account_id) AS is_host, m.club_id
      FROM hardwood_private.memberships m
      JOIN hardwood_private.worlds w ON w.id=m.world_id
      WHERE m.account_id=$1 AND ($2::uuid IS NULL OR m.world_id>$2::uuid)
      ORDER BY m.world_id LIMIT 26`,[accountId,after]);
    if(!Array.isArray(rows)||rows.length>26)throw new Error('Invalid membership projection');
    const checked=rows.map(row=>{
      const revision=Number(row.revision);
      if(!uuid.test(row.world_id)||!['lobby','match','complete'].includes(row.phase)||
        !['rookie','standard','veteran'].includes(row.difficulty)||!Number.isSafeInteger(revision)||revision<0||
        typeof row.is_host!=='boolean'||(row.club_id!==null&&typeof row.club_id!=='string'))
        throw new Error('Invalid membership projection');
      return {worldId:row.world_id,phase:row.phase,revision,difficulty:row.difficulty,isHost:row.is_host,clubId:row.club_id};
    });
    const campaigns=checked.slice(0,25);
    return {campaigns,nextCursor:checked.length>25?campaigns.at(-1).worldId:null};
  }catch(e){discard=e;throw e;}finally{client.release(discard);}
}

export function createPrivateSharedLeagueRuntime({enabled=false,auth,pool,applyCommand,projectWorld,now=Date.now,hostedRealm}={}){
  // No configuration or auth network calls when disabled.
  if(enabled!==true)return async()=>error(404,'Private league unavailable');
  if(typeof pool?.connect!=='function')throw new Error('Restricted server PostgreSQL pool required');
  const verifyIdentity=auth?.authorization==='verified-approved-invite-v1'?createHardwoodPublicBetaIdentityVerifier(auth):createHardwoodBetaIdentityVerifier(auth);
  // Explicit unmounted candidate: nothing in existing host configuration
  // supplies this object. Public directory is independently false by default.
  const hostedEnabled=hostedRealm?.mode==='staged-hosted-leagues-v1';
  const communityEnabled=hostedEnabled&&hostedRealm.communityEnabled===true;
  const hostedEndpoint=hostedEnabled?createPlayerHostedLeagueHandler({enabled:true,verifyIdentity,communityEnabled,timedDaysEnabled:hostedRealm.timedDaysEnabled===true,store:hostedRealm.store,newSharedWorld:hostedRealm.newSharedWorld,serviceOrigin:hostedRealm.serviceOrigin}):null;
  const memberEndpoint=createSharedLeagueRequestAdapter({
    verifyIdentity,store:createSharedLeaguePostgresStore(pool),applyCommand,projectWorld,now,communityEnabled,
  });
  return async request=>{
    try{
      const url=new URL(request.url);
      if(url.pathname==='/hosted-leagues'||url.pathname==='/community-leagues')return hostedEndpoint?hostedEndpoint(request):error(404,'Hosted leagues unavailable');
      if(url.pathname!=='/worlds')return memberEndpoint(request);
      if(spoofed(request))return error(400,'Unsupported identity header');
      const token=/^Bearer ([^\s]{1,8192})$/.exec(request.headers.get('authorization')??'')?.[1];
      if(!token)return error(401,'Sign in required');
      const actor=await verifyIdentity(token);
      if(!actor)return error(401,'Verified account required');
      if(request.method!=='GET')return error(405,'Campaigns are provisioned by the private beta operator');
      const params=[...url.searchParams];
      if(params.length>1||params.length===1&&(params[0][0]!=='after'||!uuid.test(params[0][1])))return error(400,'Invalid campaign cursor');
      return answer(200,await listPrivateCampaigns(pool,actor.accountId,params[0]?.[1]??null));
    }catch{return error(503,'Private league unavailable; reconnect before retrying');}
  };
}
