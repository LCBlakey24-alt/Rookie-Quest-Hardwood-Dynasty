-- UNAPPLIED candidate for the isolated public-beta realm only. Never run on
-- existing private/solo worlds. No browser privileges, no LOGIN credentials.
-- Review and rehearse with public-beta-isolated-schema.sql before any hosting.
begin;
create table hardwood_public_beta.hosted_league_creations (
  host_id uuid not null references auth.users(id) on delete restrict,
  request_id uuid not null,
  world_id uuid not null unique references hardwood_public_beta.worlds(id) on delete restrict,
  settings_hash text not null check(settings_hash ~ '^[a-f0-9]{64}$'),
  created_at timestamptz not null default now(),
  primary key(host_id,request_id)
);
alter table hardwood_public_beta.hosted_league_creations enable row level security;
revoke all on hardwood_public_beta.hosted_league_creations from public,anon,authenticated;
create role hardwood_community_provisioner nologin noinherit nosuperuser nocreatedb nocreaterole noreplication nobypassrls;
grant usage on schema hardwood_public_beta to hardwood_community_provisioner;
grant insert(id,host_id,revision,engine_version,difficulty,phase,snapshot) on hardwood_public_beta.worlds to hardwood_community_provisioner;
grant select(id,host_id,revision,phase) on hardwood_public_beta.worlds to hardwood_community_provisioner;
grant insert(world_id,account_id) on hardwood_public_beta.memberships to hardwood_community_provisioner;
grant select,insert(host_id,request_id,world_id,settings_hash) on hardwood_public_beta.hosted_league_creations to hardwood_community_provisioner;
create policy community_provision_world_insert on hardwood_public_beta.worlds
 for insert to hardwood_community_provisioner with check (
   revision=0 and phase='lobby'
   and snapshot->'lobby'->>'worldId'=id::text
   and snapshot->'lobby'->>'hostId'=host_id::text
   and snapshot->'lobby'->>'revision'='0'
   and jsonb_typeof(snapshot->'hostedLeague')='object'
   and snapshot->'hostedLeague'->>'visibility' in ('private','public')
   and jsonb_typeof(snapshot->'hostedLeague'->'maxManagers')='number'
   and (snapshot->'hostedLeague'->>'maxManagers')::int between 2 and 16
 );
create policy community_provision_world_select on hardwood_public_beta.worlds
 for select to hardwood_community_provisioner using (jsonb_typeof(snapshot->'hostedLeague')='object');
create policy community_provision_host_insert on hardwood_public_beta.memberships
 for insert to hardwood_community_provisioner with check (
   club_id is null and exists(select 1 from hardwood_public_beta.worlds w where w.id=world_id and w.host_id=account_id and w.revision=0 and w.phase='lobby')
 );
create policy community_creation_receipt_select on hardwood_public_beta.hosted_league_creations
 for select to hardwood_community_provisioner using (true);
create policy community_creation_receipt_insert on hardwood_public_beta.hosted_league_creations
 for insert to hardwood_community_provisioner with check (
    exists(select 1 from hardwood_public_beta.worlds w where w.id=world_id and w.host_id=hosted_league_creations.host_id and w.revision=0 and w.phase='lobby')
 );
-- Existing shared server reads safe directory summaries through its reviewed
-- server-only world SELECT. It receives no grant on the creation ledger, and
-- neither writer can alter or delete a receipt. No public exposure added.
commit;
