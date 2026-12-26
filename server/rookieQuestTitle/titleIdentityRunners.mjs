/** Dedicated title-attempt runner. No central database connection,
 * separate NOINHERIT login, fixed SET LOCAL ROLE, no administrative pooling.
 */
const fail=()=>new Error('Scoped title identity transaction unavailable.');
function scoped(pool,login,role){
 if(!pool||typeof pool.connect!=='function')return null;
 async function transaction(work){
  let client,discard=false;
  try{
   client=await pool.connect();await client.query('begin');await client.query('set local role '+role);
   const identity=(await client.query(`select current_user::text as writer,session_user::text as login,
    r.rolsuper as superuser,r.rolbypassrls as bypass_rls,r.rolcreaterole as create_role,r.rolcreatedb as create_db,
    r.rolinherit as inherits,r.rolreplication as replication,r.rolcanlogin as can_login,
    (select count(*)=1 and coalesce(bool_and(m.roleid=w.oid and m.set_option and not m.inherit_option and not m.admin_option),false)
      from pg_catalog.pg_auth_members m where m.member=r.oid) as membership_ok,
    (not w.rolsuper and not w.rolbypassrls and not w.rolcreaterole and not w.rolcreatedb and not w.rolinherit
      and not w.rolreplication and not w.rolcanlogin and not exists(select 1 from pg_catalog.pg_auth_members m where m.member=w.oid)) as writer_safe
    from pg_catalog.pg_roles r cross join pg_catalog.pg_roles w where r.rolname=session_user and w.rolname=current_user`)).rows[0];
   if(!identity||identity.writer!==role||identity.login!==login||identity.superuser!==false||identity.bypass_rls!==false||
    identity.create_role!==false||identity.create_db!==false||identity.inherits!==false||identity.replication!==false||identity.can_login!==true||identity.membership_ok!==true||identity.writer_safe!==true)throw fail();
   const result=await work(client);await client.query('commit');return result;
  }catch{
   discard=true;if(client)try{await client.query('rollback');}catch{/* discard broken connection */}
   throw fail();
  }finally{if(client)client.release(discard);}
 }
 return Object.freeze({transaction});
}
export function createPgTitleAttemptRunner(pool){return scoped(pool,'rq_title_oidc_login','rq_title_oidc_writer');}

export function createPgTitleAdmissionRunner(pool){return scoped(pool,'rq_title_admission_login','rq_title_admission_reader');}
export function createPgTitleAppSessionRunner(pool){return scoped(pool,'rq_title_app_session_login','rq_title_app_session_writer');}
export function createPgTitleCampaignRunner(pool){return scoped(pool,'rq_title_campaign_login','rq_title_campaign_reader');}
