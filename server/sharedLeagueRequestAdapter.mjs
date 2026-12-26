/** Server-only request adapter. This module exposes no listener or route; wire it only
 * to an authenticated private beta after implementing and testing a production store.
 * Supabase getUser(token) validates the access token with the configured auth server;
 * never decode a client JWT or use a posted account ID as its identity. */
import { createHash, randomBytes } from 'node:crypto';
import {hostedWorldCapacity,validHostedLeagueMetadata} from '../src/game/hostedLeaguePolicy.mjs';

const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const digest=token=>createHash('sha256').update(token).digest('hex');
const tokenPattern=/^[A-Za-z0-9_-]{43}$/;
const inviteIdPattern=/^[a-f0-9]{64}$/;
// Domain-separated non-secret management identifier. This cannot be redeemed and
// reveals neither the raw invitation secret nor its stored redemption hash.
const invitationId=hash=>digest('hardwood-invite-id-v1:'+hash);
const plain=value=>value&&typeof value==='object'&&!Array.isArray(value);
const exact=(value,...keys)=>plain(value)&&Object.keys(value).length===keys.length&&keys.every(k=>Object.hasOwn(value,k));
const revision=value=>Number.isSafeInteger(value)&&value>=0;
const reply=(status,body)=>new Response(JSON.stringify(body),{status,headers:{'Content-Type':'application/json','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}});
const fail=(status,error)=>reply(status,{error});

/** `authClient` must be a server-created Supabase client for the dedicated Hardwood
 * project using its publishable key (no session persistence or refresh). This delegates
 * token signature, expiry and project verification to Supabase Auth. Never use getSession,
 * local JWT decoding, caller-supplied roles, or a service-role key as a user's token. */
export function createSupabaseIdentityVerifier(authClient){
  if(typeof authClient?.auth?.getUser!=='function')throw new Error('Supabase auth client required');
  return async token=>{
    const {data,error}=await authClient.auth.getUser(token);
    const user=data?.user;
    if(error||!user||!uuid.test(user.id)||user.is_anonymous!==false||!user.email_confirmed_at)return null;
    return {accountId:user.id};
  };
}

async function bodyOf(request){
  if(request.headers.get('content-type')?.split(';')[0].trim()!=='application/json')throw new Error('JSON required');
  // Stream size check, not just a caller-controlled Content-Length header.
  const reader=request.body?.getReader();
  if(!reader)throw new Error('Missing body');
  const parts=[];let size=0;
  try{for(;;){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>16384)throw new Error('Too large');parts.push(Buffer.from(value));}}
  finally{await reader.cancel();reader.releaseLock();}
  return JSON.parse(Buffer.concat(parts).toString('utf8'));
}

/** Transaction store contract (NOT implemented against Postgres yet):
 * await store.transact(worldId, callback), lock one worlds row and load one consistent
 * `{state: SharedWorld, invites: [{hash, expiresAt, redeemedBy?, redeemedAt?}]}` snapshot,
 * or undefined. Callback returns `{response, next?}`. Commit `next` wholly or not at all;
 * no async work inside callback. A DB adapter must update world+membership mirror,
 * invite hashes, receipt and fixture settlements together (unique keys in existing
 * account-foundation.sql); reject conflicting revisions; no raw rows to clients.
 * The optional third parameter is the verified actor/action lookup. The native
 * store returns receiptAuthority from its locked immutable ledger; legacy
 * adapters never provide it and retain their full-history receipt behavior.
 * Treat thrown callbacks, duplicate DB keys, serialization failures or invalid storage
 * as rollback. Never implement this with independent REST writes. Reads use same lock
 * for consistency. The injected fake in tests models serialization, not DB durability.
 */
export function createSharedLeagueRequestAdapter({verifyIdentity,store,applyCommand,projectWorld,now=Date.now,communityEnabled=false}={}){
  if(typeof verifyIdentity!=='function'||typeof store?.transact!=='function'||typeof applyCommand!=='function'||typeof projectWorld!=='function')throw new Error('Private league dependencies required');
  return async request=>{
    try{
      // Fail closed on old spoofable identity headers even with a legitimate bearer token.
      if(request.headers.has('x-account-id')||request.headers.has('x-account')||request.headers.has('x-user-id'))return fail(400,'Unsupported identity header');
      const authorization=request.headers.get('authorization');
      const bearer=/^Bearer ([^\s]{1,8192})$/.exec(authorization??'');
      if(!bearer)return fail(401,'Sign in required');
      const identity=await verifyIdentity(bearer[1]);
      if(!identity||typeof identity.accountId!=='string'||!uuid.test(identity.accountId))return fail(401,'Verified account required');
      const actor=identity.accountId;
      const url=new URL(request.url);
      const route=/^\/worlds\/([0-9a-f-]{36})(?:\/(action|invite|invites|redeem|revoke-invite|join-public))?$/.exec(url.pathname);
      if(!route||!uuid.test(route[1])||url.search)return fail(404,'Unknown endpoint');
      const [,worldId,op]=route;
      if(op==='join-public'&&communityEnabled!==true)return fail(404,'Unknown endpoint');
      const readOnly=!op||op==='invites';
      if(request.method!==(readOnly?'GET':'POST'))return fail(405,'Unsupported method');
      let body;
      if(!readOnly){try{body=await bodyOf(request);}catch{return fail(400,'Invalid request body');}}
      // Only this verified actor's action ID is looked up; it is not a posted
      // account identity. Legacy stores may ignore the optional context.
      const receiptLookup=op==='action'&&exact(body,'actionId','expectedRevision','command')&&typeof body.actionId==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(body.actionId)?{actorId:actor,actionId:body.actionId}:undefined;
      return await store.transact(worldId,record=>{
        const response=(status,value,next)=>({response:reply(status,value),...(next?{next}:{})});
        const denied=()=>response(404,{error:'World or invitation unavailable'});
        if(!record)return denied();
        const state=record.state;
        if(state?.lobby?.worldId!==worldId)throw new Error('Mismatched world record');
        const member=state.lobby.managers.find(m=>m.accountId===actor);
        if(op==='join-public'){
          // Public listing and joining are a separate launch switch. Even an
          // authenticated caller cannot discover or join a private world here.
          if(!exact(body)||state.hostedLeague?.visibility!=='public'||!validHostedLeagueMetadata(state.hostedLeague,state.opening))return denied();
          if(member)return response(200,projectWorld(state,actor));
          if(state.phase!=='lobby'||state.lobby.managers.length>=hostedWorldCapacity(state))return denied();
          const lobby={...state.lobby,revision:state.lobby.revision+1,managers:[...state.lobby.managers.map(m=>({...m,ready:false})),{accountId:actor,ready:false}]};
          const nextState={...state,lobby};
          return response(200,projectWorld(nextState,actor),{...record,state:nextState});
        }
        if(op==='redeem'){
          if(!exact(body,'token')||typeof body.token!=='string'||!tokenPattern.test(body.token))return denied();
          const hash=digest(body.token), invite=record.invites.find(i=>i.hash===hash);
          // A response may have been lost after the redemption transaction committed.
          // The same verified account may recover its existing view, even after lobby
          // start or expiry; this never creates membership or extends the invitation.
          if(invite?.redeemedBy===actor&&member)return response(200,projectWorld(state,actor));
          const at=now();
          if(!invite||invite.expiresAt<=at||invite.redeemedBy||state.phase!=='lobby'||member)return denied();
          if(state.lobby.managers.length>=hostedWorldCapacity(state))return denied();
          const lobby={...state.lobby,revision:state.lobby.revision+1,managers:[...state.lobby.managers.map(m=>({...m,ready:false})),{accountId:actor,ready:false}]};
          const nextState={...state,lobby};
          const next={...record,state:nextState,invites:record.invites.map(i=>i.hash!==hash?i:{...i,redeemedBy:actor,redeemedAt:at})};
          return response(200,projectWorld(nextState,actor),next);
        }
        if(!member)return denied();
        if(!op)return response(200,projectWorld(state,actor));
        if(op==='action'){
          if(!exact(body,'actionId','expectedRevision','command'))return response(400,{error:'Invalid action envelope'});
          const result=applyCommand(state,actor,body.actionId,body.expectedRevision,body.command,now(),record.receiptAuthority);
          if(!result.ok)return response(409,{error:result.reason,view:projectWorld(state,actor)});
          return response(200,{duplicate:!!result.duplicate,view:projectWorld(result.state,actor)},result.duplicate?undefined:{...record,state:result.state});
        }
        if(actor!==state.lobby.hostId||state.phase!=='lobby')return response(403,{error:'Only the host may manage lobby invitations'});
        const at=now();
        // Recovery after a lost issue response: return only metadata and opaque
        // management IDs, never reissue a secret or disclose redeemed accounts.
        if(op==='invites')return response(200,{revision:state.lobby.revision,invites:record.invites.map(i=>({
          inviteId:invitationId(i.hash),expiresAt:i.expiresAt,status:i.redeemedBy?'redeemed':i.expiresAt<=at?'expired':'pending',
          ...(i.redeemedAt!==undefined?{redeemedAt:i.redeemedAt}:{}),
        }))});
        if(!revision(body?.expectedRevision)||body.expectedRevision!==state.lobby.revision)return response(409,{error:'Refresh the league before continuing'});
        const nextState={...state,lobby:{...state.lobby,revision:state.lobby.revision+1}};
        if(op==='invite'){
          if(!exact(body,'expectedRevision','expiresInSeconds')||!Number.isSafeInteger(body.expiresInSeconds)||body.expiresInSeconds<60||body.expiresInSeconds>604800)return response(400,{error:'Invalid invitation expiry'});
          if(state.lobby.managers.length>=hostedWorldCapacity(state)||record.invites.filter(i=>!i.redeemedBy&&i.expiresAt>at).length>=16)return response(409,{error:'Lobby or invitation limit reached'});
          const token=randomBytes(32).toString('base64url'),hash=digest(token),expiresAt=at+body.expiresInSeconds*1000;
          const next={...record,state:nextState,invites:[...record.invites.filter(i=>i.redeemedBy||i.expiresAt>at),{hash,expiresAt}]};
          // Raw invite token shown once; never store or return from a GET projection.
          return response(201,{token,inviteId:invitationId(hash),expiresAt,revision:nextState.lobby.revision},next);
        }
        const byToken=exact(body,'expectedRevision','token')&&typeof body.token==='string'&&tokenPattern.test(body.token);
        const byId=exact(body,'expectedRevision','inviteId')&&typeof body.inviteId==='string'&&inviteIdPattern.test(body.inviteId);
        if(!byToken&&!byId)return response(400,{error:'Invalid invitation identifier'});
        const invite=record.invites.find(i=>byToken?i.hash===digest(body.token):invitationId(i.hash)===body.inviteId);
        if(!invite||invite.redeemedBy)return denied();
        return response(200,{revision:nextState.lobby.revision},{...record,state:nextState,invites:record.invites.filter(i=>i.hash!==invite.hash)});
      },receiptLookup);
    }catch{
      // No raw storage, auth tokens or server diagnostics leak into a response.
      return fail(503,'Private league unavailable; reconnect before retrying');
    }
  };
}


/** Internal durable deadline worker, NOT an HTTP endpoint or a production schedule.
 * The caller supplies a trusted clock and world id. Lock/recheck current snapshot,
 * settle at most one date per invocation, then commit via the same transaction
 * path used by member readiness. An expired/stale/untimed job is a no-op.
 * A real scheduler must select due world IDs, retry errors and monitor lag. */
export function createSharedLeagueDeadlineProcessor({store,advanceExpired,now=Date.now}={}){
  if(typeof store?.transact!=='function'||typeof advanceExpired!=='function'||typeof now!=='function')throw new Error('Deadline worker dependencies required');
  return async (worldId,expected)=>{
    return store.transact(worldId,record=>{
      if(!record)return {response:{advanced:false,reason:'World unavailable'}};
      const state=record.state,deadline=state.timedDays?.deadlineAt;
      if(state.phase!=='match'||!state.calendar||deadline==null)return {response:{advanced:false,reason:'No timed day open'}};
      // Optional exact scheduled job envelope from a trusted queue; a polling
      // worker may omit it and use the locked current identity instead.
      const job=expected??{revision:state.lobby.revision,day:state.calendar.day,deadlineAt:deadline};
      const result=advanceExpired(state,job.revision,job.day,job.deadlineAt,now());
      if(!result.ok)return {response:{advanced:false,reason:result.reason}};
      return {response:{advanced:true,revision:result.state.lobby.revision,day:result.state.calendar.day},next:{...record,state:result.state}};
    });
  };
}
