-- Private game-account foundation. No website schema changes.
-- Public solo checkpoints are user-owned and immutable; no authoritative league data here.
create table public.hc_career_checkpoints (
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  career_id uuid not null,
  revision int not null check (revision > 0),
  label text not null check (char_length(label) between 1 and 60),
  payload text not null check (octet_length(payload) between 1 and 8388608),
  created_at timestamptz not null default now(),
  primary key (owner_id,career_id,revision)
);
alter table public.hc_career_checkpoints enable row level security;
revoke all on public.hc_career_checkpoints from public,anon,authenticated;
grant select, insert(owner_id,career_id,revision,label,payload), delete on public.hc_career_checkpoints to authenticated;
create policy read_own_checkpoint on public.hc_career_checkpoints for select to authenticated using ((select auth.uid())=owner_id and coalesce((select (auth.jwt()->>'is_anonymous')::boolean),false)=false);
create policy create_own_checkpoint on public.hc_career_checkpoints for insert to authenticated with check ((select auth.uid())=owner_id and coalesce((select (auth.jwt()->>'is_anonymous')::boolean),false)=false);
create policy delete_own_checkpoint on public.hc_career_checkpoints for delete to authenticated using ((select auth.uid())=owner_id and coalesce((select (auth.jwt()->>'is_anonymous')::boolean),false)=false);

-- The future authoritative server is the only writer/reader of complete shared worlds.
create schema hardwood_private;
revoke all on schema hardwood_private from public,anon,authenticated;
create table hardwood_private.worlds (
  id uuid primary key default gen_random_uuid(),
  host_id uuid not null references auth.users(id) on delete restrict,
  revision bigint not null default 0 check (revision>=0),
  engine_version text not null,
  difficulty text not null check (difficulty in ('rookie','standard','veteran')),
  phase text not null check (phase in ('lobby','match','complete')),
  snapshot jsonb not null check (jsonb_typeof(snapshot)='object'),
  created_at timestamptz not null default now()
);
create table hardwood_private.memberships (
  world_id uuid not null references hardwood_private.worlds(id) on delete cascade,
  account_id uuid not null references auth.users(id) on delete restrict,
  club_id text,
  primary key(world_id,account_id),
  unique(world_id,club_id)
);
create table hardwood_private.invites (
  token_hash text primary key check (token_hash ~ '^[a-f0-9]{64}$'),
  world_id uuid not null references hardwood_private.worlds(id) on delete cascade,
  expires_at timestamptz not null,
  redeemed_by uuid references auth.users(id) on delete restrict,
  redeemed_at timestamptz,
  check ((redeemed_by is null)=(redeemed_at is null))
);
create table hardwood_private.action_receipts (
  world_id uuid not null,
  account_id uuid not null,
  action_id text not null check (length(action_id) between 1 and 128),
  signature text not null,
  revision bigint not null check (revision>=0),
  created_at timestamptz not null default now(),
  primary key(world_id,account_id,action_id),
  foreign key(world_id,account_id) references hardwood_private.memberships(world_id,account_id) on delete cascade
);
create table hardwood_private.fixture_settlements (
  world_id uuid not null references hardwood_private.worlds(id) on delete cascade,
  season int not null check (season>0),
  league text not null,
  fixture_id text not null,
  result jsonb not null check (jsonb_typeof(result)='object'),
  primary key(world_id,season,league,fixture_id)
);
alter table hardwood_private.worlds enable row level security;
alter table hardwood_private.memberships enable row level security;
alter table hardwood_private.invites enable row level security;
alter table hardwood_private.action_receipts enable row level security;
alter table hardwood_private.fixture_settlements enable row level security;
revoke all on all tables in schema hardwood_private from public,anon,authenticated;
-- Intentionally no public policies or exposed server functions. Backend transactions will
-- validate account sessions, lock worlds, ensure unique claims and commit revisions/receipts/results atomically.
create index hc_memberships_account_idx on hardwood_private.memberships(account_id);
create index hc_worlds_host_idx on hardwood_private.worlds(host_id);
create index hc_invites_world_idx on hardwood_private.invites(world_id);
create index hc_invites_redeemed_by_idx on hardwood_private.invites(redeemed_by);
-- Enforce a small per-account quota, even under concurrent inserts; no exposed definer function.
create function hardwood_private.check_checkpoint_quota() returns trigger
language plpgsql security invoker set search_path = '' as $$
begin
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(new.owner_id::text, 918273));
  if (select count(*) from public.hc_career_checkpoints where owner_id=new.owner_id) >= 16 then
    raise exception 'Cloud checkpoint limit reached; remove an older backup first' using errcode='23514';
  end if;
  if coalesce((select sum(pg_catalog.octet_length(payload)) from public.hc_career_checkpoints where owner_id=new.owner_id),0) + pg_catalog.octet_length(new.payload) > 33554432 then
    raise exception 'Cloud storage limit reached; remove an older backup first' using errcode='23514';
  end if;
  return new;
end
$$;
revoke all on function hardwood_private.check_checkpoint_quota() from public,anon,authenticated;
create trigger hc_checkpoint_quota before insert on public.hc_career_checkpoints for each row execute function hardwood_private.check_checkpoint_quota();

