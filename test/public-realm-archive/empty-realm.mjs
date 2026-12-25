/** Empty public-realm staging archive. Never exports any rows or Auth identity data.
 * A separate scoped encrypted backup and restore rehearsal is mandatory for
 * subsequent nonempty data. No hosted write/restore path in this module. */
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
const files=['public-beta-isolated-schema.sql','public-beta-admissions-hook.sql'];
const source=files.map(name=>readFileSync(new URL('../../db/hardwood/'+name,import.meta.url),'utf8'));
const hash=text=>createHash('sha256').update(text).digest('hex');
const tableDefs=[
 ['hardwood_public_beta','worlds',['id']],
 ['hardwood_public_beta','memberships',['world_id','account_id']],
 ['hardwood_public_beta','invites',['world_id','token_hash']],
 ['hardwood_public_beta','action_receipts',['world_id','account_id','action_id']],
 ['hardwood_public_beta','fixture_settlements',['world_id','season','league','fixture_id']],
 ['hardwood_public_admissions','slots',['slot']]
];
export const declarations=Object.fromEntries(files.map((name,i)=>[name,hash(source[i])]));
export const emptyDigest=hash('');
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const fail=()=>{throw Error('Public empty realm verification failed')};
const marker="marker AS MATERIALIZED (SELECT set_config('TimeZone','UTC',true))";
const aggregate=(schema,name,pk)=>`SELECT count(*)::int AS count,
 encode(sha256(convert_to(coalesce(string_agg(encode(sha256(convert_to(to_jsonb(r)::text,'UTF8')),'hex'),'' ORDER BY ${pk.map(k=>'r.'+k).join(',')}),''),'UTF8')),'hex') AS sha256
 FROM ${schema}.${name} r CROSS JOIN marker`;
const defs=tableDefs.map(([s,n,pk])=>`${n}_a AS MATERIALIZED (${aggregate(s,n,pk)})`);
export const emptyManifestSQL=`WITH ${marker}, ${defs.join(',')}
 SELECT jsonb_build_object(${tableDefs.slice(0,5).map(([,n])=>`'${n}',to_jsonb(${n}_a)`).join(',')}) AS campaigns,
 to_jsonb(slots_a) AS admissions FROM ${tableDefs.map(([,n])=>n+'_a').join(' CROSS JOIN ')}`;
/** Existing public realm state only, no secret roles, raw rows, private auth IDs. */
export const presenceSQL=`SELECT to_regnamespace('hardwood_public_beta') IS NOT NULL AS campaigns,
 to_regnamespace('hardwood_public_admissions') IS NOT NULL AS admissions,
 to_regrole('hardwood_public_server') IS NOT NULL AS server_role,
 to_regrole('hardwood_public_provisioner') IS NOT NULL AS provisioner_role`;
/** Stable catalog representation using names rather than OIDs, and no login
 * grants/membership state (those are a separate operator custody check). */
export const catalogSQL=`WITH target AS (
 SELECT oid,nspname,nspacl FROM pg_namespace WHERE nspname IN ('hardwood_public_beta','hardwood_public_admissions')
 ), rel AS (
 SELECT c.oid,c.relname,c.relkind,c.relrowsecurity,c.relforcerowsecurity,c.relacl,n.nspname
 FROM pg_class c JOIN target n ON n.oid=c.relnamespace WHERE c.relkind IN ('r','p','v','m','f','S')
 ), cols AS (
 SELECT r.nspname,r.relname,a.attnum,a.attname,format_type(a.atttypid,a.atttypmod) AS datatype,
 a.attnotnull,a.attacl::text AS acl,pg_get_expr(d.adbin,d.adrelid) AS default_expression
 FROM rel r JOIN pg_attribute a ON a.attrelid=r.oid AND a.attnum>0 AND NOT a.attisdropped
 LEFT JOIN pg_attrdef d ON d.adrelid=a.attrelid AND d.adnum=a.attnum
 ), cons AS (
 SELECT r.nspname,r.relname,c.conname,pg_get_constraintdef(c.oid,true) AS definition
 FROM rel r JOIN pg_constraint c ON c.conrelid=r.oid
 ), ix AS (
 SELECT r.nspname,r.relname,pg_get_indexdef(i.indexrelid) AS definition
 FROM rel r JOIN pg_index i ON i.indrelid=r.oid
 ), funcs AS (
 SELECT n.nspname,p.proname,pg_get_functiondef(p.oid) AS definition,p.proacl::text AS acl
 FROM pg_proc p JOIN target n ON n.oid=p.pronamespace
 ), roles AS (
 SELECT rolname,rolsuper,rolinherit,rolcreaterole,rolcreatedb,rolcanlogin,rolreplication,rolbypassrls FROM pg_roles
 WHERE rolname IN ('hardwood_public_server','hardwood_public_provisioner')
 ) SELECT jsonb_build_object(
 'schemas',(SELECT jsonb_agg(jsonb_build_object('name',nspname,'acl',nspacl::text) ORDER BY nspname) FROM target),
 'tables',(SELECT jsonb_agg(jsonb_build_object('schema',nspname,'name',relname,'kind',relkind,'rls',relrowsecurity,'force_rls',relforcerowsecurity,'acl',relacl::text) ORDER BY nspname,relname) FROM rel),
 'columns',(SELECT jsonb_agg(to_jsonb(cols) ORDER BY nspname,relname,attnum) FROM cols),
 'constraints',(SELECT jsonb_agg(to_jsonb(cons) ORDER BY nspname,relname,conname) FROM cons),
 'indexes',(SELECT jsonb_agg(to_jsonb(ix) ORDER BY nspname,relname,definition) FROM ix),
 'policies',(SELECT jsonb_agg(to_jsonb(p) ORDER BY p.schemaname,p.tablename,p.policyname) FROM pg_policies p WHERE p.schemaname IN ('hardwood_public_beta','hardwood_public_admissions')),
 'functions',(SELECT jsonb_agg(to_jsonb(funcs) ORDER BY nspname,proname,definition) FROM funcs),
 'roles',(SELECT jsonb_agg(to_jsonb(roles) ORDER BY rolname) FROM roles)
 ) AS catalog`;
const presence=async client=>(await client.query(presenceSQL)).rows[0];
async function assertDisposable(client){
 const p=client.connectionParameters;
 if(process.env.HC_PUBLIC_EMPTY_REALM_QA!=='1'||p?.host!=='127.0.0.1'||!((p?.port===5432&&p?.database==='hardwood_public_empty_source_ci')||(p?.port===5433&&p?.database==='hardwood_public_empty_restore_ci'))||p?.ssl!==false)fail();
 const r=(await client.query("SELECT current_database() AS db,current_user AS login,current_setting('server_version_num')::int/10000 AS major")).rows[0];
 if(r.db!==p.database||r.login!=='postgres'||r.major!==17)fail();
}
function normalizeEmpty(result){
 for(const [,name] of tableDefs.slice(0,5)){if(!same(result?.campaigns?.[name],{count:0,sha256:emptyDigest})&&!same(result?.campaigns?.[name],{sha256:emptyDigest,count:0}))fail();}
 if(Object.keys(result.campaigns).length!==5||result.admissions?.count!==0||result.admissions?.sha256!==emptyDigest)fail();
 return {campaigns:Object.fromEntries(tableDefs.slice(0,5).map(([,n])=>[n,{count:0,sha256:emptyDigest}])),admissions:{count:0,sha256:emptyDigest}};
}
export async function baselineArchive(client){
 await assertDisposable(client);
 const p=await presence(client);if(Object.values(p).length!==4||!Object.values(p).every(v=>v===true))fail();
 const c=(await client.query(catalogSQL)).rows[0]?.catalog;
 if(c?.schemas?.length!==2||c?.tables?.length!==6||c?.roles?.length!==2||c?.functions?.length!==1||
    c.tables.some(t=>!t.rls)||c.roles.some(r=>r.rolcanlogin||r.rolsuper||r.rolbypassrls||r.rolcreaterole||r.rolcreatedb))fail();
 const m=normalizeEmpty((await client.query(emptyManifestSQL)).rows[0]);
 return {format:'hardwood-public-empty-realm-v1',migrationSha256:declarations,catalogSha256:hash(JSON.stringify(c)),...m};
}
/** Atomic first-install / exact empty no-op / partial-or-drift rejection.
 * A no-op requires the independently recorded original empty baseline, never
 * accepts "IF NOT EXISTS" as proof or overwrites an existing realm. */
export async function installDisposableEmptyRealm(client,expected=null){
 await assertDisposable(client);
 let begun=false;
 try{
  await client.query('BEGIN');begun=true;
  await client.query("SELECT pg_advisory_xact_lock(8246251200)");
  const p=await presence(client),values=Object.values(p);if(values.length!==4)fail();
  if(values.every(v=>v===false)){
   for(const sql of source)await client.query(sql);
   const archive=await baselineArchive(client);
   if(expected&&!same(archive,expected))fail();
   await client.query('COMMIT');begun=false;return {created:true,archive};
  }
  if(!expected||!values.every(v=>v===true))fail();
  const archive=await baselineArchive(client);
  if(!same(archive,expected))fail();
  await client.query('COMMIT');begun=false;return {created:false,archive};
 }catch(e){if(begun)await client.query('ROLLBACK');fail()}
}
/** For independently approved hosted SQL editor first-install only: one atomic
 * transaction, advisory lock and strict absent-object guard. Never execute
 * if existing realm's recorded catalog/empty baseline hasn't been compared. */
export const firstInstallSQL=`BEGIN;
SELECT pg_advisory_xact_lock(8246251200);
DO $guard$ BEGIN
IF to_regnamespace('hardwood_public_beta') IS NOT NULL OR to_regnamespace('hardwood_public_admissions') IS NOT NULL
 OR to_regrole('hardwood_public_server') IS NOT NULL OR to_regrole('hardwood_public_provisioner') IS NOT NULL THEN
 RAISE EXCEPTION 'Public realm already exists or is partially installed; compare baseline before proceeding';
END IF; END $guard$;
${source.join('\n')}
COMMIT;`;
