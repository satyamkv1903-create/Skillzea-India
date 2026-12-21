-- Extend external JD listings, without touching existing application history.
alter table public.opportunities add column if not exists source_url text;
alter table public.opportunities drop constraint opportunities_linkedin_source_check;
alter table public.opportunities add constraint opportunities_external_source_check check (
 (source='skillzea' and linkedin_job_id is null and source_url is null)
 or (
  (
   (source='linkedin' and linkedin_job_id is not null and linkedin_job_id ~ '^[0-9]{6,20}$'
    and apply_link is not null and apply_link=('https://www.linkedin.com/jobs/view/'||linkedin_job_id||'/'))
   or (source='employer' and linkedin_job_id is null and source_url is not null and apply_link is not null and apply_link=source_url)
  )
  and (source_url is null or source_url ~ '^https://(job-boards[.]greenhouse[.]io/[A-Za-z0-9_-]{1,100}/jobs/[0-9]{1,20}|jobs[.]smartrecruiters[.]com/[A-Za-z0-9_-]{1,100}/[0-9]{1,25})$')
  and application_question is null
  and nullif(btrim(title),'') is not null
  and nullif(btrim(company),'') is not null
  and nullif(btrim(job_description),'') is not null
  and length(job_description)<=20000
  and (work_mode is null or work_mode in ('Remote','Hybrid','On-site'))
  and pay_type is not null and pay_type in ('Paid','Stipend','Unpaid','Not specified')
 )
);
create unique index if not exists opportunities_employer_source_unique
 on public.opportunities(source_url) where source_url is not null;
alter policy applications_insert_owner_active on public.applications
 with check (
 user_id=(select auth.uid())
 and (select public.my_status())='active'
 and exists(select 1 from public.opportunities o where o.id=applications.opportunity_id
  and o.source='skillzea' and (
   (o.application_question is null and nullif(btrim(o.apply_link),'') is not null and applications.application_answer is null)
   or (o.application_question is not null and applications.application_answer is not null and applications.cv_id is not null)))
 and (cv_id is null or exists(select 1 from public.cvs c where c.id=applications.cv_id and c.user_id=(select auth.uid())))
 );
