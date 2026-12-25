/** Fixed server-owned schema binding. All league queries are parameterized,
 * authored server SQL; no user string becomes SQL text or a schema identifier.
 * Dedicated Postgres role denies private and solo data independently, so missing
 * mapping or accidental cross-schema command fails closed. */
const names={hardwood_private:'hardwood_public_beta',hardwood_shared_server:'hardwood_public_server',hardwood_shared_provisioner:'hardwood_public_provisioner'};
export function scopePublicLeaguePool(pool){
 if(typeof pool?.connect!=='function')throw Error('Restricted public league pool required');
 return {async connect(){
  const client=await pool.connect();
  return {query(sql,params){
   if(typeof sql!=='string')throw Error('Authored query required');
   return client.query(sql.replace(/\b(?:hardwood_private|hardwood_shared_server|hardwood_shared_provisioner)\b/g,m=>names[m]),params);
  },release:error=>client.release(error)};
 }};
}
/** Query catalog OIDs, not textual relation names: correctly isolated callers
 * lack USAGE on forbidden schemas, and must still be able to examine whether
 * ACLs were misgranted. Missing/ambiguous objects or any unknown result fail closed.
 * No table contents are read, only PostgreSQL privilege booleans. */
export async function verifyPublicLeagueIsolation(rawPool,expectedUser){
 const c=await rawPool.connect();let discard;
 try{
  const {rows}=await c.query(`WITH forbidden_relations AS (
     SELECT c.oid,n.nspname FROM pg_catalog.pg_class c JOIN pg_catalog.pg_namespace n ON n.oid=c.relnamespace
     WHERE (n.nspname='hardwood_private' AND c.relname IN ('worlds','memberships','invites','action_receipts','fixture_settlements'))
       OR (n.nspname='public' AND c.relname='hc_career_checkpoints')
   ), forbidden_roles AS (
     SELECT oid FROM pg_catalog.pg_roles WHERE rolname IN ('hardwood_shared_server','hardwood_shared_provisioner','anon','authenticated','authenticator','service_role','supabase_auth_admin')
   ) SELECT current_user AS login,
   (SELECT pg_catalog.has_schema_privilege(n.oid,'USAGE,CREATE') FROM pg_catalog.pg_namespace n WHERE n.nspname='hardwood_private') AS private_schema,
   (SELECT count(*)::int FROM forbidden_relations) AS relation_count,
   (SELECT bool_or(pg_catalog.has_any_column_privilege(oid,'SELECT,INSERT,UPDATE,REFERENCES') OR pg_catalog.has_table_privilege(oid,'DELETE,TRUNCATE,TRIGGER')) FROM forbidden_relations) AS forbidden_data,
   (SELECT count(*)::int FROM forbidden_roles) AS role_count,
   (SELECT bool_or(pg_catalog.pg_has_role(oid,'MEMBER')) FROM forbidden_roles) AS forbidden_roles`);
  const r=rows?.[0];
  if(rows?.length!==1||r.login!==expectedUser||r.private_schema!==false||r.relation_count!==6||r.role_count!==7||r.forbidden_data!==false||r.forbidden_roles!==false)throw Error('Isolated public role verification failed');
  return true;
 }catch(e){discard=e;throw Error('Isolated public role verification failed')}finally{c.release(discard)}
}
