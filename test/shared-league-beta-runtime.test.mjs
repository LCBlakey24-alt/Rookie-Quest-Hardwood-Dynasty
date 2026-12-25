import assert from 'node:assert/strict';
import {test} from 'node:test';
import {createPrivateSharedLeagueRuntime,createHardwoodBetaIdentityVerifier,listPrivateCampaigns} from '../server/sharedLeagueBetaRuntime.mjs';
import {createPrivateLeagueProvisioner} from '../server/sharedLeagueProvisioner.mjs';
const host='00000000-0000-4000-8000-000000000021',friend='00000000-0000-4000-8000-000000000022',outsider='00000000-0000-4000-8000-000000000023',world='00000000-0000-4000-8000-000000000024';
const ref='abcdefghijklmnopqrst', key='sb_publishable_synthetic_test_key_123456789';
const config={projectRef:ref,projectUrl:`https://${ref}.supabase.co`,publishableKey:key,allowedAccountIds:[host,friend]};
function syntheticAuth(calls=[]){
  return async (input,init)=>{
    const u=new URL(typeof input==='string'?input:input.url);
    const headers=new Headers(init.headers);
    calls.push({path:u.pathname,host:u.hostname,auth:headers.get('authorization'),key:headers.get('apikey')});
    assert.equal(u.pathname,'/auth/v1/user');
    assert.equal(u.hostname,ref+'.supabase.co');
    const token=headers.get('authorization');
    const account={'Bearer host-auth':host,'Bearer friend-auth':friend,'Bearer outsider-auth':outsider,'Bearer anonymous-auth':host,'Bearer unconfirmed-auth':host}[token];
    if(!account)return new Response(JSON.stringify({message:'Invalid synthetic access token'}),{status:401,headers:{'Content-Type':'application/json'}});
    return new Response(JSON.stringify({id:account,is_anonymous:token==='Bearer anonymous-auth',email_confirmed_at:token==='Bearer unconfirmed-auth'?null:'2026-12-01T00:00:00Z',
      email:'synthetic@example.invalid',app_metadata:{},user_metadata:{accountId:outsider},aud:'authenticated',created_at:'2026-12-01T00:00:00Z'}),{status:200,headers:{'Content-Type':'application/json'}});
  };
}
const req=(path,token,extra={})=>new Request('https://beta.invalid'+path,{...extra,headers:{...(token?{Authorization:'Bearer '+token}:{}),...extra.headers}});
const read=async response=>({status:response.status,data:await response.json(),cache:response.headers.get('cache-control')});

test('default disabled; strict project and public-key configuration, no browser session trust',async()=>{
  const off=createPrivateSharedLeagueRuntime();
  assert.equal((await off(req('/worlds','host-auth'))).status,404);
  for(const invalid of [{projectRef:'wrong'},{projectUrl:'https://wrong.supabase.co'},{projectUrl:config.projectUrl+'/auth'},{publishableKey:'sb_secret_fake_secret_key_123456789'},{allowedAccountIds:[]}])
    assert.throws(()=>createHardwoodBetaIdentityVerifier({...config,...invalid}));
  const calls=[],verify=createHardwoodBetaIdentityVerifier({...config,fetchImpl:syntheticAuth(calls)});
  assert.deepEqual(await verify('host-auth'),{accountId:host});
  assert.deepEqual(await verify('friend-auth'),{accountId:friend});
  for(const token of ['outsider-auth','anonymous-auth','unconfirmed-auth','expired-auth'])assert.equal(await verify(token),null);
  assert.equal(calls.length,6);
  assert.ok(calls.every(call=>call.key===key));
  assert.ok(calls.every(call=>call.auth.startsWith('Bearer ')));
});

test('authenticated campaign discovery queries own membership only and returns paginated safe projection',async()=>{
  const calls=[],queries=[];
  const pool={async connect(){return {async query(sql,params){
    queries.push({sql,params});
    if(sql==='BEGIN'||sql==='COMMIT')return {rows:[]};
    if(sql.includes('FOR UPDATE'))return {rows:[]};
    assert.match(sql,/WHERE m\.account_id=\$1/);assert.match(sql,/LIMIT 26/);
    assert.ok(!sql.includes('snapshot'));
    const rows=params[0]===host?Array.from({length:26},(_,i)=>({world_id:'10000000-0000-4000-8000-'+String(i+1).padStart(12,'0'),phase:'lobby',revision:'0',difficulty:'standard',is_host:true,club_id:null,private_column:'should never escape'})): [];
    return {rows};
  },release(){}};}};
  const handler=createPrivateSharedLeagueRuntime({enabled:true,auth:{...config,fetchImpl:syntheticAuth(calls)},pool,
    applyCommand(){throw Error('No world actions in list test');},projectWorld(){throw Error('No raw world in list test');}});
  const first=await read(await handler(req('/worlds','host-auth')));
  assert.equal(first.status,200);assert.equal(first.cache,'no-store');assert.equal(first.data.campaigns.length,25);
  assert.deepEqual(first.data.campaigns[0],{worldId:'10000000-0000-4000-8000-000000000001',phase:'lobby',revision:0,difficulty:'standard',isHost:true,clubId:null});
  assert.equal(first.data.nextCursor,'10000000-0000-4000-8000-000000000025');
  await handler(req('/worlds?after='+first.data.nextCursor,'host-auth'));
  assert.deepEqual(queries.at(-1).params,[host,first.data.nextCursor]);
  assert.deepEqual((await read(await handler(req('/worlds','friend-auth')))).data,{campaigns:[],nextCursor:null});
  const before=queries.length;
  assert.equal((await handler(req('/worlds','outsider-auth'))).status,401);
  assert.equal((await handler(req('/worlds','host-auth',{headers:{'x-account-id':friend}}))).status,400);
  assert.equal((await handler(req('/worlds'))).status,401);
  assert.equal((await handler(req('/worlds?after=nope','host-auth'))).status,400);
  assert.equal((await handler(req('/worlds?after='+world+'&after='+world,'host-auth'))).status,400);
  assert.equal((await handler(req('/worlds','host-auth',{method:'POST'}))).status,405);
  assert.equal(queries.length,before);
  // Existing world routes also run the same genuine SDK + allowlist gate.
  assert.equal((await handler(req('/worlds/'+world,'outsider-auth'))).status,401);
  assert.equal((await handler(req('/worlds/'+world,'host-auth'))).status,404);
});

test('database failure fails closed and never leaks storage diagnostics',async()=>{
 const pool={async connect(){throw Error('storage-secret-never-return');}};
 const handler=createPrivateSharedLeagueRuntime({enabled:true,auth:{...config,fetchImpl:syntheticAuth()},pool,applyCommand(){},projectWorld(){}});
 const result=await read(await handler(req('/worlds','host-auth')));
 assert.equal(result.status,503);assert.ok(!JSON.stringify(result).includes('storage-secret'));
});

test('operator provisioning initializes host membership atomically and rejects non-allowlisted host',async()=>{
 const queries=[];let fail=false,commits=0,rollbacks=0;
 const pool={async connect(){return {async query(sql,args){
   queries.push({sql,args});
   if(sql==='COMMIT')commits++;
   if(sql==='ROLLBACK')rollbacks++;
   if(fail&&sql.startsWith('INSERT INTO hardwood_private.memberships'))throw Error('synthetic membership write rejected');
   return {rowCount:1};
 },release(){}};}};
 const newSharedWorld=(worldId,hostId,members,seed,recipe,leagues,mode)=>{
   assert.equal(recipe,'balanced-v1');assert.equal(mode,'calendar');assert.deepEqual(leagues,['BSBL']);assert.deepEqual(members,[]);
   return {phase:'lobby',difficulty:'standard',lobby:{worldId,hostId,revision:0,managers:[{accountId:hostId}]},receipts:[],settled:[],calendar:{day:100,lastDay:200},opening:{engineVersion:8}};
 };
 assert.throws(()=>createPrivateLeagueProvisioner());
 const provision=createPrivateLeagueProvisioner({enabled:true,pool,newSharedWorld,allowedAccountIds:[host]});
 await assert.rejects(provision({worldId:world,hostId:outsider,seed:1,leagues:['BSBL']}),/Invalid/);
 assert.equal(queries.length,0);
 assert.deepEqual(await provision({worldId:world,hostId:host,seed:31,leagues:['BSBL']}),{worldId:world,revision:0});
 assert.deepEqual(queries.map(x=>x.sql.split(' ').slice(0,2).join(' ')),['BEGIN','INSERT INTO','INSERT INTO','COMMIT']);
 assert.equal(JSON.parse(queries[1].args.at(-1)).lobby.hostId,host);assert.deepEqual(queries[2].args,[world,host]);
 fail=true;await assert.rejects(provision({worldId:world,hostId:host,seed:31,leagues:['BSBL']}),/membership write rejected/);
 assert.equal(rollbacks,1);assert.equal(commits,1);
});
