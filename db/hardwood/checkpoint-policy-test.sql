begin;
insert into auth.users(id,email) values ('ca100000-0000-4000-8000-000000000001','hc-rls-one@example.invalid'),('ca100000-0000-4000-8000-000000000002','hc-rls-two@example.invalid');
set local role authenticated;
select set_config('request.jwt.claim.sub','ca100000-0000-4000-8000-000000000001',true);
select set_config('request.jwt.claims','{"sub":"ca100000-0000-4000-8000-000000000001","role":"authenticated","is_anonymous":false}',true);
insert into public.hc_career_checkpoints(career_id,revision,label,payload) values ('ca200000-0000-4000-8000-000000000001',1,'Synthetic','dummy');
do $$ begin
 if (select count(*) from public.hc_career_checkpoints) <> 1 then raise exception 'Owner cannot read checkpoint'; end if;
 begin insert into public.hc_career_checkpoints(owner_id,career_id,revision,label,payload) values ('ca100000-0000-4000-8000-000000000002','ca200000-0000-4000-8000-000000000002',1,'Wrong owner','dummy'); raise exception 'Owner spoof succeeded'; exception when insufficient_privilege then null; end;
 begin perform count(*) from hardwood_private.worlds; raise exception 'Private worlds exposed'; exception when insufficient_privilege then null; end;
end $$;
select set_config('request.jwt.claim.sub','ca100000-0000-4000-8000-000000000002',true);
select set_config('request.jwt.claims','{"sub":"ca100000-0000-4000-8000-000000000002","role":"authenticated","is_anonymous":false}',true);
do $$ declare affected int; begin
 if (select count(*) from public.hc_career_checkpoints) <> 0 then raise exception 'Cross-account read'; end if;
end $$;
insert into public.hc_career_checkpoints(career_id,revision,label,payload) values ('ca200000-0000-4000-8000-000000000001',1,'Independent','dummy');
do $$ begin
 if (select count(*) from public.hc_career_checkpoints) <> 1 then raise exception 'Second account isolated backup failed'; end if;
end $$;
select set_config('request.jwt.claims','{"sub":"ca100000-0000-4000-8000-000000000002","role":"authenticated","is_anonymous":true}',true);
do $$ begin
 if (select count(*) from public.hc_career_checkpoints)<>0 then raise exception 'Anonymous account read'; end if;
end $$;
reset role;
set local role anon;
do $$ begin
 begin perform count(*) from public.hc_career_checkpoints;raise exception 'Signed out read';exception when insufficient_privilege then null;end;
end $$;
reset role;
rollback;
