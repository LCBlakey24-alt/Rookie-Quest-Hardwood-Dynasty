/**
 * LOCAL/TEST ONLY, not production authentication or a deployable API.
 * The trusted test harness provisions two synthetic sessions outside HTTP.
 * The server binds loopback, accepts opaque test tokens, and exposes only
 * authenticated projections and allowlisted actions. Never deploy this helper.
 */
import { createServer as createHttpServer } from 'node:http';
import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import { closeSync, existsSync, fsyncSync, mkdirSync, openSync, readFileSync, readdirSync, renameSync, unlinkSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { createServer as createViteServer } from 'vite';

const hash = value => createHash('sha256').update(value).digest('hex');
const tokenHash = token => hash('private-league-local-test:'+token);
const snapshotDigest = opening => hash(JSON.stringify(opening));
const validId = id => typeof id==='string' && /^[A-Za-z0-9_-]{1,64}$/.test(id);
const freeze = value => {
  if(value && typeof value==='object'){
    Object.values(value).forEach(freeze);
    Object.freeze(value);
  }
  return value;
};
const encode = record => JSON.stringify(record);
const isPlainObject = value => value && typeof value==='object' && !Array.isArray(value);

/** Single-process serializer with an exclusive data-directory lock. All mutations
 * after parsing the body are synchronous read/compute/atomic-replace transactions.
 * This is not a DB for multiple processes or cloud instances. A crashed lock is
 * recovered only by an operator after verifying the old process has stopped. */
function openStore(directory) {
  const dir=resolve(directory);
  mkdirSync(dir,{recursive:true,mode:0o700});
  const lockPath=join(dir,'.test-service.lock');
  const lock=openSync(lockPath,'wx',0o600);
  try { writeFileSync(lock,String(process.pid)); fsyncSync(lock); }
  catch(error){closeSync(lock);unlinkSync(lockPath);throw error;}
  let closed=false;
  const pathFor=id=>{if(!validId(id))throw new Error('Invalid world ID');return join(dir,id+'.json');};
  function read(id){
    if(closed)throw new Error('Test store closed');
    const path=pathFor(id);
    if(!existsSync(path))return;
    const record=JSON.parse(readFileSync(path,'utf8'));
    if(record.version!==1||record.state?.lobby?.worldId!==id||snapshotDigest(record.state.opening)!==record.openingDigest)throw new Error('World snapshot failed verification');
    freeze(record.state.opening);
    return record;
  }
  function write(record){
    if(closed)throw new Error('Test store closed');
    const id=record.state?.lobby?.worldId;
    const path=pathFor(id);
    if(record.version!==1||snapshotDigest(record.state.opening)!==record.openingDigest)throw new Error('Attempted opening-world mutation');
    const previous=read(id);
    if(previous&&previous.openingDigest!==record.openingDigest)throw new Error('Cannot replace opening world');
    const tmp=join(dir,'.'+id+'-'+randomBytes(12).toString('hex')+'.tmp');
    const fd=openSync(tmp,'wx',0o600);
    try {
      writeFileSync(fd,encode(record));fsyncSync(fd);
    } catch(error){closeSync(fd);unlinkSync(tmp);throw error;}
    closeSync(fd);
    try { renameSync(tmp,path); }
    catch(error){unlinkSync(tmp);throw error;}
    const d=openSync(dir,'r');
    try{fsyncSync(d);}finally{closeSync(d);}
  }
  return {read,write,worldIds(){return readdirSync(dir).filter(name=>/^[A-Za-z0-9_-]{1,64}\.json$/.test(name)).map(name=>name.slice(0,-5));},close(){if(!closed){closed=true;closeSync(lock);unlinkSync(lockPath);}}};
}

function actorFor(record,authorization){
  if(!record||typeof authorization!=='string'||!/^Bearer [A-Za-z0-9_-]{43}$/.test(authorization))return;
  const digest=Buffer.from(tokenHash(authorization.slice(7)),'hex');
  return record.sessions.find(session=>timingSafeEqual(Buffer.from(session.digest,'hex'),digest))?.accountId;
}
function send(res,status,body){
  if(res.destroyed||res.headersSent)return;
  res.writeHead(status,{'Content-Type':'application/json','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'});
  res.end(JSON.stringify(body));
}
async function readBody(req){
  let size=0;const parts=[];
  for await(const part of req){size+=part.length;if(size>16*1024)throw new Error('Request too large');parts.push(part);}
  return JSON.parse(Buffer.concat(parts).toString('utf8'));
}

export async function createPrivateLeagueTestService({dataDir,allowLocalTest=false,port=0,now=Date.now,deadlinePollMs=1000}={}){
  if(!allowLocalTest||typeof dataDir!=='string')throw new Error('Private league service is local test only; explicit opt-in required');
  if(typeof now!=='function'||!Number.isSafeInteger(deadlinePollMs)||deadlinePollMs<20||deadlinePollMs>60_000)throw new Error('Invalid local test clock');
  const store=openStore(dataDir);
  let vite,server,deadlineTimer;
  try {
    vite=await createViteServer({configFile:false,appType:'custom',optimizeDeps:{noDiscovery:true,include:[]},server:{middlewareMode:true,watch:null,ws:false}});
    const {newSharedWorld,applySharedWorldCommand,projectSharedWorld,advanceExpiredSharedWorld}=await vite.ssrLoadModule('/src/game/sharedLeagueWorld.ts');
    server=createHttpServer(async(req,res)=>{
      try{
        if(req.headers.host!=='127.0.0.1:'+server.address().port||req.headers.origin)return send(res,403,{error:'Local test client required'});
        const url=new URL(req.url,'http://127.0.0.1');
        const route=/^\/worlds\/([A-Za-z0-9_-]{1,64})(\/action)?$/.exec(url.pathname);
        if(!route||url.search)return send(res,404,{error:'Unknown endpoint'});
        const [,id,action]=route;
        const initial=store.read(id);
        const actor=actorFor(initial,req.headers.authorization);
        if(!actor)return send(res,401,{error:'Invalid test session'});
        if(req.method==='GET'&&!action)return send(res,200,projectSharedWorld(initial.state,actor));
        if(req.method!=='POST'||!action)return send(res,405,{error:'Unsupported method'});
        if(req.headers['content-type']?.split(';')[0].trim()!=='application/json')return send(res,415,{error:'JSON required'});
        let body;
        try{body=await readBody(req);}catch{return send(res,400,{error:'Invalid or oversized JSON'});}
        if(!isPlainObject(body)||Object.keys(body).length!==3||!['actionId','expectedRevision','command'].every(key=>Object.hasOwn(body,key)))return send(res,400,{error:'Invalid action envelope'});
        // Transaction begins after the last await: re-read to defeat races with another request.
        const current=store.read(id);
        const freshActor=actorFor(current,req.headers.authorization);
        if(!freshActor||freshActor!==actor)return send(res,401,{error:'Invalid test session'});
        const result=applySharedWorldCommand(current.state,actor,body.actionId,body.expectedRevision,body.command,now());
        if(!result.ok)return send(res,409,{error:result.reason,view:projectSharedWorld(current.state,actor)});
        if(!result.duplicate)store.write({...current,state:result.state});
        return send(res,200,{duplicate:!!result.duplicate,view:projectSharedWorld(result.state,actor)});
      }catch(error){
        // Never send stack traces, local paths, auth data or internal state.
        console.error('Private league LOCAL TEST transaction failed:',error.message);
        return send(res,500,{error:'Test transaction failed; reconnect before retrying'});
      }
    });
    server.requestTimeout=15_000;server.headersTimeout=10_000;
    await new Promise((ok,fail)=>{server.once('error',fail);server.listen(port,'127.0.0.1',ok);});
    // LOCAL TEST ONLY: actual process timer, no client request or host needed.
    // Synchronous read/compute/atomic replace shares the same exclusive directory
    // lock as HTTP actions, and discovers persisted worlds after restart.
    deadlineTimer=setInterval(()=>{
      try{
        for(const id of store.worldIds()){
          const record=store.read(id),state=record?.state;
          if(!state||state.phase!=='match'||!state.calendar||state.timedDays?.deadlineAt==null)continue;
          const result=advanceExpiredSharedWorld(state,state.lobby.revision,state.calendar.day,state.timedDays.deadlineAt,now());
          if(result.ok)store.write({...record,state:result.state});
        }
      }catch(error){console.error('Private league LOCAL TEST deadline failed:',error.message);}
    },deadlinePollMs);
    deadlineTimer.unref();
    const baseUrl='http://127.0.0.1:'+server.address().port;
    return {
      baseUrl,
      /** Trusted caller API; not HTTP. These are disposable synthetic test users.
       * Random tokens are returned once; only hashes are persisted alongside ACLs. */
      provisionTestWorld({worldId,recipe='balanced-v1',leagues=['BSBL'],seed=randomBytes(4).readUInt32LE(),mode='calendar'}={}){
        if(!validId(worldId)||store.read(worldId))throw new Error('Test world already exists or invalid ID');
        const hostId='synthetic-host',friendId='synthetic-friend';
        const rawTokens=[randomBytes(32).toString('base64url'),randomBytes(32).toString('base64url')];
        const state=JSON.parse(JSON.stringify(newSharedWorld(worldId,hostId,[friendId],seed,recipe,leagues,mode)));
        freeze(state.opening);
        store.write({version:1,openingDigest:snapshotDigest(state.opening),state,sessions:[{accountId:hostId,digest:tokenHash(rawTokens[0])},{accountId:friendId,digest:tokenHash(rawTokens[1])}]});
        return {worldId,hostToken:rawTokens[0],friendToken:rawTokens[1]};
      },
      async close(){
        clearInterval(deadlineTimer);
        await new Promise((ok,fail)=>{server.close(error=>error?fail(error):ok());server.closeAllConnections();});
        try{await vite.close();}finally{store.close();}
      },
    };
  }catch(error){
    clearInterval(deadlineTimer);
    if(server?.listening)await new Promise(ok=>server.close(ok));
    try{await vite?.close();}finally{store.close();}
    throw error;
  }
}
