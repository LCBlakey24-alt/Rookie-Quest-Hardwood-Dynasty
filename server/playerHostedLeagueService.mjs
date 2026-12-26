// Staged, server-only community league transport. No production mount or credentials.
// Caller must supply a verified, title-authorized account and a dedicated reviewed store.
import {createHash,randomBytes,randomUUID} from 'node:crypto';
import {hostedLeagueSystem,parseHostedLeagueSettings,validHostedLeagueMetadata} from '../src/game/hostedLeaguePolicy.mjs';
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const exact=(v,...keys)=>v&&typeof v==='object'&&!Array.isArray(v)&&Object.keys(v).length===keys.length&&keys.every(k=>Object.hasOwn(v,k));
const reply=(status,data)=>new Response(JSON.stringify(data),{status,headers:{'Content-Type':'application/json','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}});
const denied=(status,message)=>reply(status,{error:message});
const digest=v=>createHash('sha256').update(JSON.stringify(v)).digest('hex');
async function bodyOf(request){
 if(request.headers.get('content-type')?.split(';')[0].trim()!=='application/json')throw Error('JSON required');
 const reader=request.body?.getReader();if(!reader)throw Error('Missing body');
 const chunks=[];let size=0;
 try{for(;;){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>4096)throw Error('Too large');chunks.push(Buffer.from(value));}}
 finally{await reader.cancel();reader.releaseLock();}
 return JSON.parse(Buffer.concat(chunks).toString('utf8'));
}
export function createPlayerHostedLeagueHandler({enabled=false,communityEnabled=false,timedDaysEnabled=false,verifyIdentity,store,newSharedWorld,serviceOrigin}={}){
 if(enabled!==true)return async()=>denied(404,'Hosted leagues unavailable');
 if(typeof verifyIdentity!=='function'||typeof store?.create!=='function'||typeof store?.list!=='function'||typeof newSharedWorld!=='function'||typeof serviceOrigin!=='string'||new URL(serviceOrigin).origin!==serviceOrigin||new URL(serviceOrigin).protocol!=='https:')throw Error('Explicit reviewed hosting configuration required');
 return async request=>{
  try{
   const u=new URL(request.url);if(u.origin!==serviceOrigin||!['/hosted-leagues','/community-leagues'].includes(u.pathname))return denied(404,'Unknown endpoint');
   if(['x-account-id','x-account','x-user-id'].some(k=>request.headers.has(k)))return denied(400,'Unsupported identity header');
   const token=/^Bearer ([^\s]{1,8192})$/.exec(request.headers.get('authorization')??'')?.[1];if(!token)return denied(401,'Sign in required');
   const identity=await verifyIdentity(token);if(!identity||typeof identity.accountId!=='string'||!uuid.test(identity.accountId))return denied(401,'Verified account required');
   if(u.pathname==='/community-leagues'){
    if(communityEnabled!==true)return denied(404,'Community leagues unavailable');
    if(request.method!=='GET')return denied(405,'Unsupported method');
    const entries=[...u.searchParams];if(entries.some(([k,v])=>k==='after'?!uuid.test(v):k==='system'?!hostedLeagueSystem(v):true)||new Set(entries.map(([k])=>k)).size!==entries.length)return denied(400,'Invalid community filter');
    const rows=await store.list({systemId:u.searchParams.get('system'),after:u.searchParams.get('after')});
    // Explicit projection before sending anything; the store must not return raw snapshots.
    if(!Array.isArray(rows)||rows.length>26)throw Error('Invalid directory');
    const safe=rows.map(r=>{
      if(typeof r.worldId!=='string'||!uuid.test(r.worldId)||!hostedLeagueSystem(r.systemId)||!['rookie','standard','veteran'].includes(r.difficulty)||r.visibility!=='public'||r.phase!=='lobby'||!Number.isSafeInteger(r.managers)||!Number.isSafeInteger(r.maxManagers)||r.managers<1||r.maxManagers<2||r.maxManagers>16||r.managers>=r.maxManagers)throw Error('Invalid directory row');
      return {worldId:r.worldId,systemId:r.systemId,label:hostedLeagueSystem(r.systemId).label,difficulty:r.difficulty,managers:r.managers,maxManagers:r.maxManagers};
    });return reply(200,{leagues:safe.slice(0,25),nextCursor:safe.length===26?safe[24].worldId:null});
   }
   if(request.method!=='POST')return denied(405,'Unsupported method');
   if(request.headers.get('origin')!==serviceOrigin||u.search||request.headers.get('sec-fetch-site')&&request.headers.get('sec-fetch-site')!=='same-origin')return denied(403,'Invalid origin');
   let body;try{body=await bodyOf(request)}catch{return denied(400,'Invalid host settings')}
   if(!exact(body,'requestId','settings')||typeof body.requestId!=='string'||!uuid.test(body.requestId))return denied(400,'Invalid creation request');
   const settings=parseHostedLeagueSettings(body.settings,{communityEnabled,timedDaysEnabled});if(!settings)return denied(400,'Unsupported league system or settings');
   const worldId=randomUUID(),seed=randomBytes(4).readUInt32BE(),leagues=hostedLeagueSystem(settings.systemId).leagues;
   const state=newSharedWorld(worldId,identity.accountId,[],seed,'balanced-v1',leagues,'calendar');
   if(state.phase!=='lobby'||state.lobby.hostId!==identity.accountId||state.lobby.worldId!==worldId||state.lobby.revision!==0||state.lobby.managers.length!==1||state.lobby.managers[0].accountId!==identity.accountId||state.lobby.managers[0].clubId||state.receipts.length||state.settled.length||!state.calendar)throw Error('Invalid new league');
   if(settings.maxManagers>state.opening.clubs.length)return denied(400,'Maximum managers cannot exceed the clubs in this system');
   state.difficulty=settings.difficulty;
   state.hostedLeague={systemId:settings.systemId,visibility:settings.visibility,maxManagers:settings.maxManagers};
   if(settings.timedDayMinutes!==null)state.timedDays={minutes:settings.timedDayMinutes,deadlineAt:null};
   if(!validHostedLeagueMetadata(state.hostedLeague,state.opening))return denied(400,'Selected competition system unavailable');
   const result=await store.create({actor:identity.accountId,requestId:body.requestId.toLowerCase(),settingsHash:digest(settings),state});
   if(result?.status==='conflict')return denied(409,'Creation request already used with different settings');
   if(result?.status==='limit')return denied(409,'Active league or daily creation limit reached');
   if(result?.status!=='created'&&result?.status!=='existing'||!uuid.test(result.worldId))throw Error('Creation unconfirmed');
   return reply(result.status==='created'?201:200,{worldId:result.worldId});
  }catch{return denied(503,'Hosted league unavailable; retry the same creation request')}
 };
}

/** Concrete Postgres candidate using a separate creation role and the existing
 * public-beta realm only. No legacy worlds, login passwords, or migration applied.
 * READ and CREATE pools must be distinct and separately reviewed before wiring.
 */
export function createPlayerHostedLeagueStore({provisionPool,directoryPool,expectedProvisionLogin,expectedDirectoryLogin}={}){
 if(typeof provisionPool?.connect!=='function'||typeof directoryPool?.connect!=='function'||provisionPool===directoryPool||!/^hardwood_community_[a-z0-9_]{3,32}$/.test(expectedProvisionLogin??'')||!/^hardwood_public_beta_[a-z0-9_]{3,32}$/.test(expectedDirectoryLogin??'')||expectedProvisionLogin===expectedDirectoryLogin)throw Error('Separate scoped pools required');
 const transaction=async(pool,role,work)=>{
  const c=await pool.connect();let begun=false,discard;
  try{
   await c.query('BEGIN');begun=true;
   const check=await c.query('SELECT current_user AS login, rolsuper, rolcreaterole, rolcreatedb, rolbypassrls, rolreplication, rolcanlogin, pg_has_role(current_user,$1::name,\'MEMBER\') AS member FROM pg_roles WHERE rolname=current_user',[role]);
   const r=check.rows?.[0];const expected=role==='hardwood_community_provisioner'?expectedProvisionLogin:expectedDirectoryLogin;if(check.rows?.length!==1||!r||r.login!==expected||r.rolcanlogin!==true||r.rolsuper!==false||r.rolcreaterole!==false||r.rolcreatedb!==false||r.rolbypassrls!==false||r.rolreplication!==false||r.member!==true)throw Error('Restricted host role required');
   await c.query(role==='hardwood_community_provisioner'?'SET LOCAL ROLE hardwood_community_provisioner':'SET LOCAL ROLE hardwood_public_server');
   const value=await work(c);
   await c.query('COMMIT');begun=false;return value;
  }catch(e){if(begun)try{await c.query('ROLLBACK')}catch(error){discard=error;}else discard=e;throw e}
  finally{c.release(discard)}
 };
 return Object.freeze({
  async create({actor,requestId,settingsHash,state}){
   if(!uuid.test(actor)||!uuid.test(requestId)||! /^[a-f0-9]{64}$/.test(settingsHash)||!uuid.test(state?.lobby?.worldId)||state.lobby.hostId!==actor||!validHostedLeagueMetadata(state.hostedLeague,state.opening))throw Error('Invalid creation state');
   return transaction(provisionPool,'hardwood_community_provisioner',async c=>{
    // Serialise per host, including double-clicks from different devices.
    await c.query('SELECT pg_advisory_xact_lock(hashtextextended($1,972104))',[actor]);
    const prior=await c.query('SELECT world_id,settings_hash FROM hardwood_public_beta.hosted_league_creations WHERE host_id=$1 AND request_id=$2',[actor,requestId]);
    if(prior.rows.length===1)return prior.rows[0].settings_hash===settingsHash?{status:'existing',worldId:prior.rows[0].world_id}:{status:'conflict'};
    if(prior.rows.length!==0)throw Error('Invalid creation ledger');
    const counts=await c.query(`SELECT count(*) FILTER (WHERE w.phase<>'complete') AS active,
       count(*) FILTER (WHERE h.created_at>=now()-interval '1 day') AS recent
       FROM hardwood_public_beta.hosted_league_creations h
       JOIN hardwood_public_beta.worlds w ON w.id=h.world_id WHERE h.host_id=$1`,[actor]);
    const r=counts.rows?.[0],active=Number(r?.active),recent=Number(r?.recent);if(!Number.isSafeInteger(active)||active<0||!Number.isSafeInteger(recent)||recent<0)throw Error('Invalid host quota');
    if(active>=3||recent>=5)return {status:'limit'};
    const id=state.lobby.worldId;
    const a=await c.query('INSERT INTO hardwood_public_beta.worlds(id,host_id,revision,engine_version,difficulty,phase,snapshot) VALUES($1,$2,0,$3,$4,\'lobby\',$5::jsonb)',[id,actor,String(state.opening.engineVersion),state.difficulty,JSON.stringify(state)]);
    const b=await c.query('INSERT INTO hardwood_public_beta.memberships(world_id,account_id) VALUES($1,$2)',[id,actor]);
    const d=await c.query('INSERT INTO hardwood_public_beta.hosted_league_creations(host_id,request_id,world_id,settings_hash) VALUES($1,$2,$3,$4)',[actor,requestId,id,settingsHash]);
    if([a,b,d].some(row=>row.rowCount!==1))throw Error('Incomplete league creation');
    return {status:'created',worldId:id};
   });
  },
  async list({systemId,after}){
   if(systemId!==null&&!hostedLeagueSystem(systemId)||after!==null&&!uuid.test(after))throw Error('Invalid directory filter');
   return transaction(directoryPool,'hardwood_public_server',async c=>{
     // SQL filters out all private, legacy, full, started/completed worlds.
     // Only safe display fields leave the query, never host/account IDs or snapshot.
     const r=await c.query(`SELECT id AS world_id,difficulty,phase,
       snapshot->'hostedLeague'->>'systemId' AS system_id,
       snapshot->'hostedLeague'->>'visibility' AS visibility,
       (snapshot->'hostedLeague'->>'maxManagers')::int AS max_managers,
       jsonb_array_length(snapshot->'lobby'->'managers') AS managers
       FROM hardwood_public_beta.worlds WHERE phase='lobby'
       AND snapshot->'hostedLeague'->>'visibility'='public'
       AND jsonb_array_length(snapshot->'lobby'->'managers') < (snapshot->'hostedLeague'->>'maxManagers')::int
       AND ($1::text IS NULL OR snapshot->'hostedLeague'->>'systemId'=$1)
       AND ($2::uuid IS NULL OR id>$2) ORDER BY id LIMIT 26`,[systemId,after]);
     return r.rows.map(x=>({worldId:x.world_id,difficulty:x.difficulty,phase:x.phase,systemId:x.system_id,visibility:x.visibility,maxManagers:x.max_managers,managers:x.managers}));
   });
  }
 });
}
