/** Server-only bounded due-date scanner. Importing does not schedule anything. */
import {createSharedLeagueDeadlineProcessor} from './sharedLeagueRequestAdapter.mjs';
import {createSharedLeaguePostgresStore} from './sharedLeaguePostgresStore.mjs';
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const integer=v=>v!==null&&v!==undefined&&typeof v!=='boolean'&&Number.isSafeInteger(Number(v))&&Number(v)>=0?Number(v):undefined;
const bound=(v,min,max,label)=>{if(!Number.isSafeInteger(v)||v<min||v>max)throw Error('Invalid '+label);return v};
const clock=v=>bound(v,0,Number.MAX_SAFE_INTEGER-3_600_000,'trusted server clock');
/** Only due identity metadata selected. CASE guards malformed JSON casts;
 * locked processor validates the complete stored world before any settlement. */
export async function dueSharedLeagueJobs(pool,{now,limit=8,after=null}){
 const at=clock(now);bound(limit,1,32,'poll batch');
 if(after!==null&&(!uuid.test(after.worldId)||integer(after.deadlineAt)===undefined))throw Error('Invalid due scan cursor');
 const c=await pool.connect();let discard;
 try{
  const r=await c.query("WITH candidates AS (SELECT id,revision,"+
    " CASE WHEN jsonb_typeof(snapshot->'timedDays'->'deadlineAt')='number' THEN (snapshot->'timedDays'->>'deadlineAt')::numeric END AS deadline_at,"+
    " CASE WHEN jsonb_typeof(snapshot->'calendar'->'day')='number' THEN (snapshot->'calendar'->>'day')::numeric END AS day"+
    " FROM hardwood_private.worlds WHERE phase='match')"+
    " SELECT id,revision,deadline_at,day FROM candidates"+
    " WHERE deadline_at BETWEEN 0 AND $1::numeric AND trunc(deadline_at)=deadline_at"+
    " AND ($2::numeric IS NULL OR deadline_at>$2::numeric OR (deadline_at=$2::numeric AND id>$3::uuid))"+
    " ORDER BY deadline_at,id LIMIT $4::integer",[at,after?.deadlineAt??null,after?.worldId??null,limit]);
  if(!Array.isArray(r.rows)||r.rows.length>limit)throw Error('Invalid due metadata');
  return r.rows.map(row=>{
   const deadlineAt=integer(row.deadline_at),revision=integer(row.revision),day=integer(row.day);
   if(typeof row.id!=='string'||!uuid.test(row.id)||deadlineAt===undefined)throw Error('Invalid due cursor row');
   return {worldId:row.id,deadlineAt,revision,day,valid:revision!==undefined&&day!==undefined};
  });
 }catch(e){discard=e;throw e;}finally{c.release(discard);}
}
const blank=()=>({scanned:0,advanced:0,stale:0,failed:0,deferred:0,queryFailed:false,busy:false});
/** Keyset rotation, per-world cooldown, bounded scan backoff. Duplicate workers
 * and restart are safe because the actual transaction rechecks exact revision,
 * date and deadline. Metrics never expose world identifiers or raw errors. */
export function createSharedLeagueDeadlinePoller({pool,advanceExpired,now=Date.now,batchSize=8,intervalMs=5000,maxBackoffMs=60000,onMetrics=()=>{}}={}){
 if(typeof pool?.connect!=='function'||typeof advanceExpired!=='function'||typeof now!=='function'||typeof onMetrics!=='function')throw Error('Due poller dependencies required');
 bound(batchSize,1,32,'poll batch');bound(intervalMs,1000,60000,'poll interval');bound(maxBackoffMs,intervalMs,300000,'poll backoff');
 const process=createSharedLeagueDeadlineProcessor({store:createSharedLeaguePostgresStore(pool),advanceExpired,now});
 let cursor=null,inFlight=null,running=false,timer,consecutiveFailures=0,generation=0;
 const cooldown=new Map();
 const failWorld=(id,at)=>{
  const attempts=Math.min(12,(cooldown.get(id)?.attempts??0)+1);
  if(cooldown.size>=512&&!cooldown.has(id))cooldown.delete(cooldown.keys().next().value);
  cooldown.set(id,{attempts,retryAt:at+Math.min(maxBackoffMs,intervalMs*2**attempts)});
 };
 async function scan(){
  const summary=blank();let rows,at;
  try{
   at=clock(now());
   rows=await dueSharedLeagueJobs(pool,{now:at,limit:batchSize,after:cursor});
   if(!rows.length&&cursor){cursor=null;rows=await dueSharedLeagueJobs(pool,{now:at,limit:batchSize})}
   consecutiveFailures=0;
  }catch{summary.queryFailed=true;consecutiveFailures=Math.min(12,consecutiveFailures+1);return summary;}
  if(rows.length===batchSize){const last=rows.at(-1);cursor={worldId:last.worldId,deadlineAt:last.deadlineAt};}else cursor=null;
  for(const job of rows){
   summary.scanned++;
   if((cooldown.get(job.worldId)?.retryAt??0)>at){summary.deferred++;continue;}
   if(!job.valid){summary.failed++;failWorld(job.worldId,at);continue;}
   try{
    const result=await process(job.worldId,{revision:job.revision,day:job.day,deadlineAt:job.deadlineAt});
    if(result.advanced)summary.advanced++;else summary.stale++;
    cooldown.delete(job.worldId);
   }catch{summary.failed++;failWorld(job.worldId,at);}
  }
  return summary;
 }
 async function pollOnce(){
  if(inFlight)return {...blank(),busy:true};
  inFlight=scan();
  try{const result=await inFlight;try{onMetrics({...result})}catch{/* metrics sink only */}return result;}
  finally{inFlight=null;}
 }
 function arm(delay,epoch){
  if(!running||generation!==epoch)return;
  timer=setTimeout(async()=>{try{await pollOnce()}finally{arm(Math.min(maxBackoffMs,intervalMs*2**consecutiveFailures),epoch)}},delay);
  timer.unref?.();
 }
 return {pollOnce,start(){if(running)return;running=true;generation++;arm(0,generation)},
  async stop(){running=false;generation++;clearTimeout(timer);if(inFlight)await inFlight;},
  get status(){return {running,busy:!!inFlight,backoffMs:Math.min(maxBackoffMs,intervalMs*2**consecutiveFailures)}}};
}
