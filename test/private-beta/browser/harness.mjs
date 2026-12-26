/** Explicitly opt-in loopback-only test harness, actual world/adapter; no real Auth or DB. */
import {createServer as http} from 'node:http';
import {readFileSync,mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {build,createServer as viteServer} from 'vite';
import {createPlayerHostedLeagueHandler} from '../../../server/playerHostedLeagueService.mjs';
import {createSharedLeagueRequestAdapter} from '../../../server/sharedLeagueRequestAdapter.mjs';
import {makeUntimedTrialEngine} from '../../../private-trial/hostCore.mjs';
if(process.env.HC_PRIVATE_BROWSER_QA!=='1')throw Error('Explicit loopback browser QA opt-in required');
const port=Number(process.env.HC_PRIVATE_BROWSER_PORT??'4197');
if(!Number.isInteger(port)||port<1024||port>65535)throw Error('Invalid local test port');
const output=mkdtempSync(join(tmpdir(),'hc-private-ui-'));
await build({configFile:false,publicDir:false,esbuild:{jsx:'automatic'},logLevel:'warn',build:{outDir:output,emptyOutDir:true,rollupOptions:{input:[resolve('test/private-beta/browser/harness.html'),resolve('test/private-beta/browser/trial-harness.html')]}}});
const vite=await viteServer({configFile:false,esbuild:{jsx:'automatic'},appType:'custom',server:{middlewareMode:true,watch:null,ws:false},optimizeDeps:{noDiscovery:true,include:[]}});
const {newSharedWorld,applySharedWorldCommand,projectSharedWorld}=await vite.ssrLoadModule('/src/game/sharedLeagueWorld.ts');
const host='11111111-1111-4111-8111-111111111111',friend='22222222-2222-4222-8222-222222222222';
const first='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',second='bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
let hostedRequests=new Map(),records,holdArmed=false,held=false,releaseHeld,dropDay=true;
const reset=()=>{if(releaseHeld)releaseHeld();releaseHeld=undefined;held=false;holdArmed=false;dropDay=true;hostedRequests=new Map();records=new Map([first,second].map((id,i)=>[id,{state:newSharedWorld(id,host,[],78+i,'balanced-v1',['BSBL']),invites:[]}]))};reset();
const verifyIdentity=async token=>token==='local-test-host'?{accountId:host}:token==='local-test-friend'?{accountId:friend}:null;
const store={async transact(id,cb){const result=cb(records.has(id)?structuredClone(records.get(id)):undefined);if(result.next)records.set(id,structuredClone(result.next));return result.response}};
const adapter=createSharedLeagueRequestAdapter({verifyIdentity,store,applyCommand:applySharedWorldCommand,projectWorld:projectSharedWorld,communityEnabled:true});
const trialAdapter=createSharedLeagueRequestAdapter({verifyIdentity,store,...makeUntimedTrialEngine({applySharedWorldCommand,projectSharedWorld},'safe')});
const hostedOrigin='https://hosted-ui-fixture.invalid';
const hostedEndpoint=createPlayerHostedLeagueHandler({enabled:true,communityEnabled:true,timedDaysEnabled:true,serviceOrigin:hostedOrigin,verifyIdentity,newSharedWorld,
 store:{async create({actor,requestId,settingsHash,state}){
 const key=actor+requestId,prior=hostedRequests.get(key);
 if(prior)return prior.hash===settingsHash?{status:'existing',worldId:prior.id}:{status:'conflict'};
 hostedRequests.set(key,{hash:settingsHash,id:state.lobby.worldId});records.set(state.lobby.worldId,{state:structuredClone(state),invites:[]});return {status:'created',worldId:state.lobby.worldId};
 },async list({systemId,after}){return [...records].filter(([id,{state:s}])=>s.phase==='lobby'&&s.hostedLeague?.visibility==='public'&&s.lobby.managers.length<s.hostedLeague.maxManagers&&(!systemId||systemId===s.hostedLeague.systemId)&&(!after||id>after)).sort(([a],[b])=>a.localeCompare(b)).slice(0,26).map(([id,{state:s}])=>({worldId:id,visibility:'public',phase:s.phase,systemId:s.hostedLeague.systemId,difficulty:s.difficulty,maxManagers:s.hostedLeague.maxManagers,managers:s.lobby.managers.length}));}}});
const json=(res,status,body)=>{res.writeHead(status,{'Content-Type':'application/json','Cache-Control':'no-store'});res.end(JSON.stringify(body))};
const server=http(async(req,res)=>{try{
 if(req.headers.host!=='127.0.0.1:'+port)return json(res,403,{error:'Local test only'});
 const url=new URL(req.url,'http://127.0.0.1:'+port);
 const trial=url.pathname.startsWith('/api/private-league/');if(trial)url.pathname=url.pathname.slice('/api/private-league'.length);
 if(url.pathname==='/__qa/reset'&&req.method==='POST'){reset();return json(res,200,{ok:true})}
 if(url.pathname==='/__qa/hold'&&req.method==='POST'){holdArmed=true;return json(res,200,{ok:true})}
 if(url.pathname==='/__qa/release'&&req.method==='POST'){if(releaseHeld)releaseHeld();return json(res,200,{ok:true})}
 if(url.pathname==='/__qa/state'){const s=records.get(first).state;return json(res,200,{held,revision:s.lobby.revision,day:s.calendar.day,receipts:s.receipts.length})}
 if(['/hosted-leagues','/community-leagues'].includes(url.pathname)){
  const parts=[];let length=0;for await(const part of req){length+=part.length;if(length>4096)return json(res,400,{error:'Too large'});parts.push(part)}
  const body=Buffer.concat(parts),headers=new Headers(req.headers);
  // Translate only the expressly enabled loopback origin into the synthetic
  // HTTPS fixture for this browser rehearsal; never use for real hosting.
  if(headers.get('origin')==='http://127.0.0.1:'+port)headers.set('origin',hostedOrigin);
  const response=await hostedEndpoint(new Request(hostedOrigin+url.pathname+url.search,{method:req.method,headers,...(body.length?{body}:{})}));
  res.writeHead(response.status,Object.fromEntries(response.headers));res.end(Buffer.from(await response.arrayBuffer()));return;
 }
 if(url.pathname==='/worlds'){
  const actor=await verifyIdentity(req.headers.authorization?.replace(/^Bearer /,''));if(!actor)return json(res,401,{error:'Verified account required'});
  if(req.method!=='GET')return json(res,405,{error:'Operator only'});
  const campaigns=[...records.values()].flatMap(({state})=>{const m=state.lobby.managers.find(x=>x.accountId===actor.accountId);return m?[{worldId:state.lobby.worldId,phase:state.phase,revision:state.lobby.revision,difficulty:state.difficulty,isHost:actor.accountId===state.lobby.hostId,clubId:m.clubId??null}]:[]});
  return json(res,200,{campaigns,nextCursor:null});
 }
 if(url.pathname.startsWith('/worlds/')){
  const parts=[];let length=0;for await(const part of req){length+=part.length;if(length>16384)return json(res,400,{error:'Too large'});parts.push(part)}
  const body=Buffer.concat(parts);const request=new Request(url,{method:req.method,headers:req.headers,...(body.length?{body}:{})});
  const response=await (trial?trialAdapter:adapter)(request);
  if(holdArmed&&url.pathname==='/worlds/'+first&&req.method==='GET'&&req.headers.authorization==='Bearer local-test-host'){holdArmed=false;held=true;await new Promise(resolve=>{releaseHeld=()=>{releaseHeld=undefined;held=false;resolve()}})}
  if(dropDay&&req.method==='POST'&&url.pathname.endsWith('/action')&&req.headers.authorization==='Bearer local-test-host'&&response.ok&&JSON.parse(body.toString()).command.kind==='day-ready'){dropDay=false;return json(res,503,{error:'Synthetic lost acknowledgement'})}
  res.writeHead(response.status,Object.fromEntries(response.headers));res.end(Buffer.from(await response.arrayBuffer()));return;
 }
 if(url.pathname==='/test/private-beta/browser/harness.html'||url.pathname==='/test/private-beta/browser/trial-harness.html'||/^\/assets\/[A-Za-z0-9_.-]+\.(?:js|css)$/.test(url.pathname)){
  const file=join(output,url.pathname);const type=url.pathname.endsWith('.html')?'text/html':url.pathname.endsWith('.css')?'text/css':'text/javascript';
  res.writeHead(200,{'Content-Type':type,'Cache-Control':'no-store'});res.end(readFileSync(file));return;
 }
 return json(res,404,{error:'Unknown local test resource'});
}catch{if(!res.headersSent)json(res,500,{error:'Synthetic QA failure'})}});
await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(port,'127.0.0.1',resolve)});console.log('Private browser QA ready http://127.0.0.1:'+port);
async function close(){if(releaseHeld)releaseHeld();server.closeAllConnections();await new Promise(resolve=>server.close(resolve));await vite.close();rmSync(output,{recursive:true,force:true})}
process.once('SIGTERM',()=>void close());process.once('SIGINT',()=>void close());
