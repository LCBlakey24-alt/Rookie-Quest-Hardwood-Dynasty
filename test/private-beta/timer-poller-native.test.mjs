/** Explicit native disposable PostgreSQL test. No production address/secret accepted. */
import assert from 'node:assert/strict';
import {test} from 'node:test';
import {randomUUID} from 'node:crypto';
import {mkdtempSync,readFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,isAbsolute} from 'node:path';
import {pathToFileURL} from 'node:url';
import {build} from 'vite';
import {createSharedLeagueRequestAdapter} from '../../server/sharedLeagueRequestAdapter.mjs';
import {createSharedLeaguePostgresStore} from '../../server/sharedLeaguePostgresStore.mjs';
import {createSharedLeagueDeadlinePoller} from '../../server/sharedLeagueDeadlinePoller.mjs';
import {makeUntimedTrialEngine} from '../../private-trial/hostCore.mjs';
import {verifyPrivateLeagueRole,createVerifiedSessionTimeoutPool} from '../../server/sharedLeaguePrivateService.mjs';
const enabled=process.env.HC_PRIVATE_TIMER_QA==='1';
const host=randomUUID(),friend=randomUUID(),a='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',b='bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',c='cccccccc-cccc-4ccc-8ccc-cccccccccccc';
const sql=name=>readFileSync(new URL('../../db/hardwood/'+name,import.meta.url),'utf8');
test('native timer: two workers race final Ready, rollback/restart, corrupt row isolation and lock timeout', {skip:!enabled,timeout:300000},async()=>{
 const entry=process.env.HC_NATIVE_PG_MODULE;assert.ok(entry&&isAbsolute(entry));
 const {default:pg}=await import(pathToFileURL(entry).href);
 const cfg={host:'127.0.0.1',port:5432,database:'hardwood_timer_disposable_ci',user:'postgres',password:'hardwood-timer-ci-test-only',ssl:false,connectionTimeoutMillis:5000};
 const admin=new pg.Pool({...cfg,max:3}),temp=mkdtempSync(join(tmpdir(),'hc-timer-native-'));
 let pool,held;
 try{
  const check=await admin.query("SELECT current_database() AS db,to_regnamespace('hardwood_private') AS private_schema,to_regnamespace('auth') AS auth_schema");
  assert.deepEqual(check.rows[0],{db:cfg.database,private_schema:null,auth_schema:null});
  await admin.query("CREATE ROLE anon; CREATE ROLE authenticated; CREATE SCHEMA auth; CREATE TABLE auth.users(id uuid PRIMARY KEY);"+
   " CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$SELECT NULLIF(current_setting('request.jwt.claim.sub',true),'')::uuid$$;"+
   " CREATE FUNCTION auth.jwt() RETURNS jsonb LANGUAGE sql STABLE AS $$SELECT COALESCE(NULLIF(current_setting('request.jwt.claims',true),'')::jsonb,'{}'::jsonb)$$;");
  await admin.query('INSERT INTO auth.users(id) VALUES($1),($2)',[host,friend]);
  await admin.query(sql('account-foundation.sql'));await admin.query(sql('shared-league-server-role.sql'));
  await admin.query("CREATE ROLE hardwood_timer_ci LOGIN PASSWORD 'timer-role-test-only' NOSUPERUSER NOBYPASSRLS; GRANT hardwood_shared_server TO hardwood_timer_ci;");
  pool=new pg.Pool({...cfg,user:'hardwood_timer_ci',password:'timer-role-test-only',max:6,lock_timeout:250,statement_timeout:5000,query_timeout:6000});
  assert.equal(await verifyPrivateLeagueRole(pool,'hardwood_timer_ci'),true);
  const session=await createVerifiedSessionTimeoutPool(pool).connect();
  try{const settings=await session.query("SELECT current_setting('statement_timeout') AS statement,current_setting('lock_timeout') AS lock,current_setting('idle_in_transaction_session_timeout') AS idle");assert.deepEqual(settings.rows[0],{statement:'15s',lock:'2500ms',idle:'1min'});}
  finally{await session.query("SELECT set_config('statement_timeout','5000ms',false),set_config('lock_timeout','250ms',false),set_config('idle_in_transaction_session_timeout','0',false)");session.release();}
  await assert.rejects(verifyPrivateLeagueRole(admin,'postgres'),/restricted/);
  await build({configFile:false,publicDir:false,logLevel:'warn',build:{ssr:'src/game/sharedLeagueWorld.ts',outDir:temp,emptyOutDir:true}});
  const {newSharedWorld,applySharedWorldCommand,projectSharedWorld,advanceExpiredSharedWorld}=await import(pathToFileURL(join(temp,'sharedLeagueWorld.js')).href);
  let now=100000;
  const store=createSharedLeaguePostgresStore(pool),deps={verifyIdentity:async token=>token==='host'?{accountId:host}:token==='friend'?{accountId:friend}:null,store,applyCommand:applySharedWorldCommand,projectWorld:projectSharedWorld,now:()=>now};
  let adapter=createSharedLeagueRequestAdapter(deps);
  const action=async(id,token,actionId,expectedRevision,command,handler=adapter)=>{
   const r=await handler(new Request('https://private.invalid/worlds/'+id+'/action',{method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify({actionId,expectedRevision,command})}));
   return {status:r.status,body:await r.json()};
  };
  async function create(id,minutes){
   const initial=newSharedWorld(id,host,[friend],17,'balanced-v1',['BSBL']);
   await admin.query('INSERT INTO hardwood_private.worlds(id,host_id,revision,engine_version,difficulty,phase,snapshot) VALUES($1,$2,0,$3,$4,$5,$6::jsonb)',[id,host,String(initial.opening.engineVersion),initial.difficulty,initial.phase,JSON.stringify(initial)]);
   await admin.query('INSERT INTO hardwood_private.memberships(world_id,account_id) VALUES($1,$2),($1,$3)',[id,host,friend]);
   const clubs=initial.opening.clubs;
   let view;
   for(const [i,[token,command]] of [['host',{kind:'claim',clubId:clubs[0].club.id}],['friend',{kind:'claim',clubId:clubs[1].club.id}],['host',{kind:'timed-days',enabled:true,minutes}],['host',{kind:'ready',ready:true}],['friend',{kind:'ready',ready:true}],['host',{kind:'start'}]].entries()){
    const r=await action(id,token,'setup-'+i,i,command);assert.equal(r.status,200,JSON.stringify(r.body));view=r.body.view;
   }
   return view;
  }
  const snapshot=async id=>(await admin.query('SELECT snapshot FROM hardwood_private.worlds WHERE id=$1',[id])).rows[0].snapshot;
  const poll=(p=pool,batchSize=2)=>createSharedLeagueDeadlinePoller({pool:p,advanceExpired:advanceExpiredSharedWorld,now:()=>now,batchSize,intervalMs:1000,maxBackoffMs:4000});
  const first=await create(a,60);
  const h=await action(a,'host','host-day',first.revision,{kind:'day-ready',day:first.calendar.day,ready:true});assert.equal(h.status,200);
  now=first.timedDays.deadlineAt;
  const early=createSharedLeagueRequestAdapter({...deps,now:()=>now-1});
  const p1=poll(pool,1),p2=poll(pool,1);
  const [ready]=await Promise.all([action(a,'friend','friend-day',h.body.view.revision,{kind:'day-ready',day:first.calendar.day,ready:true},early),p1.pollOnce(),p2.pollOnce()]);
  assert.ok([200,409].includes(ready.status));const afterA=await snapshot(a);
  assert.equal(afterA.calendar.day,first.calendar.day+1);assert.equal(afterA.lobby.revision,h.body.view.revision+1);
  const corrupt=await create(b,5),good=await create(c,5);
  // Simulated out-of-band corruption only on this disposable test database.
  await admin.query("UPDATE hardwood_private.worlds SET snapshot=jsonb_set(snapshot,'{calendar,day}','\"invalid\"'::jsonb) WHERE id=$1",[b]);
  now=good.timedDays.deadlineAt;assert.equal(now,corrupt.timedDays.deadlineAt);
  let rejectFinal=true;
  const brokenPool={async connect(){const client=await pool.connect();return {async query(q,args){
   if(rejectFinal&&q.startsWith('UPDATE hardwood_private.worlds')&&args[0]===c){rejectFinal=false;throw Error('QA injected final write failure');}
   return client.query(q,args);
  },release(e){client.release(e)}}}};
  const fault=poll(brokenPool);
  const broken=await fault.pollOnce();assert.equal(broken.failed,2);assert.equal(broken.advanced,0);
  assert.equal((await snapshot(c)).lobby.revision,good.revision);assert.equal((await snapshot(c)).calendar.day,good.calendar.day);
  assert.equal((await fault.pollOnce()).deferred,2);
  // Process restart has no local cursor; persisted due world can settle after rollback.
  now+=3000;const recovered=poll();const r=await recovered.pollOnce();assert.equal(r.failed,1);assert.equal(r.advanced,1);
  const afterC=await snapshot(c);assert.equal(afterC.calendar.day,good.calendar.day+1);assert.equal(afterC.lobby.revision,good.revision+1);
  now=afterC.timedDays.deadlineAt;
  // A held world row times out and rolls back instead of blocking indefinitely.
  held=await admin.connect();await held.query('BEGIN');await held.query('SELECT id FROM hardwood_private.worlds WHERE id=$1 FOR UPDATE',[c]);
  const locked=await poll().pollOnce();assert.ok(locked.failed>=1);await held.query('ROLLBACK');held.release();held=undefined;
  assert.equal((await snapshot(c)).lobby.revision,afterC.lobby.revision);
  // Two fresh workers contend for the same persisted date; only one can settle.
  await Promise.all([poll().pollOnce(),poll().pollOnce()]);
  const last=await snapshot(c);assert.equal(last.calendar.day,afterC.calendar.day+1);assert.equal(last.lobby.revision,afterC.lobby.revision+1);
  const counts=await admin.query('SELECT count(*)::int AS total_count,count(DISTINCT (season,league,fixture_id))::int AS unique_count FROM hardwood_private.fixture_settlements WHERE world_id=$1',[c]);
  assert.equal(counts.rows[0].total_count,counts.rows[0].unique_count);
  assert.deepEqual(last.settled.length,counts.rows[0].total_count);
  // A separate untimed live fixture uses the exact same native locked store,
  // receipt ledger and fixture-settlement ledger; no scheduler or real accounts.
  const liveId='dddddddd-dddd-4ddd-8ddd-dddddddddddd';
  const opening=newSharedWorld(liveId,host,[friend],42,'balanced-v1',['BSBL']);
  const fixture=opening.opening.fixtures[0].game;
  await admin.query('INSERT INTO hardwood_private.worlds(id,host_id,revision,engine_version,difficulty,phase,snapshot) VALUES($1,$2,0,$3,$4,$5,$6::jsonb)',[liveId,host,String(opening.opening.engineVersion),opening.difficulty,opening.phase,JSON.stringify(opening)]);
  await admin.query('INSERT INTO hardwood_private.memberships(world_id,account_id) VALUES($1,$2),($1,$3)',[liveId,host,friend]);
  let seq=0,view;
  const liveAction=async(token,command)=>{const r=await action(liveId,token,'live-'+(++seq),view?.revision??0,command);assert.equal(r.status,200,JSON.stringify(r.body).slice(0,400));view=r.body.view;};
  for(const [token,command] of [['host',{kind:'claim',clubId:fixture.homeTeamId}],['friend',{kind:'claim',clubId:fixture.awayTeamId}],['host',{kind:'fixture-live',enabled:true}],['host',{kind:'ready',ready:true}],['friend',{kind:'ready',ready:true}],['host',{kind:'start'}]])await liveAction(token,command);
  const fixtureId=view.liveFixtures[0].fixture;
  await liveAction('host',{kind:'fixture-ready',fixture:fixtureId});
  await liveAction('friend',{kind:'fixture-ready',fixture:fixtureId});
  const firstDue=view.liveFixtures[0].nextStepAt,firstRev=view.revision;
  const earlyTick=await action(liveId,'host','early-clock',firstRev,{kind:'fixture-clock',fixture:fixtureId,due:firstDue});
  assert.equal(earlyTick.status,409);now=firstDue;
  const command={kind:'fixture-clock',fixture:fixtureId,due:firstDue};
  const collided=await Promise.all([action(liveId,'host','clock-a',firstRev,command),action(liveId,'friend','clock-b',firstRev,command)]);
  assert.deepEqual(collided.map(r=>r.status).sort(),[200,409]);
  view=collided.find(r=>r.status===200).body.view;
  assert.equal(view.liveFixtures[0].clock.total,1);
  const lateRepeat=await action(liveId,'host','clock-repeat',view.revision,command);assert.equal(lateRepeat.status,409);
  await liveAction('host',{kind:'fixture-pause',fixture:fixtureId});
  now+=60000;
  const pausedSnapshot=await snapshot(liveId);assert.equal(pausedSnapshot.headsUp[0].nextStepAt,null);
  assert.equal((await action(liveId,'friend','paused-clock',view.revision,command)).status,409);
  const safeEngine=makeUntimedTrialEngine({applySharedWorldCommand,projectSharedWorld},'safe');
  adapter=createSharedLeagueRequestAdapter({...deps,...safeEngine});
  await liveAction('host',{kind:'fixture-resume',fixture:fixtureId});await liveAction('friend',{kind:'fixture-resume',fixture:fixtureId});
  let persisted=await snapshot(liveId),nextDue=persisted.headsUp[0].nextStepAt;
  assert.equal(nextDue,now+4000);now=nextDue;
  // Inject a failed final world UPDATE in a transaction. The clock remains
  // unchanged, then two new requests can safely race the same due identity.
  let failClock=true;
  const faultyStore=createSharedLeaguePostgresStore({async connect(){const c=await pool.connect();return {async query(q,args){if(failClock&&q.startsWith('UPDATE hardwood_private.worlds')&&args[0]===liveId){failClock=false;throw Error('Clock rollback QA');}return c.query(q,args);},release(e){c.release(e)}}}});
  const faulty=createSharedLeagueRequestAdapter({...deps,...safeEngine,store:faultyStore});
  const clockCommand={kind:'fixture-clock',fixture:fixtureId,due:nextDue};
  assert.equal((await action(liveId,'host','fault-clock',view.revision,clockCommand,faulty)).status,503);
  assert.deepEqual(await snapshot(liveId),persisted);
  const receiptsBefore=persisted.receipts.length;
  await liveAction('friend',clockCommand);
  assert.equal(view.liveFixtures[0].clock.total,2);
  for(let i=0;i<100&&view.liveFixtures[0].phase==='playing';i++){
   now=view.liveFixtures[0].nextStepAt;await liveAction('host',{kind:'fixture-clock',fixture:fixtureId,due:now});
  }
  assert.equal(view.liveFixtures[0].phase,'complete');
  persisted=await snapshot(liveId);assert.equal(persisted.receipts.length,receiptsBefore);
  const ledger=await admin.query('SELECT count(*)::int AS n FROM hardwood_private.fixture_settlements WHERE world_id=$1 AND fixture_id=$2',[liveId,fixture.id]);
  assert.equal(ledger.rows[0].n,1);
  assert.equal(persisted.settled.filter(x=>x.fixture.game.id===fixture.id).length,1);
  // Migrate an actual old self-contained world at its 1,024-action limit.
  // Build its genuine historical receipts with the legacy engine first, then
  // seed the disposable DB exactly as a previously committed old world.
  const legacyId='eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee';
  let legacy=newSharedWorld(legacyId,host,[friend],44,'balanced-v1',['BSBL']);
  const historical=(actor,command,id)=>{const r=applySharedWorldCommand(legacy,actor,id,legacy.lobby.revision,command,now);assert.equal(r.ok,true,r.reason);legacy=r.state};
  historical(host,{kind:'claim',clubId:legacy.opening.clubs[0].club.id},'old-claim');
  historical(friend,{kind:'claim',clubId:legacy.opening.clubs[1].club.id},'old-friend');
  for(let i=2;i<1024;i++)historical(host,{kind:'ready',ready:i%2===0},'old-'+i);
  assert.equal(legacy.receipts.length,1024);assert.equal(legacy.receiptPolicy,undefined);
  await admin.query('INSERT INTO hardwood_private.worlds(id,host_id,revision,engine_version,difficulty,phase,snapshot) VALUES($1,$2,$3,$4,$5,$6,$7::jsonb)',[legacyId,host,legacy.lobby.revision,String(legacy.opening.engineVersion),legacy.difficulty,legacy.phase,JSON.stringify(legacy)]);
  await admin.query('INSERT INTO hardwood_private.memberships(world_id,account_id,club_id) VALUES($1,$2,$3),($1,$4,$5)',[legacyId,host,legacy.lobby.managers[0].clubId,friend,legacy.lobby.managers[1].clubId]);
  await admin.query("INSERT INTO hardwood_private.action_receipts(world_id,account_id,action_id,signature,revision) SELECT $1,(r->>'actorId')::uuid,r->>'actionId',r->>'signature',n FROM jsonb_array_elements($2::jsonb) WITH ORDINALITY AS t(r,n)",[legacyId,JSON.stringify(legacy.receipts)]);
  const migrate=await action(legacyId,'host','new-1025',legacy.lobby.revision,{kind:'ready',ready:true});
  assert.equal(migrate.status,200,JSON.stringify(migrate.body).slice(0,400));
  let lv=migrate.body.view;
  let ls=await snapshot(legacyId);
  assert.equal(ls.receiptPolicy,'ledger-v1');assert.equal(ls.receipts.length,128);
  assert.ok(!ls.receipts.some(x=>x.actionId==='old-claim'));
  assert.equal((await action(legacyId,'host','safe-no-new-live',lv.revision,{kind:'fixture-live',enabled:true})).status,409);
  assert.deepEqual(await snapshot(legacyId),ls);
  const ancientRetry=await action(legacyId,'host','old-2',2,{kind:'ready',ready:true});
  assert.equal(ancientRetry.status,200);assert.equal(ancientRetry.body.duplicate,true);
  const ancientConflict=await action(legacyId,'host','old-2',lv.revision,{kind:'ready',ready:false});
  assert.equal(ancientConflict.status,409);assert.deepEqual(await snapshot(legacyId),ls);
  // New store instance: exact authoritative lookup survives restart.
  adapter=createSharedLeagueRequestAdapter({...deps,...safeEngine,store:createSharedLeaguePostgresStore(pool)});
  assert.equal((await action(legacyId,'host','old-2',2,{kind:'ready',ready:true})).body.duplicate,true);
  const fReady=await action(legacyId,'friend','new-friend-ready',lv.revision,{kind:'ready',ready:true});
  assert.equal(fReady.status,200);lv=fReady.body.view;
  const newStart=await action(legacyId,'host','new-start',lv.revision,{kind:'start'});
  assert.equal(newStart.status,200);lv=newStart.body.view;
  const legacyDay=lv.calendar.day;
  const firstReady=await action(legacyId,'host','new-day-a',lv.revision,{kind:'day-ready',day:legacyDay,ready:true});
  assert.equal(firstReady.status,200);lv=firstReady.body.view;
  ls=await snapshot(legacyId);
  let receiptFault=true;
  const failedReceiptStore=createSharedLeaguePostgresStore({async connect(){const c=await pool.connect();return {async query(q,args){if(receiptFault&&q.startsWith('UPDATE hardwood_private.worlds')&&args[0]===legacyId){receiptFault=false;throw Error('Receipt cache rollback QA');}return c.query(q,args);},release(e){c.release(e)}}}});
  const receiptFaultAdapter=createSharedLeagueRequestAdapter({...deps,...safeEngine,store:failedReceiptStore});
  const dayCommand={kind:'day-ready',day:legacyDay,ready:true};
  assert.equal((await action(legacyId,'friend','new-day-b',lv.revision,dayCommand,receiptFaultAdapter)).status,503);
  assert.deepEqual(await snapshot(legacyId),ls);
  const receiptRace=await Promise.all([action(legacyId,'friend','new-day-b',lv.revision,dayCommand),action(legacyId,'friend','new-day-b',lv.revision,dayCommand)]);
  assert.ok(receiptRace.every(x=>x.status===200));assert.equal(receiptRace.filter(x=>x.body.duplicate).length,1);
  lv=receiptRace[0].body.view;assert.equal(lv.calendar.day,legacyDay+1);
  const receiptCount=await admin.query('SELECT count(*)::int AS n FROM hardwood_private.action_receipts WHERE world_id=$1',[legacyId]);
  assert.equal(receiptCount.rows[0].n,1029);
  assert.equal((await snapshot(legacyId)).receipts.length,128);
  console.log('Native existing 1024-receipt migration, ancient retry/conflict, rollback, race:',receiptCount.rows[0].n,'durable receipts');


 }finally{if(held){await held.query('ROLLBACK');held.release()}if(pool)await pool.end();await admin.end();rmSync(temp,{recursive:true,force:true})}
});
