import assert from 'node:assert/strict';
import {test,after} from 'node:test';
import {mkdtempSync,mkdirSync,writeFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {request as httpRequest} from 'node:http';
import {createServer as viteServer} from 'vite';
import {parseTrialConfig,makeUntimedTrialEngine,createPrivateTrialHost,createDisabledTrialHost} from '../private-trial/hostCore.mjs';
const host='11111111-1111-4111-8111-111111111111',friend='22222222-2222-4222-8222-222222222222',world='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const ref='abcdefghijklmnopqrst',origin='https://private-test.invalid',key='sb_publishable_synthetic_test_key_123456789';
const env={HC_PRIVATE_TRIAL_ENABLED:'1',HC_PRIVATE_TRIAL_WRITE_MODE:'safe',HC_PRIVATE_TRIAL_ORIGIN:origin,HC_PRIVATE_TRIAL_PROJECT_REF:ref,HC_PRIVATE_TRIAL_PUBLISHABLE_KEY:key,
 HC_PRIVATE_TRIAL_ALLOWED_ACCOUNT_IDS:JSON.stringify([host,friend]),HC_PRIVATE_TRIAL_DB_TRANSPORT:'direct',HC_PRIVATE_TRIAL_DB_USER:'hardwood_trial_login',HC_PRIVATE_TRIAL_DB_PASSWORD:'never-public-secret',HC_PRIVATE_TRIAL_DB_CA:'-----BEGIN CERTIFICATE-----\nsynthetic-ca\n-----END CERTIFICATE-----',PORT:'10000'};
const vite=await viteServer({configFile:false,esbuild:{jsx:'automatic'},appType:'custom',server:{middlewareMode:true,watch:null,ws:false},optimizeDeps:{noDiscovery:true,include:[]}});
after(()=>vite.close());
const engine=await vite.ssrLoadModule('/src/game/sharedLeagueWorld.ts');
const {createTrialSession,validTrialConfig}=await vite.ssrLoadModule('/private-trial/trialAuth.ts');
test('explicit operator enable; only public project config goes to browser',()=>{
 assert.deepEqual(parseTrialConfig({}),{enabled:false});
 const c=parseTrialConfig(env);
 assert.ok(c.enabled);assert.equal(c.origin,origin);assert.equal(c.port,10000);assert.ok(validTrialConfig(c.publicConfig));
 assert.deepEqual(Object.keys(c.publicConfig).sort(),['apiBasePath','publishableKey','supabaseUrl','timedDaysAvailable','writeMode']);
 assert.ok(!JSON.stringify(c.publicConfig).includes('never-public-secret')&&!JSON.stringify(c.publicConfig).includes(host));
 for(const change of [{HC_PRIVATE_TRIAL_ORIGIN:'http://private-test.invalid'},{HC_PRIVATE_TRIAL_PUBLISHABLE_KEY:'sb_secret_not_public'},{HC_PRIVATE_TRIAL_ALLOWED_ACCOUNT_IDS:'[]'},{HC_PRIVATE_TRIAL_ALLOWED_ACCOUNT_IDS:JSON.stringify([host,host])},{HC_PRIVATE_TRIAL_DB_PASSWORD:''},{PORT:'0'}])
  assert.throws(()=>parseTrialConfig({...env,...change}),/configuration is incomplete/);
 assert.equal(validTrialConfig({...c.publicConfig,timedDaysAvailable:true}),false);
 assert.equal(validTrialConfig({...c.publicConfig,writeMode:'unknown'}),false);
 assert.throws(()=>parseTrialConfig({...env,HC_PRIVATE_TRIAL_WRITE_MODE:'yes'}));
 assert.equal(parseTrialConfig({...env,HC_PRIVATE_TRIAL_WRITE_MODE:undefined}).writeMode,'readonly');
 assert.equal(parseTrialConfig({...env,HC_PRIVATE_TRIAL_WRITE_MODE:'live'}).publicConfig.writeMode,'live');
 assert.equal(validTrialConfig({...c.publicConfig,supabaseUrl:'https://other.invalid'}),false);
 const pooled=parseTrialConfig({...env,HC_PRIVATE_TRIAL_DB_TRANSPORT:'session-pooler',HC_PRIVATE_TRIAL_DB_POOLER_HOST:'aws-0-synthetic-region.pooler.supabase.com',HC_PRIVATE_TRIAL_DB_USER:'hardwood_trial_login.'+ref});assert.equal(pooled.database.port,5432);assert.equal(pooled.database.transport,'session-pooler');
 assert.throws(()=>parseTrialConfig({...env,HC_PRIVATE_TRIAL_DB_TRANSPORT:'session-pooler',HC_PRIVATE_TRIAL_DB_POOLER_HOST:'wrong.invalid'}));
});
test('trial engine refuses all timed actions/start/view without changing actual general engine or untimed Ready',()=>{
 const trial=makeUntimedTrialEngine(engine,'safe');
 let state=engine.newSharedWorld(world,host,[friend],78,'balanced-v1',['BSBL']);
 const apply=(actor,id,command)=>{const r=trial.applyCommand(state,actor,id,state.lobby.revision,command,100000);assert.equal(r.ok,true,r.reason);state=r.state;};
 const timed={kind:'timed-days',enabled:true,minutes:10};
 const original=structuredClone(state);
 assert.equal(trial.applyCommand(state,host,'deny',0,timed,100000).ok,false);assert.deepEqual(state,original);
 assert.equal(trial.applyCommand(state,host,'deny-off',0,{kind:'timed-days',enabled:false},100000).ok,false);
 const general=engine.applySharedWorldCommand(state,host,'ok-general',0,timed,100000);assert.equal(general.ok,true);
 assert.equal(trial.applyCommand(general.state,host,'deny-start',general.state.lobby.revision,{kind:'start'},100000).ok,false);
 assert.equal(trial.advanceExpired(general.state).ok,false);
 assert.throws(()=>trial.projectWorld({...general.state,phase:'match'},host),/Timed world unavailable/);
 apply(host,'host-claim',{kind:'claim',clubId:state.opening.clubs[0].club.id});
 apply(friend,'friend-claim',{kind:'claim',clubId:state.opening.clubs[1].club.id});
 apply(host,'host-ready',{kind:'ready',ready:true});apply(friend,'friend-ready',{kind:'ready',ready:true});
 apply(host,'start',{kind:'start'});const day=state.calendar.day;
 apply(host,'host-day',{kind:'day-ready',day,ready:true});assert.equal(state.calendar.day,day);
 apply(friend,'friend-day',{kind:'day-ready',day,ready:true});assert.equal(state.calendar.day,day+1);
 assert.equal(trial.projectWorld(state,host).timedDays,null);
});
test('existing account alone not sufficient; allowlisted list gates tokens, logout always blocks',async()=>{
 let token=null,requests=[],ended=0;
 const auth={async signIn(email,password){token=password==='synthetic'?(email==='allowed@example.invalid'?'allowed-token':'denied-token'):null;return !!token},
 async getToken(){return token},async signOut(){ended++;throw Error('synthetic offline logout')},onSignedOut(){return()=>{}}};
 const fetchImpl=async(path,init)=>{requests.push({path,auth:init.headers.Authorization});
  return init.headers.Authorization==='Bearer allowed-token'?new Response(JSON.stringify({campaigns:[],nextCursor:null}),{status:200}):new Response(JSON.stringify({error:'sensitive detail'}),{status:401})};
 const s=createTrialSession(auth,fetchImpl);
 await assert.rejects(s.client.campaigns(),/Sign in required/);assert.equal(requests.length,0);
 assert.equal(await s.signIn('denied@example.invalid','synthetic'),false);assert.equal(ended,1);
 await assert.rejects(s.client.campaigns(),/Sign in required/);assert.equal(requests.length,1);
 assert.equal(await s.signIn('allowed@example.invalid','synthetic'),true);
 assert.equal(requests.at(-1).path,'/api/private-league/worlds');assert.equal(requests.at(-1).auth,'Bearer allowed-token');
 await s.signOut();assert.equal(ended,2);await assert.rejects(s.client.campaigns(),/Sign in required/);
});
test('actual loopback HTTP host serves isolated assets, exact origin only; rejects spoofing/path/oversize and never exposes credentials',async()=>{
 const c=parseTrialConfig(env),dir=mkdtempSync(join(tmpdir(),'hc-private-host-test-'));mkdirSync(join(dir,'private-trial'));mkdirSync(join(dir,'assets'));
 writeFileSync(join(dir,'private-trial/index.html'),'<h1>Isolated trial</h1>');writeFileSync(join(dir,'assets/trial-abc.js'),'export{}');
 const seen=[];
 const service={async handle(req,{trustedPeerKey}){seen.push({url:req.url,peer:trustedPeerKey,auth:req.headers.get('authorization'),spoof:req.headers.get('x-account-id'),cookie:req.headers.get('cookie')});return new Response(JSON.stringify({campaigns:[],nextCursor:null}),{status:200})}};
 const server=createPrivateTrialHost({origin:c.origin,publicConfig:{...c.publicConfig,password:c.database.password,allowedAccountIds:c.auth.allowedAccountIds},uiDir:dir,service});
 await new Promise((ok,fail)=>{server.once('error',fail);server.listen(0,'127.0.0.1',ok)});
 const port=server.address().port;
 const req=(path,{method='GET',headers={},body=''}={})=>new Promise((ok,fail)=>{
  const r=httpRequest({host:'127.0.0.1',port,path,method,headers:{Host:new URL(origin).host,...headers}},res=>{const chunks=[];res.on('data',x=>chunks.push(x));res.on('end',()=>ok({status:res.statusCode,headers:res.headers,text:Buffer.concat(chunks).toString()}))});r.on('error',fail);r.end(body);
 });
 try{
  assert.equal((await req('/')).status,200);assert.equal((await req('/assets/trial-abc.js')).status,200);
  const config=await req('/private-trial-config.json');assert.equal(config.status,200);assert.ok(!config.text.includes('never-public-secret')&&!config.text.includes(host));assert.deepEqual(JSON.parse(config.text),c.publicConfig);
  assert.match(config.headers['content-security-policy'],/connect-src 'self' https:\/\/abcdefghijklmnopqrst\.supabase\.co/);
  assert.equal((await req('/.env')).status,404);assert.equal((await req('/src/App.tsx')).status,404);assert.equal((await req('/api/private-league/scheduler')).status,404);
  assert.equal((await req('/api/private-league/worlds',{headers:{Host:'wrong.invalid'}})).status,404);
  assert.equal((await req('/api/private-league/worlds',{method:'POST',headers:{Origin:'https://other.invalid'}})).status,403);
  assert.equal((await req('/api/private-league/worlds',{method:'POST'})).status,403);
  assert.equal((await req('/api/private-league/worlds',{method:'POST',headers:{Origin:origin,'Content-Length':'16385'},body:'x'.repeat(16385)})).status,413);
  assert.equal(seen.length,0);
  const ok=await req('/api/private-league/worlds',{headers:{Authorization:'Bearer synthetic','X-Account-Id':friend,Cookie:'secret-cookie'}});
  assert.equal(ok.status,200);assert.deepEqual(seen[0],{url:origin+'/api/private-league/worlds',peer:'127.0.0.1',auth:'Bearer synthetic',spoof:friend,cookie:null});
  assert.equal((await req('/healthz',{headers:{Host:'internal-probe.invalid'}})).status,204);
 }finally{server.closeAllConnections();await new Promise(ok=>server.close(ok));rmSync(dir,{recursive:true,force:true})}
});

test('disabled host exposes only process liveness, all private paths inaccessible and clean shutdown',async()=>{
 const server=createDisabledTrialHost();
 await new Promise((ok,fail)=>{server.once('error',fail);server.listen(0,'127.0.0.1',ok)});
 const base='http://127.0.0.1:'+server.address().port;
 try{assert.equal((await fetch(base+'/healthz')).status,204);
  for(const path of ['/','/index.html','/assets/trial.js','/private-trial-config.json','/api/private-league/worlds','/api/private-league/worlds/'+world])assert.equal((await fetch(base+path)).status,404);
  assert.equal((await fetch(base+'/healthz',{method:'POST'})).status,404);
 }finally{server.closeAllConnections();await new Promise(ok=>server.close(ok))}
});

test('private rotation is owner-only, bounds-checked, Ready-locked, persisted and used by the actual match engine',()=>{
 const trial=makeUntimedTrialEngine(engine,'safe');
 let state=engine.newSharedWorld(world,host,[friend],12345,'balanced-v1',['BSBL']);
 const fixture=state.opening.fixtures.find(f=>f.game.round===1);
 assert.ok(fixture);
 const apply=(actor,id,command)=>{const r=trial.applyCommand(state,actor,id,state.lobby.revision,command,100000);assert.equal(r.ok,true,r.reason);state=r.state;};
 const reject=(actor,id,command)=>{const before=JSON.stringify(state);const r=trial.applyCommand(state,actor,id,state.lobby.revision,command,100000);assert.equal(r.ok,false);assert.equal(JSON.stringify(state),before);};
 apply(host,'hclaim',{kind:'claim',clubId:fixture.game.homeTeamId});
 apply(friend,'fclaim',{kind:'claim',clubId:fixture.game.awayTeamId});
 apply(host,'hready',{kind:'ready',ready:true});apply(friend,'fready',{kind:'ready',ready:true});apply(host,'start',{kind:'start'});
 const home=trial.projectWorld(state,host),away=trial.projectWorld(state,friend);
 const rotation=structuredClone(home.own.rotation);
 const five=rotation.filter(r=>r.isStarter);const bench=rotation.filter(r=>!r.isStarter);assert.equal(five.length,5);assert.ok(bench.length);
 for(const r of rotation)r.minutes=r.isStarter?home.own.rotationMinutes:0;
 reject(friend,'cross-club',{kind:'rotation',rotation});
 reject(host,'duplicate-player',{kind:'rotation',rotation:rotation.map((r,i)=>i===1?{...r,playerId:rotation[0].playerId}:r)});
 reject(host,'bad-minutes',{kind:'rotation',rotation:rotation.map((r,i)=>i===0?{...r,minutes:49}:r)});
 reject(host,'bad-start',{kind:'rotation',rotation:rotation.map(r=>({...r,isStarter:false}))});
 reject(host,'extra-key',{kind:'rotation',rotation,clubId:fixture.game.awayTeamId});
 apply(host,'save-rotation',{kind:'rotation',rotation});
 const revision=state.lobby.revision;
 const duplicate=trial.applyCommand(state,host,'save-rotation',revision-1,{kind:'rotation',rotation},100000);assert.equal(duplicate.ok,true);assert.ok(duplicate.duplicate);
 assert.deepEqual(trial.projectWorld(state,host).own.rotation,rotation);
 assert.deepEqual(trial.projectWorld(state,friend).own.rotation,away.own.rotation);
 assert.ok(!JSON.stringify(trial.projectWorld(state,friend)).includes(bench[0].playerId));
 // Untrusted text cannot enter or leave trial, even if an old world contained it.
 reject(host,'raw-chat',{kind:'send-message',toClubId:fixture.game.awayTeamId,channel:'phone',text:'test message'});
 reject(host,'raw-block',{kind:'block-manager',clubId:fixture.game.awayTeamId,blocked:true});
 const old=engine.applySharedWorldCommand(state,host,'old-chat',state.lobby.revision,{kind:'send-message',toClubId:fixture.game.awayTeamId,channel:'phone',text:'legacy synthetic message'},100000);
 assert.ok(old.ok);assert.equal(trial.projectWorld(old.state,friend).managerContact,undefined);
 const day=state.calendar.day;apply(host,'day-h',{kind:'day-ready',day,ready:true});
 reject(host,'edit-locked',{kind:'rotation',rotation});
 assert.equal(state.calendar.day,day);
 state=JSON.parse(JSON.stringify(state));assert.deepEqual(trial.projectWorld(state,host).own.rotation,rotation);
 apply(friend,'day-f',{kind:'day-ready',day,ready:true});assert.equal(state.calendar.day,day+1);
 const settled=state.settled.find(f=>f.fixture.game.id===fixture.game.id);
 assert.ok(settled);assert.ok(settled.result.homeBoxScore.some(r=>r.minutes>0));
 for(const row of bench)assert.equal(settled.result.homeBoxScore.find(x=>x.playerId===row.playerId)?.minutes??0,0);
 assert.deepEqual(trial.projectWorld(state,host).own.rotation,rotation);
});

test('default read-only and compatible safe mode preserve existing live campaign and exact old retries',()=>{
 const live=makeUntimedTrialEngine(engine,'live'),safe=makeUntimedTrialEngine(engine,'safe'),readonly=makeUntimedTrialEngine(engine);
 let state=engine.newSharedWorld(world,host,[friend],42,'balanced-v1',['BSBL']),at=100000,n=0;
 const ledger=new Map();
 const apply=(mode,actor,command,id='mode-'+(++n),revision=state.lobby.revision,ok=true)=>{
  const authority={actorId:actor,actionId:id,receipt:ledger.get(actor+':'+id)??null};
  const r=mode.applyCommand(state,actor,id,revision,command,at,authority);
  assert.equal(r.ok,ok,r.reason);
  if(ok&&!r.duplicate){
   state=r.state;
   if(command.kind!=='fixture-clock')ledger.set(actor+':'+id,{actorId:actor,actionId:id,signature:JSON.stringify(engine.parseWorldCommand(command))});
  }
  return r;
 };
 const f=state.opening.fixtures[0].game;
 const before=structuredClone(state);
 apply(readonly,host,{kind:'claim',clubId:f.homeTeamId},'readonly-denied',0,false);
 assert.deepEqual(state,before);
 assert.deepEqual(readonly.projectWorld(state,host),safe.projectWorld(state,host));
 apply(safe,host,{kind:'claim',clubId:f.homeTeamId});apply(safe,friend,{kind:'claim',clubId:f.awayTeamId});
 assert.equal(state.receiptPolicy,'ledger-v1');
 apply(safe,host,{kind:'fixture-live',enabled:true},'safe-denied',state.lobby.revision,false);
 const optRevision=state.lobby.revision;
 apply(live,host,{kind:'fixture-live',enabled:true},'live-opt-in');
 const beforeRetry=state;
 assert.equal(apply(safe,host,{kind:'fixture-live',enabled:true},'live-opt-in',optRevision).duplicate,true);
 assert.equal(state,beforeRetry);
 // Safe mode blocks a previously configured but not-yet-started live lobby.
 for(const actor of [host,friend])apply(safe,actor,{kind:'ready',ready:true});
 apply(safe,host,{kind:'start'},'safe-deny-start',state.lobby.revision,false);
 const allowedDisable=safe.applyCommand(state,host,'safe-disable',state.lobby.revision,{kind:'fixture-live',enabled:false},at,{actorId:host,actionId:'safe-disable',receipt:null});
 assert.equal(allowedDisable.ok,true);assert.equal(allowedDisable.state.fixtureLive,undefined);
 // Under explicit live mode, start. Then switch to safe mode without changing
 // the persisted format or destroying the active fixture.
 const startRevision=state.lobby.revision;
 apply(live,host,{kind:'start'},'live-start');
 assert.equal(apply(safe,host,{kind:'start'},'live-start',startRevision).duplicate,true);
 const key=state.headsUp[0].key,day=state.calendar.day;
 apply(safe,host,{kind:'fixture-ready',fixture:key});apply(safe,friend,{kind:'fixture-ready',fixture:key});
 const due=state.headsUp[0].nextStepAt;at=due;
 apply(readonly,host,{kind:'fixture-clock',fixture:key,due},'read-only-clock',state.lobby.revision,false);
 assert.equal(safe.projectWorld(state,host).liveFixtures[0].clock.total,0);
 apply(safe,host,{kind:'fixture-clock',fixture:key,due});
 apply(safe,friend,{kind:'fixture-pause',fixture:key});
 state=JSON.parse(JSON.stringify(state));
 assert.equal(readonly.projectWorld(state,friend).liveFixtures[0].phase,'paused');
 apply(safe,host,{kind:'fixture-resume',fixture:key});apply(safe,friend,{kind:'fixture-resume',fixture:key});
 for(let i=0;i<100&&state.headsUp[0].phase==='playing';i++){
  const tickDue=state.headsUp[0].nextStepAt;at=tickDue;apply(safe,host,{kind:'fixture-clock',fixture:key,due:tickDue});
 }
 assert.equal(state.headsUp[0].phase,'complete');
 assert.equal(state.settled.filter(x=>x.fixture.game.id===f.id).length,1);
 apply(safe,host,{kind:'day-ready',day,ready:true});apply(safe,friend,{kind:'day-ready',day,ready:true});
 assert.equal(state.calendar.day,day+1);
 assert.equal(state.receiptPolicy,'ledger-v1');
});
test('read-only actual loopback host permits reads but cannot dispatch any POST including invite/clock',async()=>{
 const c=parseTrialConfig({...env,HC_PRIVATE_TRIAL_WRITE_MODE:undefined}),dir=mkdtempSync(join(tmpdir(),'hc-readonly-host-test-'));
 mkdirSync(join(dir,'private-trial'));writeFileSync(join(dir,'private-trial/index.html'),'<h1>Read-only trial</h1>');
 const seen=[];
 const service={async handle(req){seen.push(req.method);return new Response(JSON.stringify({ok:true}),{status:200})}};
 const server=createPrivateTrialHost({origin:c.origin,publicConfig:c.publicConfig,uiDir:dir,service});
 await new Promise((ok,fail)=>{server.once('error',fail);server.listen(0,'127.0.0.1',ok)});
 const port=server.address().port;
 const req=(path,method='GET')=>new Promise((ok,fail)=>{
  const r=httpRequest({host:'127.0.0.1',port,path,method,headers:{Host:new URL(origin).host,Origin:origin,Authorization:'Bearer synthetic','Content-Type':'application/json'}},res=>{let body='';res.on('data',x=>body+=x);res.on('end',()=>ok({status:res.statusCode,body}));});r.on('error',fail);r.end(method==='POST'?'{}':undefined);
 });
 try{
  const config=await req('/private-trial-config.json');assert.equal(JSON.parse(config.body).writeMode,'readonly');
  const base='/api/private-league/worlds/'+world;
  for(const path of [base,base+'/invites','/api/private-league/worlds'])assert.equal((await req(path)).status,200);
  for(const op of ['action','redeem','invite','revoke-invite','unknown'])assert.equal((await req(base+'/'+op,'POST')).status,503);
  assert.equal((await req('/api/private-league/worlds','POST')).status,503);
  assert.deepEqual(seen,['GET','GET','GET']);
 }finally{server.closeAllConnections();await new Promise(ok=>server.close(ok));rmSync(dir,{recursive:true,force:true})}
});
