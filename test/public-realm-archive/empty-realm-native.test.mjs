import assert from 'node:assert/strict';
import {test} from 'node:test';
import {readFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import {isAbsolute} from 'node:path';
import {installDisposableEmptyRealm,baselineArchive,presenceSQL,firstInstallSQL,emptyDigest} from './empty-realm.mjs';
const enabled=process.env.HC_PUBLIC_EMPTY_REALM_QA==='1';
const migration=name=>readFileSync(new URL('../../db/hardwood/'+name,import.meta.url),'utf8');
test('native empty realm restoration and independent private/solo preservation',{skip:!enabled,timeout:60000},async()=>{
 const entry=process.env.HC_NATIVE_PG_MODULE;assert.ok(entry&&isAbsolute(entry));
 const {default:pg}=await import(pathToFileURL(entry).href);
 const config={host:'127.0.0.1',user:'postgres',password:'hardwood-public-empty-ci-test-only',ssl:false,connectionTimeoutMillis:5000};
 const source=new pg.Client({...config,port:5432,database:'hardwood_public_empty_source_ci'});
 const restore=new pg.Client({...config,port:5433,database:'hardwood_public_empty_restore_ci'});
 const person='11111111-1111-4111-8111-111111111111';
 const id='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
 try{
  await source.connect();await restore.connect();
  async function prepare(client){
   await client.query('CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE authenticator; CREATE ROLE service_role; CREATE ROLE supabase_auth_admin;');
   await client.query("CREATE SCHEMA auth; CREATE TABLE auth.users(id uuid PRIMARY KEY); CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$SELECT NULL::uuid$$; CREATE FUNCTION auth.jwt() RETURNS jsonb LANGUAGE sql STABLE AS $$SELECT '{}'::jsonb$$;");
   await client.query(migration('account-foundation.sql'));
   await client.query(migration('shared-league-server-role.sql'));
   await client.query(migration('shared-league-provisioner-role.sql'));
   await client.query('INSERT INTO auth.users VALUES($1)',[person]);
   await client.query("INSERT INTO hardwood_private.worlds(id,host_id,engine_version,difficulty,phase,snapshot) VALUES($1,$2,'test','standard','lobby','{}')",[id,person]);
   await client.query('INSERT INTO hardwood_private.memberships(world_id,account_id) VALUES($1,$2)',[id,person]);
   await client.query("INSERT INTO public.hc_career_checkpoints(owner_id,career_id,revision,label,payload) VALUES($1,$2,1,'local sentinel','{}')",[person,id]);
  }
  await prepare(source);await prepare(restore);
  const fingerprint=async c=>(await c.query("SELECT (SELECT jsonb_agg(to_jsonb(x)) FROM hardwood_private.worlds x) AS worlds,(SELECT jsonb_agg(to_jsonb(x)) FROM hardwood_private.memberships x) AS memberships,(SELECT jsonb_agg(to_jsonb(x)) FROM public.hc_career_checkpoints x) AS solo,(SELECT jsonb_agg(to_jsonb(x) ORDER BY schemaname,tablename,policyname) FROM pg_policies x WHERE schemaname='hardwood_private' OR tablename='hc_career_checkpoints') AS policies")).rows[0];
  const beforeSource=await fingerprint(source),beforeRestore=await fingerprint(restore);
  const installed=await installDisposableEmptyRealm(source);
  assert.equal(installed.created,true);
  const baseline=installed.archive;
  assert.equal(Object.keys(baseline.campaigns).length,5);
  assert.deepEqual(baseline.admissions,{count:0,sha256:emptyDigest});
  assert.equal(JSON.stringify(baseline).includes(person),false);
  assert.deepEqual(await installDisposableEmptyRealm(source,baseline),{created:false,archive:baseline});
  await assert.rejects(source.query(firstInstallSQL),/already exists/);await source.query('ROLLBACK');
  assert.deepEqual(await baselineArchive(source),baseline);
  await restore.query('CREATE SCHEMA hardwood_public_beta');
  await assert.rejects(installDisposableEmptyRealm(restore,baseline),/verification failed/);
  assert.deepEqual((await restore.query(presenceSQL)).rows[0],{campaigns:true,admissions:false,server_role:false,provisioner_role:false});
  await restore.query('DROP SCHEMA hardwood_public_beta');
  await assert.rejects(installDisposableEmptyRealm(restore,{...baseline,catalogSha256:'0'.repeat(64)}),/verification failed/);
  assert.deepEqual((await restore.query(presenceSQL)).rows[0],{campaigns:false,admissions:false,server_role:false,provisioner_role:false});
  assert.deepEqual(await installDisposableEmptyRealm(restore,baseline),{created:true,archive:baseline});
  assert.deepEqual(await fingerprint(source),beforeSource);assert.deepEqual(await fingerprint(restore),beforeRestore);
  const denied=(await restore.query("SELECT NOT has_schema_privilege('hardwood_public_server',to_regnamespace('hardwood_private'),'USAGE') AS no_private, NOT has_table_privilege('hardwood_public_server',to_regclass('public.hc_career_checkpoints'),'SELECT') AS no_solo, NOT has_table_privilege('hardwood_public_server',to_regclass('hardwood_public_admissions.slots'),'SELECT') AS no_slots, NOT has_schema_privilege('anon',to_regnamespace('hardwood_public_beta'),'USAGE') AS no_anon")).rows[0];
  assert.deepEqual(denied,{no_private:true,no_solo:true,no_slots:true,no_anon:true});
  await restore.query("INSERT INTO hardwood_public_admissions.slots(slot,email_digest,expires_at,active) VALUES(1,repeat('a',64),now()+interval '1 day',true)");
  await assert.rejects(baselineArchive(restore),/verification failed/);
  console.log('Native PG17 empty realm restored with identical schema+six aggregate digests; exact reapply no-op, partial/drift rolled back, private+solo synthetic state unchanged.');
 }finally{await source.end();await restore.end()}
});
