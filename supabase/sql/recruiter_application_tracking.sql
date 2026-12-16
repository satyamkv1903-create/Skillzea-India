-- SkillZea: assigned recruiter access, private CVs, application tracking and reminders.
-- Run after recruiter_portal.sql and opportunity_applications.sql.
begin;

alter table public.applications
  add column if not exists application_status text not null default 'submitted'
    check (application_status in ('submitted','under_review','shortlisted','rejected')),
  add column if not exists status_updated_at timestamptz;
create index if not exists applications_review_due_idx
  on public.applications (opportunity_id, application_status, created_at)
  where application_answer is not null;
create index if not exists applications_cv_idx on public.applications (cv_id);
create index if not exists cvs_path_idx on public.cvs (path);

-- Set a trustworthy submission timestamp and prevent a candidate from assigning their own status.
create or replace function skillzea_private.initialize_application()
returns trigger language plpgsql set search_path = '' as $$
begin
  new.application_status := 'submitted';
  new.status_updated_at := null;
  new.created_at := now();
  return new;
end;
$$;
revoke all on function skillzea_private.initialize_application() from public, anon, authenticated;
drop trigger if exists initialize_application on public.applications;
create trigger initialize_application before insert on public.applications
for each row execute function skillzea_private.initialize_application();

-- No broad recruiter SELECT or UPDATE grants on profiles, CVs or applications.
-- Every company operation is checked against the current verified OTP identity
-- and the current, enabled assignment, not a user-editable role or frontend flag.
create or replace function skillzea_private.can_recruit_listing(listing_id uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.opportunity_recruiters r
    join public.opportunities o on o.id = r.opportunity_id
    where r.opportunity_id = listing_id and r.access_enabled
      and r.recruiter_email = (select skillzea_private.recruiter_verified_email())
      and o.application_question is not null
  );
$$;
revoke all on function skillzea_private.can_recruit_listing(uuid) from public, anon, authenticated;

-- Recreate the narrowly scoped RPC because its return columns have changed.
drop function if exists public.recruiter_applicants(uuid,uuid);
drop function if exists skillzea_private.recruiter_applicants(uuid,uuid);
create function skillzea_private.recruiter_applicants(listing_id uuid, after_id uuid)
returns table(id uuid, name text, email text, phone text, college text, course text,
  application_answer text, created_at timestamptz, application_status text,
  status_updated_at timestamptz, cv_name text, cv_path text)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not skillzea_private.can_recruit_listing(listing_id) then
    raise exception 'Recruiter access required' using errcode = '42501';
  end if;
  return query
  select a.id, p.name, p.email, p.phone, p.college, p.course,
    a.application_answer, a.created_at, a.application_status,
    a.status_updated_at, c.name, c.path
  from public.applications a
  join public.profiles p on p.id = a.user_id
  left join public.cvs c on c.id = a.cv_id and c.user_id = a.user_id
    and split_part(c.path,'/',1) = a.user_id::text
  where a.opportunity_id = listing_id and a.application_answer is not null
    and (after_id is null or a.id > after_id)
  order by a.id limit 200;
end;
$$;
create function public.recruiter_applicants(listing_id uuid, after_id uuid default null)
returns table(id uuid, name text, email text, phone text, college text, course text,
  application_answer text, created_at timestamptz, application_status text,
  status_updated_at timestamptz, cv_name text, cv_path text)
language sql stable security invoker set search_path = '' as $$
  select * from skillzea_private.recruiter_applicants(listing_id,after_id);
$$;
revoke all on function skillzea_private.recruiter_applicants(uuid,uuid), public.recruiter_applicants(uuid,uuid) from public, anon;
grant execute on function skillzea_private.recruiter_applicants(uuid,uuid), public.recruiter_applicants(uuid,uuid) to authenticated;

-- The storage bucket stays private. Only a CV actually attached to an application
-- in an assigned listing is eligible; other CVs of the same candidate are not.
create or replace function skillzea_private.recruiter_can_read_cv(object_path text)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.cvs c
    join public.applications a on a.cv_id = c.id and a.user_id = c.user_id
    join public.opportunity_recruiters r on r.opportunity_id = a.opportunity_id
    join public.opportunities o on o.id = r.opportunity_id
    where c.path = object_path and split_part(c.path,'/',1) = c.user_id::text
      and a.application_answer is not null and o.application_question is not null
      and r.access_enabled
      and r.recruiter_email = (select skillzea_private.recruiter_verified_email())
  );
$$;
revoke all on function skillzea_private.recruiter_can_read_cv(text) from public, anon;
grant execute on function skillzea_private.recruiter_can_read_cv(text) to authenticated;
drop policy if exists recruiter_read_submitted_cv on storage.objects;
create policy recruiter_read_submitted_cv on storage.objects for select to authenticated
using (bucket_id='cvs' and skillzea_private.recruiter_can_read_cv(name));

-- Preserve the candidate's ability to delete their own CV, but prevent
-- editing its storage path to impersonate another file.
create or replace function skillzea_private.immutable_cv_reference()
returns trigger language plpgsql set search_path = '' as $$
begin
  if new.path is distinct from old.path or new.user_id is distinct from old.user_id then
    raise exception 'CV owner and file path cannot be changed';
  end if;
  return new;
end;
$$;
revoke all on function skillzea_private.immutable_cv_reference() from public, anon, authenticated;
drop trigger if exists immutable_cv_reference on public.cvs;
create trigger immutable_cv_reference before update on public.cvs
for each row execute function skillzea_private.immutable_cv_reference();

create table if not exists skillzea_private.application_status_history (
  id bigint generated always as identity primary key,
  application_id uuid not null references public.applications(id) on delete cascade,
  actor_id uuid,
  previous_status text not null,
  new_status text not null,
  changed_at timestamptz not null default now()
);
alter table skillzea_private.application_status_history enable row level security;
revoke all on skillzea_private.application_status_history from public, anon, authenticated;

create or replace function skillzea_private.recruiter_set_status(application_id uuid, new_status text)
returns table(application_status text,status_updated_at timestamptz)
language plpgsql security definer set search_path = '' as $$
declare old_status text; target_listing uuid;
begin
  if new_status is null or new_status not in ('under_review','shortlisted','rejected') then
    raise exception 'Invalid application status' using errcode='22023';
  end if;
  select a.application_status,a.opportunity_id into old_status,target_listing
  from public.applications a where a.id=application_id and a.application_answer is not null
  for update;
  if not found or not skillzea_private.can_recruit_listing(target_listing) then
    raise exception 'Recruiter access required' using errcode='42501';
  end if;
  if old_status <> new_status then
    update public.applications a set application_status=new_status,status_updated_at=now()
    where a.id=application_id;
    insert into skillzea_private.application_status_history(application_id,actor_id,previous_status,new_status)
      values(application_id,auth.uid(),old_status,new_status);
  end if;
  return query select a.application_status,a.status_updated_at from public.applications a where a.id=application_id;
end;
$$;
create or replace function public.recruiter_set_status(application_id uuid,new_status text)
returns table(application_status text,status_updated_at timestamptz)
language sql security invoker set search_path = '' as $$
  select * from skillzea_private.recruiter_set_status(application_id,new_status);
$$;
revoke all on function skillzea_private.recruiter_set_status(uuid,text), public.recruiter_set_status(uuid,text) from public, anon;
grant execute on function skillzea_private.recruiter_set_status(uuid,text), public.recruiter_set_status(uuid,text) to authenticated;

-- Admin-controlled reminder cadence. A pending application is due after two
-- or three days since submission/last review. Shortlisted/rejected are final.
create table if not exists public.recruiter_reminder_settings (
  id boolean primary key default true check(id),
  enabled boolean not null default true,
  interval_days integer not null default 3 check(interval_days in (2,3))
);
insert into public.recruiter_reminder_settings(id) values(true) on conflict do nothing;
alter table public.recruiter_reminder_settings enable row level security;
revoke all on public.recruiter_reminder_settings from public, anon, authenticated;
grant select,update on public.recruiter_reminder_settings to authenticated;
drop policy if exists reminder_settings_admin on public.recruiter_reminder_settings;
create policy reminder_settings_admin on public.recruiter_reminder_settings for all to authenticated
using ((select public.is_admin())) with check ((select public.is_admin()));

alter table public.opportunity_recruiters
  add column if not exists reminders_enabled boolean not null default true,
  add column if not exists last_reminder_at timestamptz;

-- One in-flight email per listing; lease prevents concurrent duplicate sends.
create table if not exists skillzea_private.recruiter_reminder_jobs (
  opportunity_id uuid primary key references public.opportunity_recruiters(opportunity_id) on delete cascade,
  job_id uuid not null default gen_random_uuid(),
  recruiter_email text not null,
  claimed_at timestamptz not null default now()
);
alter table skillzea_private.recruiter_reminder_jobs enable row level security;
revoke all on skillzea_private.recruiter_reminder_jobs from public, anon, authenticated;

-- Service-role only RPC: atomically claim due reminders (no candidate PII).
create or replace function public.claim_recruiter_reminders(batch_size integer default 20)
returns table(job_id uuid, opportunity_id uuid, recruiter_email text, company text, title text,
  pending_count bigint, interval_days integer)
language sql security definer set search_path = '' as $$
  with due as (
    select r.opportunity_id,r.recruiter_email,o.company,o.title,s.interval_days,
      (select count(*) from public.applications a where a.opportunity_id=r.opportunity_id
       and a.application_answer is not null and a.application_status in ('submitted','under_review')
       and coalesce(a.status_updated_at,a.created_at) <= now()-make_interval(days=>s.interval_days)) as pending_count
    from public.opportunity_recruiters r join public.opportunities o on o.id=r.opportunity_id
    cross join public.recruiter_reminder_settings s
    where s.enabled and r.access_enabled and r.reminders_enabled and o.application_question is not null
      and (r.last_reminder_at is null or r.last_reminder_at <= now()-make_interval(days=>s.interval_days))
      and not exists(select 1 from skillzea_private.recruiter_reminder_jobs j
        where j.opportunity_id=r.opportunity_id and j.claimed_at > now()-interval '1 hour')
      and exists (select 1 from public.applications a where a.opportunity_id=r.opportunity_id
        and a.application_answer is not null and a.application_status in ('submitted','under_review')
        and coalesce(a.status_updated_at,a.created_at) <= now()-make_interval(days=>s.interval_days))
    order by r.last_reminder_at nulls first,r.opportunity_id
    limit least(greatest(coalesce(batch_size,20),1),50) for update of r skip locked
  ), claims as (
    insert into skillzea_private.recruiter_reminder_jobs as j(opportunity_id,recruiter_email)
      select d.opportunity_id,d.recruiter_email from due d
    on conflict(opportunity_id) do update set claimed_at=now(),
      job_id=case when j.recruiter_email=excluded.recruiter_email and j.claimed_at>now()-interval '24 hours' then j.job_id else gen_random_uuid() end,
      recruiter_email=excluded.recruiter_email
    returning j.opportunity_id,j.job_id,j.recruiter_email
  )
  select c.job_id,d.opportunity_id,c.recruiter_email,d.company,d.title,d.pending_count,d.interval_days
  from due d join claims c on c.opportunity_id=d.opportunity_id;
$$;
revoke all on function public.claim_recruiter_reminders(integer) from public, anon, authenticated;
grant execute on function public.claim_recruiter_reminders(integer) to service_role;

-- Re-check eligibility immediately before sending; a revoked or changed assignment
-- never receives an email under its old claim.
create or replace function public.recruiter_reminder_still_due(claim_id uuid)
returns boolean language sql stable security definer set search_path = '' as $$
 select exists (
   select 1 from skillzea_private.recruiter_reminder_jobs j
   join public.opportunity_recruiters r on r.opportunity_id=j.opportunity_id and r.recruiter_email=j.recruiter_email
   join public.opportunities o on o.id=r.opportunity_id
   cross join public.recruiter_reminder_settings s
   where j.job_id=claim_id and j.claimed_at>now()-interval '1 hour' and s.enabled
   and r.access_enabled and r.reminders_enabled and o.application_question is not null
   and exists(select 1 from public.applications a where a.opportunity_id=r.opportunity_id
    and a.application_answer is not null and a.application_status in ('submitted','under_review')
    and coalesce(a.status_updated_at,a.created_at)<=now()-make_interval(days=>s.interval_days))
 );
$$;
revoke all on function public.recruiter_reminder_still_due(uuid) from public, anon, authenticated;
grant execute on function public.recruiter_reminder_still_due(uuid) to service_role;

create or replace function public.complete_recruiter_reminder(claim_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare listing uuid; recipient text;
begin
  select j.opportunity_id,j.recruiter_email into listing,recipient
    from skillzea_private.recruiter_reminder_jobs j where j.job_id=claim_id for update;
  if not found then return; end if;
  update public.opportunity_recruiters r set last_reminder_at=now()
    where r.opportunity_id=listing and r.recruiter_email=recipient;
  delete from skillzea_private.recruiter_reminder_jobs j where j.job_id=claim_id;
end;
$$;
revoke all on function public.complete_recruiter_reminder(uuid) from public, anon, authenticated;
grant execute on function public.complete_recruiter_reminder(uuid) to service_role;

-- Reset old reminder timestamp if the company email changes.
create or replace function skillzea_private.reset_recruiter_reminder()
returns trigger language plpgsql set search_path = '' as $$
begin
  if new.recruiter_email is distinct from old.recruiter_email then
    new.last_reminder_at:=null;
  end if;
  return new;
end;
$$;
revoke all on function skillzea_private.reset_recruiter_reminder() from public, anon, authenticated;
drop trigger if exists reset_recruiter_reminder on public.opportunity_recruiters;
create trigger reset_recruiter_reminder before update on public.opportunity_recruiters
for each row execute function skillzea_private.reset_recruiter_reminder();
commit;
