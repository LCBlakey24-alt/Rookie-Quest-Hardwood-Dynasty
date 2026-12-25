/** Offline operator rehearsal utilities. Never imported by a server or public UI.
 * Export query returns only public-key ciphertext and aggregate metadata. Restore
 * only to an explicitly named empty disposable PostgreSQL DB, never hosted. */
import {createHash} from 'node:crypto';
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const digest=/^[0-9a-f]{64}$/;
// Public admissions is a separate sixth aggregate; private/solo accounts and tables are never exported.
const format='hardwood-public-populated-synthetic-archive-v1';
const tableDefs=[
 ['worlds',['id'],['id','host_id','revision','engine_version','difficulty','phase','snapshot','created_at']],
 ['memberships',['world_id','account_id'],['world_id','account_id','club_id']],
 ['invites',['world_id','token_hash'],['token_hash','world_id','expires_at','redeemed_by','redeemed_at']],
 ['action_receipts',['world_id','account_id','action_id'],['world_id','account_id','action_id','signature','revision','created_at']],
 ['fixture_settlements',['world_id','season','league','fixture_id'],['world_id','season','league','fixture_id','result']],
 ['admission_slots',['slot'],['slot','email_digest','expires_at','active']],
];
const tableNames=tableDefs.map(x=>x[0]);
const relation=name=>name==='admission_slots'?'hardwood_public_admissions.slots':'hardwood_public_beta.'+name;
const sha=b=>createHash('sha256').update(b).digest('hex');
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const exactKeys=(v,keys)=>v&&typeof v==='object'&&!Array.isArray(v)&&same(Object.keys(v).sort(),[...keys].sort());
const fail=()=>{throw Error('Public archive verification failed')};
function identities(ids){
 if(!Array.isArray(ids)||ids.length<1||ids.length>16||ids.some(id=>typeof id!=='string'||!uuid.test(id))||new Set(ids).size!==ids.length)fail();
 return [...ids].sort();
}
export function normalizedManifest(value){
 if(!exactKeys(value,tableNames))fail();
 return Object.fromEntries(tableNames.map(name=>{
  const m=value[name];if(!exactKeys(m,['count','sha256'])||!Number.isSafeInteger(m.count)||m.count<0||typeof m.sha256!=='string'||!digest.test(m.sha256))fail();
  return [name,{count:m.count,sha256:m.sha256}];
 }));
}
function validArmor(value){
 if(typeof value!=='string'||value.length>32768||!/^-----BEGIN PGP PUBLIC KEY BLOCK-----[\r\n]+[\x20-\x7e\r\n]+-----END PGP PUBLIC KEY BLOCK-----[\r\n]*$/.test(value)||
  value.includes('PRIVATE KEY')||value.split('BEGIN PGP PUBLIC KEY BLOCK').length!==2||value.split('END PGP PUBLIC KEY BLOCK').length!==2)fail();
 return value;
}
// JSONB-row text, UTC timezone, fixed-length per-row SHA256 hashes concatenated
// in the exact primary-key order agreed for the source count/digest manifest.
function aggregate(name,pk,includeRows,guard=false){
 const order=pk.map(k=>'r.'+k).join(',');
 return `${name}_a AS MATERIALIZED (
 SELECT count(*) AS n,
 encode(sha256(convert_to(coalesce(string_agg(encode(sha256(convert_to(to_jsonb(r)::text,'UTF8')),'hex'),'' ORDER BY ${order}),''),'UTF8')),'hex') AS digest
 ${includeRows?", coalesce(jsonb_agg(to_jsonb(r) ORDER BY "+order+"),'[]'::jsonb) AS rows":""}
 FROM ${relation(name)} r CROSS JOIN marker ${guard?'JOIN auth_guard g ON g.ok':''}
 )`;
}
const marker="marker AS MATERIALIZED (SELECT set_config('TimeZone','UTC',true))";
const manifestObject=()=>`jsonb_build_object(${tableNames.map(n=>`'${n}',jsonb_build_object('count',${n}_a.n,'sha256',${n}_a.digest)`).join(',')})`;
const tablesObject=()=>`jsonb_build_object(${tableNames.map(n=>`'${n}',${n}_a.rows`).join(',')})`;
const crossTables=()=>tableNames.map(n=>n+'_a').join(' CROSS JOIN ');
export const manifestSQL=`WITH ${marker},${tableDefs.map(([n,pk])=>aggregate(n,pk,false)).join(',')} SELECT ${manifestObject()} AS manifest FROM ${crossTables()}`;
/** Single SQL statement: one MVCC snapshot, no raw row projection. Exact
 * identity list and previously verified complete manifest must match BEFORE
 * encryption. The only payload crossing the connector is ciphertext. */
export function archiveQuery({ownerPublicKey,expectedSyntheticIds,expectedManifest,maxCiphertextBytes=262144}){
 const publicKey=validArmor(ownerPublicKey),ids=identities(expectedSyntheticIds),manifest=normalizedManifest(expectedManifest);
 if(!Number.isSafeInteger(maxCiphertextBytes)||maxCiphertextBytes<1||maxCiphertextBytes>1048576)fail();
 const sql=`WITH ${marker},
 auth_guard AS MATERIALIZED (
 SELECT coalesce((SELECT array_agg(DISTINCT identity ORDER BY identity) FROM (
 SELECT host_id AS identity FROM hardwood_public_beta.worlds
 UNION ALL SELECT account_id AS identity FROM hardwood_public_beta.memberships
 UNION ALL SELECT redeemed_by AS identity FROM hardwood_public_beta.invites WHERE redeemed_by IS NOT NULL
 ) refs)=($2::uuid[]),false)
 AND (SELECT count(*) FROM auth.users WHERE id=ANY($2::uuid[]))=cardinality($2::uuid[]) AS ok
 ),
 ${tableDefs.map(([n,pk])=>aggregate(n,pk,true,true)).join(',')},
 aggregate_bundle AS MATERIALIZED (
 SELECT g.ok, ${manifestObject()} AS manifest, ${tablesObject()} AS tables FROM auth_guard g CROSS JOIN ${crossTables()}
 ),
 encrypted AS MATERIALIZED (
 SELECT extensions.pgp_pub_encrypt(jsonb_build_object('format','${format}','syntheticAuthIds',to_jsonb($2::uuid[]),'manifest',manifest,'tables',tables)::text,
 extensions.dearmor($1::text),'cipher-algo=aes256,compress-algo=1') AS bytes
 FROM aggregate_bundle WHERE ok AND manifest=$3::jsonb
 )
 SELECT CASE WHEN NOT a.ok THEN 'identity-mismatch' WHEN a.manifest<>$3::jsonb THEN 'manifest-mismatch'
 WHEN e.bytes IS NULL THEN 'encryption-unavailable' WHEN octet_length(e.bytes)>$4::integer THEN 'ciphertext-too-large' ELSE 'ok' END AS status,
 CASE WHEN a.ok THEN a.manifest ELSE NULL END AS manifest,
 CASE WHEN octet_length(e.bytes)<=$4::integer THEN encode(e.bytes,'base64') ELSE NULL END AS ciphertext_base64,
 CASE WHEN octet_length(e.bytes)<=$4::integer THEN encode(sha256(e.bytes),'hex') ELSE NULL END AS ciphertext_sha256,
 CASE WHEN octet_length(e.bytes)<=$4::integer THEN octet_length(e.bytes) ELSE NULL END AS ciphertext_bytes
 FROM aggregate_bundle a LEFT JOIN encrypted e ON true`;
 return {sql,params:[publicKey,ids,JSON.stringify(manifest),maxCiphertextBytes]};
}
/** Connector only accepts SQL text, so use UTF8 hex decoding of validated
 * public key + manifest; UUIDs and integer are validated above. No raw data,
 * private key, credentials, table/column names or commands supplied by caller. */
export function connectorArchiveSQL(options){
 const {sql,params:[key,ids,manifest,max]}=archiveQuery(options);
 const literal=s=>`convert_from(decode('${Buffer.from(s,'utf8').toString('hex')}','hex'),'UTF8')`;
 const replacements={'$1':literal(key),'$2':'ARRAY['+ids.map(id=>"'"+id+"'::uuid").join(',')+']','$3':literal(manifest),'$4':String(max)};
 return sql.replace(/\$[1-4]\b/g,m=>'('+replacements[m]+')');
}
/** Validate transport before writing the owner-controlled archive. Missing or
 * truncated data fails closed and never leaves a misleading backup. */
export function verifiedCiphertext(result,manifest){
 if(result?.status!=='ok'||!same(normalizedManifest(result.manifest),normalizedManifest(manifest))||
  typeof result.ciphertext_base64!=='string'||typeof result.ciphertext_sha256!=='string'||!digest.test(result.ciphertext_sha256)||
  !Number.isSafeInteger(result.ciphertext_bytes)||result.ciphertext_bytes<1||result.ciphertext_bytes>1048576)fail();
 const compact=result.ciphertext_base64.replace(/\s+/g,'');
 if(!/^[A-Za-z0-9+/]+={0,2}$/.test(compact))fail();
 const bytes=Buffer.from(compact,'base64');
 if(bytes.toString('base64')!==compact||bytes.length!==result.ciphertext_bytes||sha(bytes)!==result.ciphertext_sha256)fail();
 return bytes;
}
/** Restore verified plaintext using original JSON text, not JS reserialization
 * of possibly large PostgreSQL numeric values. Only fresh disposable target
 * with exact independently approved synthetic Auth IDs; all writes rollback
 * on any shape/foreign-key/digest mismatch. No table/row contents returned. */
export async function restoreDisposableArchive({client,plaintext,expectedSyntheticIds,expectedManifest}){
 const ids=identities(expectedSyntheticIds),expected=normalizedManifest(expectedManifest);
 let bundle;
 try{if(typeof plaintext!=='string'||Buffer.byteLength(plaintext,'utf8')>67108864)fail();bundle=JSON.parse(plaintext);}catch{fail();}
 if(!exactKeys(bundle,['format','syntheticAuthIds','manifest','tables'])||bundle.format!==format||
  !same(identities(bundle.syntheticAuthIds),ids)||!same(normalizedManifest(bundle.manifest),expected)||
  !exactKeys(bundle.tables,tableNames))fail();
 for(const [table,,cols] of tableDefs){
  const rows=bundle.tables[table];if(!Array.isArray(rows)||rows.length!==expected[table].count||rows.some(r=>!exactKeys(r,cols)))fail();
 }
 let begun=false;
 try{
  // The destination name is pinned to a disposable local rehearsal database.
  if(process.env.HC_PUBLIC_POPULATED_ARCHIVE_QA!=='1'||client.connectionParameters?.host!=='127.0.0.1'||
     client.connectionParameters?.database!=='hardwood_public_populated_restore_ci'||client.connectionParameters?.port!==5433||client.connectionParameters?.ssl!==false)fail();
  const guard=(await client.query("SELECT current_database() AS db, current_user AS login, current_setting('server_version_num')::int/10000 AS major")).rows[0];
  if(guard.db!=='hardwood_public_populated_restore_ci'||guard.login!=='postgres'||guard.major!==17)fail();
  await client.query('BEGIN ISOLATION LEVEL SERIALIZABLE');begun=true;
  await client.query('LOCK TABLE '+tableNames.map(relation).join(', ')+' IN ACCESS EXCLUSIVE MODE');
  const targetIds=(await client.query('SELECT id::text FROM auth.users WHERE id=ANY($1::uuid[]) ORDER BY id FOR KEY SHARE',[ids])).rows.map(r=>r.id);
  if(!same(targetIds,ids))fail();
  const empty=normalizedManifest((await client.query(manifestSQL)).rows[0].manifest);
  if(tableNames.some(name=>empty[name].count!==0))fail();
  for(const [name,,cols] of tableDefs){
   const selection=cols.join(', ');
   const r=await client.query(`INSERT INTO ${relation(name)}(${selection}) SELECT ${selection} FROM jsonb_populate_recordset(NULL::${relation(name)},($1::jsonb)->'tables'->'${name}')`,[plaintext]);
   if(r.rowCount!==expected[name].count)fail();
  }
  const manifest=normalizedManifest((await client.query(manifestSQL)).rows[0].manifest);
  if(!same(manifest,expected))fail();
  await client.query('COMMIT');begun=false;return manifest;
 }catch{
  if(begun)try{await client.query('ROLLBACK')}catch{/* discard this disposable connection */}
  fail();
 }
}
