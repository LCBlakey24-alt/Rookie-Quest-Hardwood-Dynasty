-- STAGED TITLE-LOCAL SCHEMA CANDIDATE. Apply ONLY to a reviewed Hardwood
-- database after explicit approval; never to the central Website DB. No users,
-- saves, title profiles or auth records are read/modified. No login provisioned.
begin;
create role rq_title_oidc_writer nologin noinherit nosuperuser nocreatedb nocreaterole noreplication nobypassrls;
create schema rq_title_oidc_internal;
revoke all on schema rq_title_oidc_internal from public,anon,authenticated;
grant usage on schema rq_title_oidc_internal to rq_title_oidc_writer;
create table rq_title_oidc_internal.attempts (
 attempt_digest bytea primary key check(octet_length(attempt_digest)=32),
 browser_digest bytea not null check(octet_length(browser_digest)=32),
 kind text not null check(kind in ('oauth','confirm')),
 created_at timestamptz not null,
 expires_at timestamptz not null,
 sealed_payload bytea not null check(octet_length(sealed_payload)>32 and octet_length(sealed_payload)<=4160),
 check(expires_at>created_at and expires_at<=created_at+(
   case when kind='oauth' then interval '5 minutes' else interval '2 minutes' end))
);
create index rq_title_oidc_browser_expiry on rq_title_oidc_internal.attempts(browser_digest,expires_at);
create index rq_title_oidc_expiry on rq_title_oidc_internal.attempts(expires_at);
alter table rq_title_oidc_internal.attempts enable row level security;
revoke all on rq_title_oidc_internal.attempts from public,anon,authenticated,rq_title_oidc_writer;
grant select,delete on rq_title_oidc_internal.attempts to rq_title_oidc_writer;
grant insert(attempt_digest,browser_digest,kind,created_at,expires_at,sealed_payload)
  on rq_title_oidc_internal.attempts to rq_title_oidc_writer;
create policy rq_title_oidc_writer_read on rq_title_oidc_internal.attempts
 for select to rq_title_oidc_writer using(true);
create policy rq_title_oidc_writer_insert on rq_title_oidc_internal.attempts
 for insert to rq_title_oidc_writer with check(created_at<=clock_timestamp() and expires_at>clock_timestamp());
create policy rq_title_oidc_writer_claim on rq_title_oidc_internal.attempts
 for delete to rq_title_oidc_writer using(true);
do $$
begin
 if has_table_privilege('rq_title_oidc_writer','auth.users','SELECT,INSERT,UPDATE,DELETE') then
  raise exception 'Title attempt writer has unexpected native auth access';
 end if;
end $$;
-- The writer can read ciphertext only, not plaintext proofs; server-side AES
-- keyring is separate from the central session key and the title's auth keys.
-- No UPDATE grants: immutable row, consumed by DELETE RETURNING.
-- Provision a separate NOINHERIT login with SET-only membership only after
-- independent deployment review. No schema is exposed to the Data API.
commit;
