-- STAGED, EMPTY title-local candidate only. No hosted application, role login,
-- native auth permissions or existing title data changes. Requires existing
-- isolated hardwood_public_beta tables and independently reviewed authority
-- source before any live use. The runtime cannot populate admission evidence.
begin;
create role rq_title_admission_reader nologin noinherit nosuperuser nocreatedb nocreaterole noreplication nobypassrls;
create role rq_title_app_session_writer nologin noinherit nosuperuser nocreatedb nocreaterole noreplication nobypassrls;
create role rq_title_campaign_reader nologin noinherit nosuperuser nocreatedb nocreaterole noreplication nobypassrls;
create schema rq_title_app_internal;
revoke all on schema rq_title_app_internal from public,anon,authenticated;
grant usage on schema rq_title_app_internal to rq_title_admission_reader,rq_title_app_session_writer;
-- This is a narrow authority contract, not a native Auth mirror or automatic
-- admission. Only an independently reviewed title-native verifier/control
-- plane may write current evidence. No writer/login is provisioned here.
create table rq_title_app_internal.admission_evidence(
 native_subject uuid primary key,
 status text not null check(status in ('approved','ineligible','banned','deleted')),
 generation bigint not null check(generation>0),
 verified_at timestamptz not null,
 evidence_until timestamptz not null,
 check(evidence_until>verified_at and evidence_until<=verified_at+interval '30 seconds')
);
alter table rq_title_app_internal.admission_evidence enable row level security;
revoke all on rq_title_app_internal.admission_evidence from public,anon,authenticated,rq_title_admission_reader,rq_title_app_session_writer;
grant select(native_subject,status,generation,verified_at,evidence_until) on rq_title_app_internal.admission_evidence to rq_title_admission_reader;
create policy rq_title_current_admission_read on rq_title_app_internal.admission_evidence for select to rq_title_admission_reader
 using(native_subject::text=current_setting('rq_title.subject',true));
-- A new authority generation is mandatory on status change. Old app sessions
-- cannot survive a ban/reactivation. Deleted subjects cannot become approved
-- again through an ordinary update; retention/purge is separately reviewed.
create function rq_title_app_internal.check_evidence_generation() returns trigger language plpgsql security invoker set search_path=pg_catalog as $$
begin
 if new.generation<old.generation or new.verified_at<old.verified_at
  or (new.status<>old.status and new.generation<=old.generation)
  or (old.status='deleted' and new.status<>old.status)
  or new.native_subject<>old.native_subject then
    raise exception 'Invalid title admission transition';
 end if;
 return new;
end $$;
revoke all on function rq_title_app_internal.check_evidence_generation() from public,anon,authenticated,rq_title_admission_reader,rq_title_app_session_writer;
create trigger rq_title_admission_generation before update on rq_title_app_internal.admission_evidence
 for each row execute function rq_title_app_internal.check_evidence_generation();
create table rq_title_app_internal.app_sessions(
 session_digest bytea primary key check(octet_length(session_digest)=32),
 native_subject uuid not null references rq_title_app_internal.admission_evidence(native_subject) on delete cascade,
 admission_generation bigint not null check(admission_generation>0),
 created_at timestamptz not null,
 expires_at timestamptz not null,
 sealed_grant bytea not null check(octet_length(sealed_grant)>32 and octet_length(sealed_grant)<=512),
 check(expires_at>created_at and expires_at<=created_at+interval '5 minutes')
);
create index rq_title_session_expiry on rq_title_app_internal.app_sessions(expires_at);
create index rq_title_session_subject_expiry on rq_title_app_internal.app_sessions(native_subject,expires_at);
alter table rq_title_app_internal.app_sessions enable row level security;
revoke all on rq_title_app_internal.app_sessions from public,anon,authenticated,rq_title_app_session_writer,rq_title_admission_reader;
grant select,delete on rq_title_app_internal.app_sessions to rq_title_app_session_writer;
grant insert(session_digest,native_subject,admission_generation,created_at,expires_at,sealed_grant)
 on rq_title_app_internal.app_sessions to rq_title_app_session_writer;
create policy rq_title_app_session_read on rq_title_app_internal.app_sessions for select to rq_title_app_session_writer using(true);
create policy rq_title_app_session_insert on rq_title_app_internal.app_sessions for insert to rq_title_app_session_writer
 with check(created_at<=clock_timestamp() and expires_at>clock_timestamp());
create policy rq_title_app_session_delete on rq_title_app_internal.app_sessions for delete to rq_title_app_session_writer using(true);
-- Only existing owned campaign-summary columns, never snapshot/save contents,
-- invite tokens, receipts, fixtures or any write privilege. Set exact subject
-- locally in the scoped server transaction. Existing native policies stay.
grant usage on schema hardwood_public_beta to rq_title_campaign_reader;
grant select(id,host_id,phase,revision,difficulty) on hardwood_public_beta.worlds to rq_title_campaign_reader;
grant select(world_id,account_id,club_id) on hardwood_public_beta.memberships to rq_title_campaign_reader;
create policy rq_title_own_memberships on hardwood_public_beta.memberships for select to rq_title_campaign_reader
 using(account_id::text=current_setting('rq_title.subject',true));
create policy rq_title_own_worlds on hardwood_public_beta.worlds for select to rq_title_campaign_reader
 using(exists(select 1 from hardwood_public_beta.memberships m where m.world_id=id and m.account_id::text=current_setting('rq_title.subject',true)));
do $$
declare r text;
begin
 foreach r in array array['rq_title_admission_reader','rq_title_app_session_writer','rq_title_campaign_reader'] loop
  if has_table_privilege(r,'auth.users','SELECT,INSERT,UPDATE,DELETE') or has_any_column_privilege(r,'auth.users','SELECT,INSERT,UPDATE,REFERENCES') then
   raise exception 'Unexpected native auth access';
  end if;
 end loop;
 if has_column_privilege('rq_title_campaign_reader','hardwood_public_beta.worlds','snapshot','SELECT') then
  raise exception 'Unexpected snapshot access';
 end if;
end $$;
-- Three future separate NOINHERIT SET-only logins require separate approval;
-- no role membership granted, no existing data written, no schema exposed.
commit;
