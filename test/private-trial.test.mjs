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
const env={HC_PRIVATE_TRIAL_ENABLED:'1',HC_PRIVATE_TRIAL_ORIGIN:origin,HC_PRIVATE_TRIAL_PROJECT_REF:ref,HC_PRIVATE_TRIAL_PUBLISHABLE_KEY:key,
 HC_PRIVATE_TRIAL_ALLOWED_ACCOUNT_IDS:JSON.stringify([host,friend]),HC_PRIVATE_TRIAL_DB_TRANSPORT:'direct',HC_PRIVATE_TRIAL_DB_USER:'hardwood_trial_login',HC_PRIVATE_TRIAL_DB_PASSWORD:'never-public-secret',HC_PRIVATE_TRIAL_DB_CA:'-----BEGIN CERTIFICATE-----\nsynthetic-ca\n-----END CERTIFICATE-----',PORT:'10000'};
const vite=await viteServer({configFile:false,esbuild:{jsx:'automatic'},appType:'custom',server:{middlewareMode:true,watch:null,ws:false},optimizeDeps:{noDiscovery:true,include:[]}});
after(()=>vite.close());
const engine=await vite.ssrLoadModule('/src/game/sharedLeagueWorld.ts');
const {createTrialSession,validTrialConfig}=await vite.ssrLoadModule('/private-trial/trialAuth.ts');
test('explicit operator enable; only public project config goes to browser',()=>{
 assert.deepEqual(parseTrialConfig({}),{enabled:false});
 const c=parseTrialConfig(env);
 assert.ok(c.enabled);assert.equal(c.origin,origin);assert.equal(c.port,10000);assert.ok(validTrialConfig(c.publicConfig));
 assert.deepEqual(Object.keys(c.publicConfig).sort(),['apiBasePath','publishableKey','supabaseUrl','timedDaysAvailable']);
 assert.ok(!JSON.stringify(c.publicConfig).includes('never-public-secret')&&!JSON.stringify(c.publicConfig).includes(host));
 for(const change of [{HC_PRIVATE_TRIAL_ORIGIN:'http://private-test.invalid'},{HC_PRIVATE_TRIAL_PUBLISHABLE_KEY:'sb_secret_not_public'},{HC_PRIVATE_TRIAL_ALLOWED_ACCOUNT_IDS:'[]'},{HC_PRIVATE_TRIAL_ALLOWED_ACCOUNT_IDS:JSON.stringify([host,host])},{HC_PRIVATE_TRIAL_DB_PASSWORD:''},{PORT:'0'}])
  assert.throws(()=>parseTrialConfig({...env,...change}),/configuration is incomplete/);
 assert.equal(validTrialConfig({...c.publicConfig,timedDaysAvailable:true}),false);
 assert.equal(validTrialConfig({...c.publicConfig,supabaseUrl:'https://other.invalid'}),false);
 const pooled=parseTrialConfig({...env,HC_PRIVATE_TRIAL_DB_TRANSPORT:'session-pooler',HC_PRIVATE_TRIAL_DB_POOLER_HOST:'aws-0-synthetic-region.pooler.supabase.com',HC_PRIVATE_TRIAL_DB_USER:'hardwood_trial_login.'+ref});assert.equal(pooled.database.port,5432);assert.equal(pooled.database.transport,'session-pooler');
 assert.throws(()=>parseTrialConfig({...env,HC_PRIVATE_TRIAL_DB_TRANSPORT:'session-pooler',HC_PRIVATE_TRIAL_DB_POOLER_HOST:'wrong.invalid'}));
});
test('trial engine refuses all timed actions/start/view without changing actual general engine or untimed Ready',()=>{
 const trial=makeUntimedTrialEngine(engine);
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
 const trial=makeUntimedTrialEngine(engine);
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
