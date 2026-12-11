create schema if not exists skillzea_private;
revoke all on schema skillzea_private from public, anon;
grant usage on schema skillzea_private to authenticated;

create table public.opportunity_recruiters (
  opportunity_id uuid primary key references public.opportunities(id) on delete cascade,
  recruiter_email text not null check (
    recruiter_email = lower(btrim(recruiter_email))
    and char_length(recruiter_email) <= 254
    and recruiter_email ~ '^[^[:space:]@]+@[^[:space:]@]+[.][^[:space:]@]+$'
  ),
  access_enabled boolean not null default false
);
create index opportunity_recruiters_active_email_idx
  on public.opportunity_recruiters (recruiter_email) where access_enabled;

alter table public.opportunity_recruiters enable row level security;
revoke all on public.opportunity_recruiters from public, anon, authenticated;
grant select, insert, update, delete on public.opportunity_recruiters to authenticated;
create policy recruiter_assignment_admin on public.opportunity_recruiters for all to authenticated
using ((select public.is_admin())) with check ((select public.is_admin()));

create function public.publish_opportunity_with_recruiter(listing jsonb, recruiter_email text, enable_access boolean)
returns uuid language plpgsql security invoker set search_path = '' as $$
declare
  listing_id uuid;
  assigned_email text := nullif(lower(btrim(recruiter_email)), '');
begin
  if not public.is_admin() then
    raise exception 'Administrator access required';
  end if;
  if coalesce(enable_access, false) and (assigned_email is null or nullif(btrim(listing->>'application_question'), '') is null) then
    raise exception 'Recruiter access requires a recruiter email and applications on SkillZea';
  end if;
  insert into public.opportunities (title, company, location, duration, pay_type, logo_url, apply_link, application_question)
  values (listing->>'title', listing->>'company', listing->>'location', listing->>'duration',
    listing->>'pay_type', listing->>'logo_url', listing->>'apply_link', listing->>'application_question')
  returning id into listing_id;

  if assigned_email is not null then
    insert into public.opportunity_recruiters (opportunity_id, recruiter_email, access_enabled)
    values (listing_id, assigned_email, coalesce(enable_access, false));
  end if;
  return listing_id;
end;
$$;
revoke all on function public.publish_opportunity_with_recruiter(jsonb,text,boolean) from public, anon;
grant execute on function public.publish_opportunity_with_recruiter(jsonb,text,boolean) to authenticated;

-- Require a current verified email and a passwordless session. Accounts with an Auth
-- phone number must use an email-only account so an SMS session cannot qualify.
create function skillzea_private.recruiter_verified_email()
returns text language sql stable security definer set search_path = '' as $$
  select lower(btrim(u.email))
  from auth.users u
  join public.profiles p on p.id = u.id
  where u.id = (select auth.uid()) and p.status = 'active'
    and u.email_confirmed_at is not null and nullif(u.phone, '') is null
    and lower(btrim(u.email)) = lower(btrim(auth.jwt()->>'email'))
    and exists (
      select 1
      from jsonb_array_elements(coalesce(auth.jwt()->'amr','[]'::jsonb)) a
      where a->>'method' in ('otp','magiclink')
    );
$$;
revoke all on function skillzea_private.recruiter_verified_email() from public, anon, authenticated;

create function skillzea_private.recruiter_listings()
returns table(id uuid, company text, title text, application_question text)
language sql stable security definer set search_path = '' as $$
  select o.id, o.company, o.title, o.application_question
  from public.opportunity_recruiters r
  join public.opportunities o on o.id = r.opportunity_id
  where r.access_enabled
    and r.recruiter_email = (select skillzea_private.recruiter_verified_email())
    and o.application_question is not null
  order by o.created_at desc, o.id;
$$;

create function skillzea_private.recruiter_applicants(listing_id uuid, after_id uuid)
returns table(id uuid, name text, email text, phone text, college text, course text,
  application_answer text, created_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select a.id, p.name, p.email, p.phone, p.college, p.course, a.application_answer, a.created_at
  from public.opportunity_recruiters r
  join public.opportunities o on o.id = r.opportunity_id and o.application_question is not null
  join public.applications a on a.opportunity_id = r.opportunity_id
  join public.profiles p on p.id = a.user_id
  where r.opportunity_id = listing_id and r.access_enabled
    and r.recruiter_email = (select skillzea_private.recruiter_verified_email())
    and a.application_answer is not null and (after_id is null or a.id > after_id)
  order by a.id
  limit 200;
$$;

revoke all on function skillzea_private.recruiter_listings(), skillzea_private.recruiter_applicants(uuid,uuid) from public, anon;
grant execute on function skillzea_private.recruiter_listings(), skillzea_private.recruiter_applicants(uuid,uuid) to authenticated;

create function public.recruiter_listings()
returns table(id uuid, company text, title text, application_question text)
language sql stable security invoker set search_path = '' as $$
  select * from skillzea_private.recruiter_listings();
$$;

create function public.recruiter_applicants(listing_id uuid, after_id uuid default null)
returns table(id uuid, name text, email text, phone text, college text, course text,
  application_answer text, created_at timestamptz)
language sql stable security invoker set search_path = '' as $$
  select * from skillzea_private.recruiter_applicants(listing_id, after_id);
$$;

revoke all on function public.recruiter_listings(), public.recruiter_applicants(uuid,uuid) from public, anon;
grant execute on function public.recruiter_listings(), public.recruiter_applicants(uuid,uuid) to authenticated;
