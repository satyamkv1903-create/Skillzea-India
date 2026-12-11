alter table public.opportunities
  add column application_question text
  check (char_length(btrim(application_question)) between 1 and 240),
  add constraint opportunities_application_method_check
  check (application_question is null or nullif(btrim(apply_link), '') is null);

alter table public.applications
  add column application_answer text
  check (char_length(btrim(application_answer)) between 1 and 2000);

-- Former external-form records can coexist with a native submission.
create unique index applications_native_once
  on public.applications (user_id, opportunity_id)
  where application_answer is not null;

alter policy applications_insert_owner_active on public.applications
with check (
  user_id = (select auth.uid()) and (select public.my_status()) = 'active'
  and exists (
    select 1 from public.opportunities o
    where o.id = applications.opportunity_id
    and (
      (o.application_question is null and nullif(btrim(o.apply_link), '') is not null
        and applications.application_answer is null)
      or
      (o.application_question is not null and applications.application_answer is not null
        and applications.cv_id is not null)
    )
  )
  and (
    cv_id is null or exists (
      select 1 from public.cvs c
      where c.id = applications.cv_id and c.user_id = (select auth.uid())
    )
  )
);
