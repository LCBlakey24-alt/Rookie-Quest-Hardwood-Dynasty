-- Standalone, opt-in private inbox. Do not deploy on a public project until
-- quota and retention are verified. No access for anon/authenticated.
create table if not exists public.hardwood_bug_reports (
  id uuid primary key,
  created_at timestamptz not null default now(),
  sender_key text not null check (sender_key ~ '^[0-9a-f]{64}$'),
  report jsonb not null check (octet_length(report::text) <= 3400000),
  handled_at timestamptz
);
alter table public.hardwood_bug_reports enable row level security;
revoke all on public.hardwood_bug_reports from public, anon, authenticated;
grant select, insert, update, delete on public.hardwood_bug_reports to service_role;
create index if not exists hardwood_bug_reports_date on public.hardwood_bug_reports(created_at);
create index if not exists hardwood_bug_reports_sender on public.hardwood_bug_reports(sender_key,created_at);
create or replace function public.hardwood_submit_report(report_data jsonb, sender_key text)
returns text language plpgsql security invoker set search_path = '' as $$
declare
  report_id uuid := (report_data->>'id')::uuid;
  stored public.hardwood_bug_reports%rowtype;
begin
  if octet_length(report_data::text) > 3400000 or sender_key !~ '^[0-9a-f]{64}$' then return 'invalid'; end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext('hardwood_bug_report_limits'));
  select * into stored from public.hardwood_bug_reports where id = report_id;
  if found then
    if stored.report = report_data and stored.sender_key = hardwood_submit_report.sender_key then return 'accepted'; end if;
    return 'duplicate';
  end if;
  -- Deliberately bounded quotas while the free backend is used.
  if (select count(*) from public.hardwood_bug_reports r where r.sender_key = hardwood_submit_report.sender_key and r.created_at > now() - interval '1 day') >= 5
     or (select count(*) from public.hardwood_bug_reports where created_at > now() - interval '1 day') >= 30
     or (select coalesce(sum(octet_length(report::text)),0) from public.hardwood_bug_reports) + octet_length(report_data::text) > 50000000
    then return 'limited'; end if;
  insert into public.hardwood_bug_reports(id,sender_key,report) values(report_id,hardwood_submit_report.sender_key,report_data);
  return 'accepted';
end;
$$;
revoke all on function public.hardwood_submit_report(jsonb,text) from public, anon, authenticated;
grant execute on function public.hardwood_submit_report(jsonb,text) to service_role;

-- Report-only service-to-service authentication. Provision the token hash
-- separately; no plaintext secret is stored in this table or committed.
create table if not exists public.hardwood_report_gateway (
  id text primary key check (id in ('production','preview')),
  token_digest text not null check (token_digest ~ '^[0-9a-f]{64}$')
);
alter table public.hardwood_report_gateway enable row level security;
revoke all on public.hardwood_report_gateway from public, anon, authenticated;
grant select on public.hardwood_report_gateway to service_role;

-- Run hourly on the dedicated table. The extra hour ensures the 30-day limit
-- when the scheduled job succeeds. Only this report table is affected.
create extension if not exists pg_cron;
select cron.schedule('hardwood-report-retention','0 * * * *',
  $job$delete from public.hardwood_bug_reports where created_at < now() - interval '30 days' + interval '1 hour';$job$);
