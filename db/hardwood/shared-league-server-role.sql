-- UNAPPLIED candidate. Run only in a disposable test database before review.
-- No browser policies, login password, service credentials or direct public grants.
-- A separately provisioned server LOGIN role may be granted this NOLOGIN group role
-- by a privileged operator. Never grant it to authenticator/anon/authenticated.
create role hardwood_shared_server nologin nosuperuser nocreatedb nocreaterole noreplication nobypassrls;
grant usage on schema hardwood_private to hardwood_shared_server;
grant select, update(revision,engine_version,difficulty,phase,snapshot) on hardwood_private.worlds to hardwood_shared_server;
grant select, insert(world_id,account_id,club_id), update(club_id) on hardwood_private.memberships to hardwood_shared_server;
grant select, insert(world_id,token_hash,expires_at), update(redeemed_by,redeemed_at), delete on hardwood_private.invites to hardwood_shared_server;
grant select, insert(world_id,account_id,action_id,signature,revision) on hardwood_private.action_receipts to hardwood_shared_server;
grant select, insert(world_id,season,league,fixture_id,result) on hardwood_private.fixture_settlements to hardwood_shared_server;
create policy server_world_select on hardwood_private.worlds for select to hardwood_shared_server using (true);
create policy server_world_update on hardwood_private.worlds for update to hardwood_shared_server using (true) with check (true);
create policy server_member_select on hardwood_private.memberships for select to hardwood_shared_server using (true);
create policy server_member_insert on hardwood_private.memberships for insert to hardwood_shared_server with check (true);
create policy server_member_update on hardwood_private.memberships for update to hardwood_shared_server using (true) with check (true);
create policy server_invite_select on hardwood_private.invites for select to hardwood_shared_server using (true);
create policy server_invite_insert on hardwood_private.invites for insert to hardwood_shared_server with check (redeemed_by is null and redeemed_at is null);
create policy server_invite_update on hardwood_private.invites for update to hardwood_shared_server using (redeemed_by is null) with check (redeemed_by is not null and redeemed_at is not null);
create policy server_invite_delete on hardwood_private.invites for delete to hardwood_shared_server using (redeemed_by is null);
create policy server_receipt_select on hardwood_private.action_receipts for select to hardwood_shared_server using (true);
create policy server_receipt_insert on hardwood_private.action_receipts for insert to hardwood_shared_server with check (true);
create policy server_settlement_select on hardwood_private.fixture_settlements for select to hardwood_shared_server using (true);
create policy server_settlement_insert on hardwood_private.fixture_settlements for insert to hardwood_shared_server with check (true);
-- World creation is intentionally not granted; a separate reviewed server-only
-- provisioning transaction must initialize the world + host membership together.
