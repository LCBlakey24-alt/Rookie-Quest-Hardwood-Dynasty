-- UNAPPLIED candidate, disposable native database verification first.
-- Distinct NOLOGIN group; never grant to public/authenticator/authenticated,
-- anon, or regular shared league server role. No update or delete privileges.
create role hardwood_shared_provisioner nologin nosuperuser nocreatedb nocreaterole noreplication nobypassrls;
grant usage on schema hardwood_private to hardwood_shared_provisioner;
grant insert(id,host_id,revision,engine_version,difficulty,phase,snapshot) on hardwood_private.worlds to hardwood_shared_provisioner;
grant select(id,host_id,revision,phase) on hardwood_private.worlds to hardwood_shared_provisioner;
grant insert(world_id,account_id) on hardwood_private.memberships to hardwood_shared_provisioner;
create policy provisioner_world_insert on hardwood_private.worlds for insert to hardwood_shared_provisioner with check (
  revision=0 and phase='lobby' and difficulty='standard'
  and snapshot->'lobby'->>'worldId'=id::text
  and snapshot->'lobby'->>'hostId'=host_id::text
  and snapshot->'lobby'->>'revision'='0'
);
create policy provisioner_world_select on hardwood_private.worlds for select to hardwood_shared_provisioner using (revision=0 and phase='lobby');
create policy provisioner_host_insert on hardwood_private.memberships for insert to hardwood_shared_provisioner with check (
  club_id is null and exists(select 1 from hardwood_private.worlds w where w.id=world_id and w.host_id=account_id and w.revision=0 and w.phase='lobby')
);
