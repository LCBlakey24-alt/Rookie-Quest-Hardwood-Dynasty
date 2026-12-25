/** Native, disposable PostgreSQL 17 and ephemeral OpenPGP key. No production
 * project/credentials accepted, no output of key material or rows. */
import assert from 'node:assert/strict';
import {test} from 'node:test';
import {randomUUID,createHash} from 'node:crypto';
import {mkdtempSync,mkdirSync,readFileSync,rmSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,isAbsolute} from 'node:path';
import {pathToFileURL} from 'node:url';
import {execFileSync} from 'node:child_process';
import {build} from 'vite';
import {createSharedLeaguePostgresStore} from '../../server/sharedLeaguePostgresStore.mjs';
import {createSharedLeagueRequestAdapter} from '../../server/sharedLeagueRequestAdapter.mjs';
import {verifyPrivateLeagueRole} from '../../server/sharedLeaguePrivateService.mjs';
import {makeUntimedTrialEngine} from '../../private-trial/hostCore.mjs';
import {archiveQuery,connectorArchiveSQL,manifestSQL,normalizedManifest,verifiedCiphertext,restoreDisposableArchive} from './archive-core.mjs';
const enabled=process.env.HC_PRIVATE_ARCHIVE_QA==='1';
const hash=x=>createHash('sha256').update(x).digest('hex');
const jsonHash=x=>hash(JSON.stringify(x));
const schema=name=>readFileSync(new URL('../../db/hardwood/'+name,import.meta.url),'utf8');
const sourceName='hardwood_archive_source_ci',targetName='hardwood_archive_restore_ci';
const host='11111111-1111-4111-8111-111111111111',friend='22222222-2222-4222-8222-222222222222';
const ids=[host,friend];
const legacyId='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',liveId='bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const quiet=(cmd,args,extra={})=>execFileSync(cmd,args,{stdio:['ignore','pipe','ignore'],maxBuffer:67108864,...extra});
test('native PostgreSQL 17 public-key encrypted exact private archive, isolated restore, retry and fixture continuation',{skip:!enabled,timeout:240000},async()=>{
 const entry=process.env.HC_NATIVE_PG_MODULE;assert.ok(entry&&isAbsolute(entry),'Pinned native PG module required');
 const {default:pg}=await import(pathToFileURL(entry).href);
 const base={host:'127.0.0.1',port:5432,user:'postgres',password:'hardwood-archive-ci-test-only',ssl:false,connectionTimeoutMillis:5000};
 const admin=new pg.Pool({...base,database:sourceName,max:3});
 let dest,poolSource,poolTarget,client;
 const temp=mkdtempSync(join(tmpdir(),'hardwood-archive-qa-')),keyDir=join(temp,'ephemeral-key');mkdirSync(keyDir,{mode:0o700});
 const manifest=async db=>normalizedManifest((await db.query(manifestSQL)).rows[0].manifest);
 try{
  const fresh=(await admin.query("SELECT current_database() AS db,current_setting('server_version_num')::int/10000 AS major,to_regnamespace('hardwood_private') IS NULL AND to_regnamespace('auth') IS NULL AS fresh, NOT EXISTS(SELECT FROM pg_database WHERE datname='hardwood_archive_restore_ci') AS target_absent")).rows[0];
  assert.deepEqual(fresh,{db:sourceName,major:17,fresh:true,target_absent:true});
  await admin.query('CREATE ROLE anon; CREATE ROLE authenticated');
  await admin.query('CREATE DATABASE '+targetName);
  dest=new pg.Pool({...base,database:targetName,max:3});
  async function prepare(db,first){
   await db.query("CREATE SCHEMA auth; CREATE TABLE auth.users(id uuid PRIMARY KEY);"+
    " CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$SELECT NULLIF(current_setting('request.jwt.claim.sub',true),'')::uuid$$;"+
    " CREATE FUNCTION auth.jwt() RETURNS jsonb LANGUAGE sql STABLE AS $$SELECT COALESCE(NULLIF(current_setting('request.jwt.claims',true),'')::jsonb,'{}'::jsonb)$$;");
   await db.query('INSERT INTO auth.users(id) VALUES($1),($2)',ids);
   await db.query(schema('account-foundation.sql'));
   const roleSQL=schema('shared-league-server-role.sql');
   // The same NOLOGIN role already exists cluster-wide for the second DB.
   await db.query(first?roleSQL:roleSQL.replace(/^create role hardwood_shared_server[^;]+;\s*$/mi,''));
  }
  await prepare(admin,true);await prepare(dest,false);
  await admin.query('CREATE SCHEMA extensions; CREATE EXTENSION pgcrypto WITH SCHEMA extensions');
  await admin.query("CREATE ROLE hardwood_archive_ci LOGIN PASSWORD 'archive-role-test-only' NOSUPERUSER NOBYPASSRLS; GRANT hardwood_shared_server TO hardwood_archive_ci;");
  const app={...base,user:'hardwood_archive_ci',password:'archive-role-test-only',max:3};
  poolSource=new pg.Pool({...app,database:sourceName});poolTarget=new pg.Pool({...app,database:targetName});
  assert.equal(await verifyPrivateLeagueRole(poolSource,'hardwood_archive_ci'),true);
  assert.equal(await verifyPrivateLeagueRole(poolTarget,'hardwood_archive_ci'),true);
  await build({configFile:false,publicDir:false,logLevel:'warn',build:{ssr:'src/game/sharedLeagueWorld.ts',outDir:join(temp,'engine'),emptyOutDir:true}});
  const engine=await import(pathToFileURL(join(temp,'engine/sharedLeagueWorld.js')).href);
  let now=100000;
  const newState=id=>engine.newSharedWorld(id,host,[friend],42,'balanced-v1',['BSBL']);
  async function seed(state){
   await admin.query('INSERT INTO hardwood_private.worlds(id,host_id,revision,engine_version,difficulty,phase,snapshot) VALUES($1,$2,$3,$4,$5,$6,$7::jsonb)',[state.lobby.worldId,host,state.lobby.revision,String(state.opening.engineVersion),state.difficulty,state.phase,JSON.stringify(state)]);
   for(const m of state.lobby.managers)await admin.query('INSERT INTO hardwood_private.memberships(world_id,account_id,club_id) VALUES($1,$2,$3)',[state.lobby.worldId,m.accountId,m.clubId??null]);
   if(state.receipts.length)await admin.query("INSERT INTO hardwood_private.action_receipts(world_id,account_id,action_id,signature,revision) SELECT $1,(r->>'actorId')::uuid,r->>'actionId',r->>'signature',n FROM jsonb_array_elements($2::jsonb) WITH ORDINALITY AS t(r,n)",[state.lobby.worldId,JSON.stringify(state.receipts)]);
   for(const f of state.settled)await admin.query('INSERT INTO hardwood_private.fixture_settlements(world_id,season,league,fixture_id,result) VALUES($1,$2,$3,$4,$5::jsonb)',[state.lobby.worldId,state.opening.season,f.fixture.league,f.fixture.game.id,JSON.stringify(f)]);
  }
  const seedCommand=(s,actor,id,command)=>{
   const r=engine.applySharedWorldCommand(s,actor,id,s.lobby.revision,command,now);
   assert.equal(r.ok,true,'Synthetic fixture setup failed');return r.state;
  };
  let legacy=newState(legacyId),f=legacy.opening.fixtures[0].game;
  for(const [actor,id,cmd] of [[host,'legacy-claim-h',{kind:'claim',clubId:f.homeTeamId}],[friend,'legacy-claim-f',{kind:'claim',clubId:f.awayTeamId}],[host,'legacy-ready-h',{kind:'ready',ready:true}],[friend,'legacy-ready-f',{kind:'ready',ready:true}],[host,'legacy-start',{kind:'start'}]])legacy=seedCommand(legacy,actor,id,cmd);
  const oldDay=legacy.calendar.day;
  legacy=seedCommand(legacy,host,'legacy-day-h',{kind:'day-ready',day:oldDay,ready:true});
  legacy=seedCommand(legacy,friend,'legacy-day-f',{kind:'day-ready',day:oldDay,ready:true});
  assert.ok(legacy.settled.length>0&&legacy.receiptPolicy===undefined);await seed(legacy);
  let live=newState(liveId);f=live.opening.fixtures[0].game;
  live=seedCommand(live,host,'ancient-claim',{kind:'claim',clubId:f.homeTeamId});
  live=seedCommand(live,friend,'ancient-friend',{kind:'claim',clubId:f.awayTeamId});
  for(let i=2;i<150;i++)live=seedCommand(live,host,'historic-'+i,{kind:'ready',ready:i%2===0});
  await seed(live);
  await admin.query('INSERT INTO hardwood_private.invites(token_hash,world_id,expires_at,redeemed_by,redeemed_at) VALUES($1,$2,$3,$4,$5)',[hash('synthetic-invite'),liveId,new Date(900000),friend,new Date(100000)]);
  const deps=store=>({verifyIdentity:async t=>t==='h'?{accountId:host}:t==='f'?{accountId:friend}:null,store,now:()=>now});
  function adapter(store,mode){return createSharedLeagueRequestAdapter({...deps(store),...makeUntimedTrialEngine(engine,mode)});}
  const sourceStore=createSharedLeaguePostgresStore(poolSource);
  const sourceAdapter=adapter(sourceStore,'live');
  const act=async(handler,id,token,revision,actionId,command)=>{
   const r=await handler(new Request('https://synthetic.invalid/worlds/'+id+'/action',{method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify({actionId,expectedRevision:revision,command})}));
   return {status:r.status,body:await r.json()};
  };
  const view=async(handler,id,token)=>{const r=await handler(new Request('https://synthetic.invalid/worlds/'+id,{headers:{Authorization:'Bearer '+token}}));assert.equal(r.status,200,'Synthetic world reopen failed');return r.json();};
  let v=await view(sourceAdapter,liveId,'h'),n=0;
  const cmd=async(token,command)=>{const r=await act(sourceAdapter,liveId,token,v.revision,'new-'+(++n),command);assert.equal(r.status,200,'Synthetic native action failed');v=r.body.view;};
  await cmd('h',{kind:'fixture-live',enabled:true});await cmd('h',{kind:'ready',ready:true});await cmd('f',{kind:'ready',ready:true});await cmd('h',{kind:'start'});
  const key=v.liveFixtures[0].fixture;
  await cmd('h',{kind:'fixture-ready',fixture:key});await cmd('f',{kind:'fixture-ready',fixture:key});now=v.liveFixtures[0].nextStepAt;
  await cmd('h',{kind:'fixture-clock',fixture:key,due:now});await cmd('f',{kind:'fixture-pause',fixture:key});
  assert.equal(v.liveFixtures[0].phase,'paused');
  const persisted=(await admin.query('SELECT snapshot FROM hardwood_private.worlds WHERE id=$1',[liveId])).rows[0].snapshot;
  assert.equal(persisted.receiptPolicy,'ledger-v1');assert.equal(persisted.receipts.length,128);
  assert.ok(!persisted.receipts.some(r=>r.actionId==='ancient-claim'));
  const expected=await manifest(admin);
  assert.equal(expected.worlds.count,2);assert.equal(expected.memberships.count,4);assert.equal(expected.invites.count,1);
  assert.ok(expected.action_receipts.count>150&&expected.fixture_settlements.count>0);
  // Synthetic disposable recipient; private key is NEVER a SQL parameter or log.
  quiet('gpg',['--homedir',keyDir,'--batch','--pinentry-mode','loopback','--passphrase','','--quick-generate-key','Hardwood Disposable QA <archive-qa@example.invalid>','rsa2048','cert','1d']);
  const listing=quiet('gpg',['--homedir',keyDir,'--batch','--with-colons','--list-keys']).toString('utf8');
  const fingerprint=listing.split('\n').find(x=>x.startsWith('fpr:'))?.split(':')[9];
  assert.ok(/^[A-F0-9]{40}$/.test(fingerprint??''),'Synthetic recipient generation failed');
  quiet('gpg',['--homedir',keyDir,'--batch','--pinentry-mode','loopback','--passphrase','','--quick-add-key',fingerprint,'rsa2048','encr','1d']);
  const ownerPublicKey=quiet('gpg',['--homedir',keyDir,'--batch','--armor','--export',fingerprint]).toString('utf8');
  const options={ownerPublicKey,expectedSyntheticIds:ids,expectedManifest:expected,maxCiphertextBytes:1048576};
  // Exercise connector's text-only SQL form against native PostgreSQL 17.
  const packed=(await admin.query(connectorArchiveSQL(options))).rows[0];
  const bytes=verifiedCiphertext(packed,expected);
  const transportPath=join(temp,'synthetic-owner-archive.pgp');writeFileSync(transportPath,bytes,{mode:0o600});
  const plaintext=quiet('gpg',['--homedir',keyDir,'--batch','--pinentry-mode','loopback','--passphrase','','--decrypt',transportPath]).toString('utf8');
  assert.throws(()=>verifiedCiphertext({...packed,ciphertext_base64:packed.ciphertext_base64.slice(0,-4)},expected),/verification failed/);
  // Identity and manifest mismatch, and too-large transport, return metadata only.
  for(const [opts,status] of [[{...options,expectedSyntheticIds:[host]},'identity-mismatch'],[{...options,expectedManifest:{...expected,worlds:{...expected.worlds,count:999}}},'manifest-mismatch'],[{...options,maxCiphertextBytes:1},'ciphertext-too-large']]){
   const q=archiveQuery(opts),r=(await admin.query(q.sql,q.params)).rows[0];
   assert.equal(r.status,status);assert.equal(r.ciphertext_base64,null);
  }
  assert.deepEqual(await manifest(admin),expected,'Source archive query must be read only');
  client=await dest.connect();
  const empty=await manifest(dest);
  // Validly shaped, corrupted settlement data is rejected by digest and rolls
  // back all five tables. No partial restoration.
  const tampered=JSON.parse(plaintext);tampered.tables.fixture_settlements[0].result.result.homeScore++;
  await assert.rejects(restoreDisposableArchive({client,plaintext:JSON.stringify(tampered),expectedSyntheticIds:ids,expectedManifest:expected}),/verification failed/);
  assert.deepEqual(await manifest(dest),empty);
  await assert.rejects(restoreDisposableArchive({client,plaintext,expectedSyntheticIds:[host],expectedManifest:expected}),/verification failed/);
  const restored=await restoreDisposableArchive({client,plaintext,expectedSyntheticIds:ids,expectedManifest:expected});
  assert.deepEqual(restored,expected);
  await assert.rejects(restoreDisposableArchive({client,plaintext,expectedSyntheticIds:ids,expectedManifest:expected}),/verification failed/);
  assert.deepEqual(await manifest(dest),expected,'Existing destination must never be overwritten');
  client.release();client=undefined;
  const restoredAdapter=adapter(createSharedLeaguePostgresStore(poolTarget),'safe');
  for(const id of [legacyId,liveId])for(const token of ['h','f'])assert.equal(jsonHash(await view(restoredAdapter,id,token)),jsonHash(await view(sourceAdapter,id,token)),'Restored authorized projection differs');
  const retry=await act(restoredAdapter,liveId,'h',0,'ancient-claim',{kind:'claim',clubId:f.homeTeamId});
  assert.equal(retry.status,200);assert.equal(retry.body.duplicate,true);
  const conflict=await act(restoredAdapter,liveId,'h',v.revision,'ancient-claim',{kind:'claim',clubId:f.awayTeamId});
  assert.equal(conflict.status,409);assert.deepEqual(await manifest(dest),expected);
  let restoredView=await view(restoredAdapter,liveId,'h');
  for(const token of ['h','f']){
   const r=await act(restoredAdapter,liveId,token,restoredView.revision,'restore-resume-'+token,{kind:'fixture-resume',fixture:key});
   assert.equal(r.status,200);restoredView=r.body.view;
  }
  now=restoredView.liveFixtures[0].nextStepAt;
  const progressed=await act(restoredAdapter,liveId,'h',restoredView.revision,'restored-next-minute',{kind:'fixture-clock',fixture:key,due:now});
  assert.equal(progressed.status,200);assert.equal(progressed.body.view.liveFixtures[0].clock.total,2);
  assert.deepEqual(await manifest(admin),expected,'Source never changed during restored fixture progression');
  console.log('Disposable PostgreSQL 17 encrypted/native restore verified: five table digests/counts, legacy and bounded worlds, evicted retry/conflict, tamper rollback, no overwrite, live fixture resume.');
 }finally{
  if(client)client.release();
  if(poolSource)await poolSource.end();if(poolTarget)await poolTarget.end();if(dest)await dest.end();await admin.end();
  try{quiet('gpgconf',['--homedir',keyDir,'--kill','all'])}catch{}
  rmSync(temp,{recursive:true,force:true});
 }
});
