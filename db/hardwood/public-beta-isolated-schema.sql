-- UNAPPLIED candidate: same Hardwood Auth project, entirely separate private-schema campaign data/roles.
-- No mutation of any existing private league table, solo checkpoint, login or credentials.
create schema hardwood_public_beta;
revoke all on schema hardwood_public_beta from public,anon,authenticated;
create table hardwood_public_beta.worlds (
  id uuid primary key default gen_random_uuid(),
  host_id uuid not null references auth.users(id) on delete restrict,
  revision bigint not null default 0 check (revision>=0),
  engine_version text not null,
  difficulty text not null check (difficulty in ('rookie','standard','veteran')),
  phase text not null check (phase in ('lobby','match','complete')),
  snapshot jsonb not null check (jsonb_typeof(snapshot)='object'),
  created_at timestamptz not null default now()
);
create table hardwood_public_beta.memberships (
  world_id uuid not null references hardwood_public_beta.worlds(id) on delete cascade,
  account_id uuid not null references auth.users(id) on delete restrict,
  club_id text,
  primary key(world_id,account_id),
  unique(world_id,club_id)
);
create table hardwood_public_beta.invites (
  token_hash text primary key check (token_hash ~ '^[a-f0-9]{64}$'),
  world_id uuid not null references hardwood_public_beta.worlds(id) on delete cascade,
  expires_at timestamptz not null,
  redeemed_by uuid references auth.users(id) on delete restrict,
  redeemed_at timestamptz,
  check ((redeemed_by is null)=(redeemed_at is null))
);
create table hardwood_public_beta.action_receipts (
  world_id uuid not null,
  account_id uuid not null,
  action_id text not null check (length(action_id) between 1 and 128),
  signature text not null,
  revision bigint not null check (revision>=0),
  created_at timestamptz not null default now(),
  primary key(world_id,account_id,action_id),
  foreign key(world_id,account_id) references hardwood_public_beta.memberships(world_id,account_id) on delete cascade
);
create table hardwood_public_beta.fixture_settlements (
  world_id uuid not null references hardwood_public_beta.worlds(id) on delete cascade,
  season int not null check (season>0),
  league text not null,
  fixture_id text not null,
  result jsonb not null check (jsonb_typeof(result)='object'),
  primary key(world_id,season,league,fixture_id)
);
alter table hardwood_public_beta.worlds enable row level security;
alter table hardwood_public_beta.memberships enable row level security;
alter table hardwood_public_beta.invites enable row level security;
alter table hardwood_public_beta.action_receipts enable row level security;
alter table hardwood_public_beta.fixture_settlements enable row level security;
revoke all on all tables in schema hardwood_public_beta from public,anon,authenticated;
-- Intentionally no public policies or exposed server functions. Backend transactions will
-- validate account sessions, lock worlds, ensure unique claims and commit revisions/receipts/results atomically.
create index hc_public_memberships_account_idx on hardwood_public_beta.memberships(account_id);
create index hc_public_worlds_host_idx on hardwood_public_beta.worlds(host_id);
create index hc_public_invites_world_idx on hardwood_public_beta.invites(world_id);
create index hc_public_invites_redeemed_by_idx on hardwood_public_beta.invites(redeemed_by);

-- UNAPPLIED candidate. Run only in a disposable test database before review.
-- No browser policies, login password, service credentials or direct public grants.
-- A separately provisioned server LOGIN role may be granted this NOLOGIN group role
-- by a privileged operator. Never grant it to authenticator/anon/authenticated.
create role hardwood_public_server nologin nosuperuser nocreatedb nocreaterole noreplication nobypassrls;
grant usage on schema hardwood_public_beta to hardwood_public_server;
grant select, update(revision,engine_version,difficulty,phase,snapshot) on hardwood_public_beta.worlds to hardwood_public_server;
grant select, insert(world_id,account_id,club_id), update(club_id) on hardwood_public_beta.memberships to hardwood_public_server;
grant select, insert(world_id,token_hash,expires_at), update(redeemed_by,redeemed_at), delete on hardwood_public_beta.invites to hardwood_public_server;
grant select, insert(world_id,account_id,action_id,signature,revision) on hardwood_public_beta.action_receipts to hardwood_public_server;
grant select, insert(world_id,season,league,fixture_id,result) on hardwood_public_beta.fixture_settlements to hardwood_public_server;
create policy server_world_select on hardwood_public_beta.worlds for select to hardwood_public_server using (true);
create policy server_world_update on hardwood_public_beta.worlds for update to hardwood_public_server using (true) with check (true);
create policy server_member_select on hardwood_public_beta.memberships for select to hardwood_public_server using (true);
create policy server_member_insert on hardwood_public_beta.memberships for insert to hardwood_public_server with check (true);
create policy server_member_update on hardwood_public_beta.memberships for update to hardwood_public_server using (true) with check (true);
create policy server_invite_select on hardwood_public_beta.invites for select to hardwood_public_server using (true);
create policy server_invite_insert on hardwood_public_beta.invites for insert to hardwood_public_server with check (redeemed_by is null and redeemed_at is null);
create policy server_invite_update on hardwood_public_beta.invites for update to hardwood_public_server using (redeemed_by is null) with check (redeemed_by is not null and redeemed_at is not null);
create policy server_invite_delete on hardwood_public_beta.invites for delete to hardwood_public_server using (redeemed_by is null);
create policy server_receipt_select on hardwood_public_beta.action_receipts for select to hardwood_public_server using (true);
create policy server_receipt_insert on hardwood_public_beta.action_receipts for insert to hardwood_public_server with check (true);
create policy server_settlement_select on hardwood_public_beta.fixture_settlements for select to hardwood_public_server using (true);
create policy server_settlement_insert on hardwood_public_beta.fixture_settlements for insert to hardwood_public_server with check (true);
-- World creation is intentionally not granted; a separate reviewed server-only
-- provisioning transaction must initialize the world + host membership together.
-- UNAPPLIED candidate, disposable native database verification first.
-- Distinct NOLOGIN group; never grant to public/authenticator/authenticated,
-- anon, or regular shared league server role. No update or delete privileges.
create role hardwood_public_provisioner nologin nosuperuser nocreatedb nocreaterole noreplication nobypassrls;
grant usage on schema hardwood_public_beta to hardwood_public_provisioner;
grant insert(id,host_id,revision,engine_version,difficulty,phase,snapshot) on hardwood_public_beta.worlds to hardwood_public_provisioner;
grant select(id,host_id,revision,phase) on hardwood_public_beta.worlds to hardwood_public_provisioner;
grant insert(world_id,account_id) on hardwood_public_beta.memberships to hardwood_public_provisioner;
create policy provisioner_world_insert on hardwood_public_beta.worlds for insert to hardwood_public_provisioner with check (
  revision=0 and phase='lobby' and difficulty='standard'
  and snapshot->'lobby'->>'worldId'=id::text
  and snapshot->'lobby'->>'hostId'=host_id::text
  and snapshot->'lobby'->>'revision'='0'
);
create policy provisioner_world_select on hardwood_public_beta.worlds for select to hardwood_public_provisioner using (revision=0 and phase='lobby');
create policy provisioner_host_insert on hardwood_public_beta.memberships for insert to hardwood_public_provisioner with check (
  club_id is null and exists(select 1 from hardwood_public_beta.worlds w where w.id=world_id and w.host_id=account_id and w.revision=0 and w.phase='lobby')
);
