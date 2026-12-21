-- Run against the migrated SkillZea database. All test writes roll back.
begin;
do $test$
declare aid uuid; sid uuid; fixture_id uuid:=gen_random_uuid(); legacy_id uuid:=gen_random_uuid(); n integer;
begin
 select id into aid from public.profiles where role='admin' and status='active' limit 1;
 select id into sid from public.profiles where role='student' and status='active' limit 1;
 if aid is null or sid is null then raise exception 'Missing role fixtures'; end if;
 perform set_config('request.jwt.claim.sub',aid::text,true);
 perform set_config('request.jwt.claims',jsonb_build_object('sub',aid::text,'role','authenticated')::text,true);
 execute 'set local role authenticated';
 if not public.is_admin() then raise exception 'Admin role assertion failed'; end if;
 insert into public.opportunities(id,title,company,source,linkedin_job_id,apply_link,pay_type,job_description)
 values(fixture_id,'QA test (rollback)','QA fixture','linkedin','99999999999999999999','https://www.linkedin.com/jobs/view/99999999999999999999/','Not specified','Temporary test description');
 update public.opportunities set job_description='Updated test JD' where id=fixture_id;
 if not exists(select 1 from public.opportunities where id=fixture_id and job_description='Updated test JD') then raise exception 'Admin edit failed'; end if;
 begin
  insert into public.opportunities(title,company,source,linkedin_job_id,apply_link,pay_type,job_description)
  values('Test duplicate','QA fixture','linkedin','99999999999999999999','https://www.linkedin.com/jobs/view/99999999999999999999/','Not specified','Duplicate');
  raise exception 'Duplicate did not fail';
 exception when unique_violation then null; end;
 begin
  insert into public.opportunities(title,company,source,linkedin_job_id,apply_link,pay_type,job_description)
  values('Invalid source','QA fixture','linkedin','99999999999999999998','https://example.invalid/','Not specified','Invalid URL');
  raise exception 'Invalid URL did not fail';
 exception when check_violation then null; end;
 insert into public.opportunities(id,title,company,apply_link,pay_type) values(legacy_id,'Legacy QA','QA fixture','https://example.invalid/','Paid');
 if not exists(select 1 from public.opportunities where id=legacy_id and source='skillzea') then raise exception 'Old listing path default failed'; end if;
 perform set_config('request.jwt.claim.sub',sid::text,true);
 perform set_config('request.jwt.claims',jsonb_build_object('sub',sid::text,'role','authenticated')::text,true);
 if public.is_admin() then raise exception 'Student role unexpectedly admin'; end if;
 if not exists(select 1 from public.opportunities where id=fixture_id) then raise exception 'Student cannot read LinkedIn JD'; end if;
 begin
  insert into public.opportunities(title,company) values('Unexpected write','QA fixture');
  raise exception 'Student could create a listing';
 exception when insufficient_privilege then null; end;
 update public.opportunities set title='Unexpected update' where id=fixture_id;
 get diagnostics n=row_count;
 if n<>0 then raise exception 'Student could edit listing'; end if;
 begin
  insert into public.applications(user_id,opportunity_id) values(sid,fixture_id);
  raise exception 'LinkedIn fake application was accepted';
 exception when insufficient_privilege then null; end;
 insert into public.applications(user_id,opportunity_id) values(sid,legacy_id);
 if not exists(select 1 from public.applications where user_id=sid and opportunity_id=legacy_id) then raise exception 'Existing generic external application path failed'; end if;
 execute 'reset role';
end $test$;
rollback;
select (select count(*) from public.opportunities) as opportunities,(select count(*) from public.applications) as applications,(select count(*) from public.opportunities where linkedin_job_id='99999999999999999999') as test_records,'all role, duplicate, URL and legacy application checks passed' as verification;
