-- Additive only: preserve existing native/external opportunities, recruiter flow,
-- existing RLS policies, and application history.
alter table public.opportunities
 add column if not exists source text not null default 'skillzea',
 add column if not exists linkedin_job_id text,
 add column if not exists job_description text,
 add column if not exists work_mode text,
 add column if not exists stipend text,
 add column if not exists posted_at date;

alter table public.opportunities
 add constraint opportunities_linkedin_source_check check (
  (source='skillzea' and linkedin_job_id is null)
  or (source='linkedin' and linkedin_job_id is not null
      and linkedin_job_id ~ '^[0-9]{6,20}$'
      and apply_link is not null and apply_link = ('https://www.linkedin.com/jobs/view/' || linkedin_job_id || '/')
      and application_question is null
      and nullif(btrim(title),'') is not null
      and nullif(btrim(company),'') is not null
      and nullif(btrim(job_description),'') is not null
      and length(job_description)<=20000
      and (work_mode is null or work_mode in ('Remote','Hybrid','On-site'))
      and pay_type is not null and pay_type in ('Paid','Stipend','Unpaid','Not specified'))
 );
create unique index if not exists opportunities_linkedin_job_id_unique
 on public.opportunities(linkedin_job_id) where linkedin_job_id is not null;

-- Prevent external LinkedIn records from being represented as native submissions.
-- Existing non-LinkedIn forms retain the same insert rules; historic rows unchanged.
alter policy applications_insert_owner_active on public.applications
 with check (
 user_id=(select auth.uid())
 and (select public.my_status())='active'
 and exists(select 1 from public.opportunities o where o.id=applications.opportunity_id
  and o.source <> 'linkedin' and (
   (o.application_question is null and nullif(btrim(o.apply_link),'') is not null and applications.application_answer is null)
   or (o.application_question is not null and applications.application_answer is not null and applications.cv_id is not null)))
 and (cv_id is null or exists(select 1 from public.cvs c where c.id=applications.cv_id and c.user_id=(select auth.uid())))
 );
