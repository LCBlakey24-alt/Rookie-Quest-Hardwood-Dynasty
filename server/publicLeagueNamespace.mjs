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
/** Verify the actual raw login, not its name or claimed config. Public server must
 * not have any access to existing private league role/schema or solo checkpoints. */
export async function verifyPublicLeagueIsolation(rawPool,expectedUser){
 const c=await rawPool.connect();let discard;
 try{
  const {rows}=await c.query(`SELECT current_user AS login,
   has_schema_privilege(current_user,'hardwood_private','USAGE') AS private_schema,
   has_any_column_privilege(current_user,'hardwood_private.worlds','SELECT,INSERT,UPDATE') OR has_table_privilege(current_user,'hardwood_private.worlds','DELETE') AS private_worlds,
   has_any_column_privilege(current_user,'public.hc_career_checkpoints','SELECT,INSERT,UPDATE') OR has_table_privilege(current_user,'public.hc_career_checkpoints','DELETE') AS solo,
   pg_has_role(current_user,'hardwood_shared_server','MEMBER') OR pg_has_role(current_user,'hardwood_shared_provisioner','MEMBER') AS private_roles,
   pg_has_role(current_user,'anon','MEMBER') OR pg_has_role(current_user,'authenticated','MEMBER') AS public_client_roles`);
  const r=rows?.[0];
  if(rows?.length!==1||r.login!==expectedUser||['private_schema','private_worlds','solo','private_roles','public_client_roles'].some(k=>r[k]!==false))throw Error('Isolated public role verification failed');
  return true;
 }catch(e){discard=e;throw Error('Isolated public role verification failed')}finally{c.release(discard)}
}
