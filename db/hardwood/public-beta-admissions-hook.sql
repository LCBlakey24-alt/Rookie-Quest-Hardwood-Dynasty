-- UNAPPLIED candidate: optional project-wide before-user-created hook for an
-- early adult invite-only signup window. Does not affect existing sign-ins,
-- password recovery, verified/admitted access or the five campaign tables.
-- Separate schema, no raw addresses; digests are still personal data.
create schema hardwood_public_admissions;
revoke all on schema hardwood_public_admissions from public,anon,authenticated;
create table hardwood_public_admissions.slots (
 slot integer primary key check(slot between 1 and 16),
 email_digest text not null unique check(email_digest ~ '^[a-f0-9]{64}$'),
 expires_at timestamptz not null,
 active boolean not null default false
);
alter table hardwood_public_admissions.slots enable row level security;
revoke all on hardwood_public_admissions.slots from public,anon,authenticated;
grant usage on schema hardwood_public_admissions to supabase_auth_admin;
grant select on hardwood_public_admissions.slots to supabase_auth_admin;
create policy auth_hook_lookup on hardwood_public_admissions.slots for select to supabase_auth_admin using (true);

-- Invoker rights only, no privileged function or browser grants. Operator
-- pre-approves an adult's address out-of-band and inserts its normalized
-- digest into one slot for <=14 days; no trust in user-editable declaration
-- beyond requiring it alongside independent preapproval.
create function hardwood_public_admissions.before_user_created(event jsonb)
returns jsonb language plpgsql stable security invoker set search_path = '' as $$
declare
 address text := lower(btrim(coalesce(event->'user'->>'email','')));
begin
 if length(address) between 3 and 254
    and event->'user'->'app_metadata'->>'provider'='email'
    and event->'user'->'user_metadata'->'hardwood_adult_declaration'='true'::jsonb
    and coalesce(event->'user'->>'is_anonymous','false')='false'
    and exists(select 1 from hardwood_public_admissions.slots
      where email_digest=encode(sha256(convert_to(address,'UTF8')),'hex')
        and active and expires_at>now() and expires_at<=now()+interval '14 days') then
  return '{}'::jsonb;
 end if;
 return '{"error":{"http_code":403,"message":"Account registration unavailable."}}'::jsonb;
end $$;
revoke all on function hardwood_public_admissions.before_user_created(jsonb) from public,anon,authenticated;
grant execute on function hardwood_public_admissions.before_user_created(jsonb) to supabase_auth_admin;
-- Pause immediately using an operator UPDATE slots SET active=false. This only
-- stops new users; does not terminate sessions or prevent password recovery.
