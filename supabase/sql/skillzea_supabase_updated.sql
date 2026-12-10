-- SkillZea Supabase schema + RLS
-- Compatible with the supplied SkillZea index (3).html frontend.
-- Run in Supabase Dashboard > SQL Editor.
--
-- IMPORTANT:
-- 1. This script is designed to be re-runnable and to preserve existing rows.
-- 2. It does NOT create an admin account automatically.
-- 3. After your own account has signed up, promote its profile to admin using
--    the one-time SQL statement at the bottom (replace the email).
-- 4. Keep the Supabase service_role key out of your HTML/frontend.

begin;

-- ---------------------------------------------------------------------------
-- 1. Tables used by the frontend
-- ---------------------------------------------------------------------------

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  name text,
  college text,
  course text,
  phone text,
  email text,
  role text not null default 'student',
  status text not null default 'active'
);

alter table public.profiles
  add column if not exists name text,
  add column if not exists college text,
  add column if not exists course text,
  add column if not exists phone text,
  add column if not exists email text,
  add column if not exists role text default 'student',
  add column if not exists status text default 'active';

update public.profiles set role = 'student' where role is null;
update public.profiles set status = 'active' where status is null;

alter table public.profiles
  alter column role set default 'student',
  alter column role set not null,
  alter column status set default 'active',
  alter column status set not null;

create table if not exists public.cvs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  name text not null,
  path text not null,
  ats_score integer,
  ats_feedback text,
  created_at timestamptz not null default now()
);

create table if not exists public.opportunities (
  id uuid primary key default gen_random_uuid(),
  title text,
  company text,
  location text,
  duration text,
  pay_type text,
  logo_url text,
  apply_link text,
  created_at timestamptz not null default now()
);

create table if not exists public.batches (
  id uuid primary key default gen_random_uuid(),
  course_name text,
  mentor_name text,
  mentor_about text,
  mentor_cv_url text,
  duration text,
  price text,
  start_date date,
  form_link text,
  learn_link text,
  created_at timestamptz not null default now()
);

alter table public.batches add column if not exists learn_link text;

create table if not exists public.updates (
  id uuid primary key default gen_random_uuid(),
  text text,
  created_at timestamptz not null default now()
);

create table if not exists public.applications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  opportunity_id uuid not null references public.opportunities(id) on delete cascade,
  cv_id uuid references public.cvs(id) on delete set null,
  created_at timestamptz not null default now()
);

create table if not exists public.enrollments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  batch_id uuid not null references public.batches(id) on delete cascade,
  progress integer not null default 0,
  created_at timestamptz not null default now(),
  constraint enrollments_user_batch_unique unique (user_id, batch_id)
);

create table if not exists public.certificates (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  batch_id uuid not null references public.batches(id) on delete cascade,
  title text,
  issued_on date not null default current_date,
  created_at timestamptz not null default now(),
  constraint certificates_user_batch_unique unique (user_id, batch_id)
);

-- Add missing columns if these tables already existed from an earlier script.
alter table public.cvs
  add column if not exists user_id uuid references public.profiles(id) on delete cascade,
  add column if not exists name text,
  add column if not exists path text,
  add column if not exists ats_score integer,
  add column if not exists ats_feedback text,
  add column if not exists created_at timestamptz default now();

alter table public.opportunities
  add column if not exists title text,
  add column if not exists company text,
  add column if not exists location text,
  add column if not exists duration text,
  add column if not exists pay_type text,
  add column if not exists logo_url text,
  add column if not exists apply_link text,
  add column if not exists created_at timestamptz default now();

alter table public.batches
  add column if not exists course_name text,
  add column if not exists mentor_name text,
  add column if not exists mentor_about text,
  add column if not exists mentor_cv_url text,
  add column if not exists duration text,
  add column if not exists price text,
  add column if not exists start_date date,
  add column if not exists form_link text,
  add column if not exists created_at timestamptz default now();

alter table public.updates
  add column if not exists text text,
  add column if not exists created_at timestamptz default now();

alter table public.applications
  add column if not exists user_id uuid references public.profiles(id) on delete cascade,
  add column if not exists opportunity_id uuid references public.opportunities(id) on delete cascade,
  add column if not exists cv_id uuid references public.cvs(id) on delete set null,
  add column if not exists created_at timestamptz default now();

alter table public.enrollments
  add column if not exists user_id uuid references public.profiles(id) on delete cascade,
  add column if not exists batch_id uuid references public.batches(id) on delete cascade,
  add column if not exists progress integer default 0,
  add column if not exists created_at timestamptz default now();

alter table public.certificates
  add column if not exists user_id uuid references public.profiles(id) on delete cascade,
  add column if not exists batch_id uuid references public.batches(id) on delete cascade,
  add column if not exists title text,
  add column if not exists issued_on date default current_date,
  add column if not exists created_at timestamptz default now();

-- These indexes support the dashboard's common filters and joins.
create index if not exists cvs_user_id_idx on public.cvs(user_id);
create index if not exists applications_user_id_idx on public.applications(user_id);
create index if not exists applications_opportunity_id_idx on public.applications(opportunity_id);
create index if not exists enrollments_user_id_idx on public.enrollments(user_id);
create index if not exists enrollments_batch_id_idx on public.enrollments(batch_id);
create index if not exists certificates_user_id_idx on public.certificates(user_id);
create index if not exists certificates_batch_id_idx on public.certificates(batch_id);

-- ---------------------------------------------------------------------------
-- 2. Security helper functions
-- ---------------------------------------------------------------------------

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.profiles p
    where p.id = (select auth.uid())
      and p.role = 'admin'
      and p.status = 'active'
  );
$$;

create or replace function public.my_status()
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select p.status
  from public.profiles p
  where p.id = (select auth.uid())
  limit 1;
$$;

-- Automatically create a student profile after Supabase Auth signup.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, name, college, course, phone, email, role, status)
  values (
    new.id,
    new.raw_user_meta_data ->> 'name',
    new.raw_user_meta_data ->> 'college',
    new.raw_user_meta_data ->> 'course',
    new.raw_user_meta_data ->> 'phone',
    new.email,
    'student',
    'active'
  )
  on conflict (id) do update
    set email = excluded.email;

  return new;
end;
$$;

drop trigger if exists on_signup on auth.users;
create trigger on_signup
after insert on auth.users
for each row execute function public.handle_new_user();

-- Prevent a user from editing their own role/status via the browser.
-- Admin status changes are still allowed through the existing admin UI.
create or replace function public.protect_profile_fields()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if (select auth.uid()) is not null
     and not public.is_admin()
     and (
       new.role is distinct from old.role
       or new.status is distinct from old.status
     ) then
    raise exception 'You cannot change your role or account status';
  end if;

  if old.status = 'banned'
     and new.status is distinct from 'banned' then
    raise exception 'Banned accounts cannot be reactivated through this operation';
  end if;

  return new;
end;
$$;

drop trigger if exists protect_profile_fields on public.profiles;
create trigger protect_profile_fields
before update on public.profiles
for each row execute function public.protect_profile_fields();

-- ---------------------------------------------------------------------------
-- 3. Enable RLS
-- ---------------------------------------------------------------------------

alter table public.profiles enable row level security;
alter table public.cvs enable row level security;
alter table public.opportunities enable row level security;
alter table public.batches enable row level security;
alter table public.updates enable row level security;
alter table public.applications enable row level security;
alter table public.enrollments enable row level security;
alter table public.certificates enable row level security;

-- Remove policies from the previous SkillZea SQL so this script can be rerun.
drop policy if exists p1 on public.profiles;
drop policy if exists p2 on public.profiles;
drop policy if exists p3 on public.profiles;

drop policy if exists c1 on public.cvs;
drop policy if exists c2 on public.cvs;
drop policy if exists c3 on public.cvs;
drop policy if exists c4 on public.cvs;

drop policy if exists o1 on public.opportunities;
drop policy if exists o2 on public.opportunities;

drop policy if exists b1 on public.batches;
drop policy if exists b2 on public.batches;

drop policy if exists u1 on public.updates;
drop policy if exists u2 on public.updates;

drop policy if exists a1 on public.applications;
drop policy if exists a2 on public.applications;

drop policy if exists e1 on public.enrollments;
drop policy if exists e2 on public.enrollments;
drop policy if exists ce1 on public.certificates;
drop policy if exists ce2 on public.certificates;

-- Also drop this script's policy names so rerunning the file is safe.
drop policy if exists profiles_select_own_or_admin on public.profiles;
drop policy if exists profiles_admin_update on public.profiles;
drop policy if exists cvs_select_owner_or_admin on public.cvs;
drop policy if exists cvs_insert_owner_active on public.cvs;
drop policy if exists cvs_update_owner_active on public.cvs;
drop policy if exists cvs_delete_owner on public.cvs;
drop policy if exists opportunities_read_authenticated on public.opportunities;
drop policy if exists opportunities_admin_all on public.opportunities;
drop policy if exists batches_read_authenticated on public.batches;
drop policy if exists batches_admin_all on public.batches;
drop policy if exists updates_read_authenticated on public.updates;
drop policy if exists updates_admin_all on public.updates;
drop policy if exists applications_select_owner_or_admin on public.applications;
drop policy if exists applications_insert_owner_active on public.applications;
drop policy if exists enrollments_select_owner_or_admin on public.enrollments;
drop policy if exists enrollments_admin_all on public.enrollments;
drop policy if exists certificates_select_owner_or_admin on public.certificates;
drop policy if exists certificates_admin_all on public.certificates;

-- Profiles: a student can read only their own profile; active admins can read all.
create policy profiles_select_own_or_admin
on public.profiles for select
to authenticated
using (id = (select auth.uid()) or (select public.is_admin()));

-- Only active admins can update profiles (the supplied HTML uses this to block/ban).
create policy profiles_admin_update
on public.profiles for update
to authenticated
using ((select public.is_admin()))
with check ((select public.is_admin()));

-- CV metadata: owner and admin can read; owner can insert/update/delete their own CV.
create policy cvs_select_owner_or_admin
on public.cvs for select
to authenticated
using (
  (user_id = (select auth.uid()) and (select public.my_status()) = 'active')
  or (select public.is_admin())
);

create policy cvs_insert_owner_active
on public.cvs for insert
to authenticated
with check (
  user_id = (select auth.uid())
  and (select public.my_status()) = 'active'
);

create policy cvs_update_owner_active
on public.cvs for update
to authenticated
using (
  user_id = (select auth.uid())
  and (select public.my_status()) = 'active'
)
with check (
  user_id = (select auth.uid())
  and (select public.my_status()) = 'active'
);

create policy cvs_delete_owner
on public.cvs for delete
to authenticated
using (
  user_id = (select auth.uid())
  and (select public.my_status()) = 'active'
);

-- Opportunities, batches and updates are shown to signed-in students.
create policy opportunities_read_authenticated
on public.opportunities for select
to authenticated
using ((select public.my_status()) = 'active' or (select public.is_admin()));

create policy opportunities_admin_all
on public.opportunities for all
to authenticated
using ((select public.is_admin()))
with check ((select public.is_admin()));

create policy batches_read_authenticated
on public.batches for select
to authenticated
using ((select public.my_status()) = 'active' or (select public.is_admin()));

create policy batches_admin_all
on public.batches for all
to authenticated
using ((select public.is_admin()))
with check ((select public.is_admin()));

create policy updates_read_authenticated
on public.updates for select
to authenticated
using ((select public.my_status()) = 'active' or (select public.is_admin()));

create policy updates_admin_all
on public.updates for all
to authenticated
using ((select public.is_admin()))
with check ((select public.is_admin()));

-- Applications: students can see their own; admins can see all.
create policy applications_select_owner_or_admin
on public.applications for select
to authenticated
using (
  (user_id = (select auth.uid()) and (select public.my_status()) = 'active')
  or (select public.is_admin())
);

create policy applications_insert_owner_active
on public.applications for insert
to authenticated
with check (
  user_id = (select auth.uid())
  and (select public.my_status()) = 'active'
  and (
    cv_id is null
    or exists (
      select 1
      from public.cvs c
      where c.id = applications.cv_id
        and c.user_id = (select auth.uid())
    )
  )
);

-- Enrollment records: students read their own; admins manage all records.
create policy enrollments_select_owner_or_admin
on public.enrollments for select
to authenticated
using (
  (user_id = (select auth.uid()) and (select public.my_status()) = 'active')
  or (select public.is_admin())
);

create policy enrollments_admin_all
on public.enrollments for all
to authenticated
using ((select public.is_admin()))
with check ((select public.is_admin()));

-- Certificates: students read their own; admins issue/manage them.
create policy certificates_select_owner_or_admin
on public.certificates for select
to authenticated
using (
  (user_id = (select auth.uid()) and (select public.my_status()) = 'active')
  or (select public.is_admin())
);

create policy certificates_admin_all
on public.certificates for all
to authenticated
using ((select public.is_admin()))
with check ((select public.is_admin()));

-- ---------------------------------------------------------------------------
-- 4. Storage buckets and policies
-- ---------------------------------------------------------------------------

insert into storage.buckets (id, name, public)
values
  ('cvs', 'cvs', false),
  ('public', 'public', true)
on conflict (id) do update
set public = excluded.public;

drop policy if exists s1 on storage.objects;
drop policy if exists s2 on storage.objects;
drop policy if exists s3 on storage.objects;
drop policy if exists s4 on storage.objects;

drop policy if exists skillzea_cvs_upload_own_active on storage.objects;
drop policy if exists skillzea_cvs_read_owner_or_admin on storage.objects;
drop policy if exists skillzea_cvs_delete_owner on storage.objects;
drop policy if exists skillzea_public_upload_admin on storage.objects;
drop policy if exists skillzea_public_read on storage.objects;

-- The HTML stores CVs at: <auth-user-uuid>/<timestamp>_<filename>
create policy skillzea_cvs_upload_own_active
on storage.objects for insert
to authenticated
with check (
  bucket_id = 'cvs'
  and (storage.foldername(name))[1] = (select auth.uid())::text
  and (select public.my_status()) = 'active'
);

create policy skillzea_cvs_read_owner_or_admin
on storage.objects for select
to authenticated
using (
  bucket_id = 'cvs'
  and (
    (
      (storage.foldername(name))[1] = (select auth.uid())::text
      and (select public.my_status()) = 'active'
    )
    or (select public.is_admin())
  )
);

create policy skillzea_cvs_delete_owner
on storage.objects for delete
to authenticated
using (
  bucket_id = 'cvs'
  and (storage.foldername(name))[1] = (select auth.uid())::text
);

-- The frontend uploads company logos and mentor CVs to the public bucket.
create policy skillzea_public_upload_admin
on storage.objects for insert
to authenticated
with check (
  bucket_id = 'public'
  and (select public.is_admin())
);

-- Public bucket files are fetched through getPublicUrl() in the frontend.
create policy skillzea_public_read
on storage.objects for select
to public
using (bucket_id = 'public');

-- ---------------------------------------------------------------------------
-- 5. Grants used by the Supabase JS client
-- ---------------------------------------------------------------------------

grant usage on schema public to anon, authenticated;
grant select on public.opportunities, public.batches, public.updates to authenticated;
grant select, insert, update, delete on
  public.cvs, public.applications, public.enrollments, public.certificates
  to authenticated;
grant select, update on public.profiles to authenticated;
grant insert, update, delete on
  public.opportunities, public.batches, public.updates
  to authenticated;

grant execute on function public.is_admin() to authenticated;
grant execute on function public.my_status() to authenticated;

commit;

-- ---------------------------------------------------------------------------
-- 6. One-time admin setup
-- ---------------------------------------------------------------------------
-- First create your account through the SkillZea website signup form.
-- Then run this separately in SQL Editor, replacing the email address:
--
-- update public.profiles
-- set role = 'admin', status = 'active'
-- where email = 'YOUR_LOGIN_EMAIL@example.com';
--
-- Do not put this admin-promotion statement in your public HTML.
--
-- NOTE: The supplied HTML currently allows admins to issue certificates at
-- any enrollment progress value. This schema preserves that existing workflow.
-- Add a completion threshold only after the frontend's certificate workflow
-- is updated to match it.
