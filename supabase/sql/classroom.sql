-- Apply once after the existing SkillZea schema.
begin;

alter table public.batches add column classroom_outline text;
alter table public.batches add column classroom_mentor uuid references public.profiles(id) on delete set null;
alter table public.certificates add column pdf_path text;

create table public.classroom_lessons (
  id uuid primary key default gen_random_uuid(),
  batch_id uuid not null references public.batches(id) on delete cascade,
  title text not null check (length(trim(title)) between 1 and 200),
  starts_at timestamptz not null,
  state text not null default 'scheduled' check (state in ('scheduled','live','ended'))
);
create unique index classroom_one_live on public.classroom_lessons(batch_id) where state = 'live';

create table public.classroom_assignments (
  id uuid primary key default gen_random_uuid(),
  batch_id uuid not null references public.batches(id) on delete cascade,
  title text not null check (length(trim(title)) between 1 and 200),
  instructions text not null,
  attachment_path text,
  unique (id,batch_id),
  check (attachment_path is null or attachment_path like batch_id::text || '/' || id::text || '/%')
);

create table public.classroom_submissions (
  assignment_id uuid not null,
  batch_id uuid not null,
  student_id uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  drive_url text check (drive_url ~ '^https://(drive|docs)\.google\.com/[^[:space:]]+$'),
  file_path text,
  submitted_at timestamptz not null default now(),
  primary key (assignment_id,student_id),
  foreign key (assignment_id,batch_id) references public.classroom_assignments(id,batch_id) on delete cascade,
  check ((drive_url is null) <> (file_path is null)),
  check (file_path is null or file_path like batch_id::text || '/' || assignment_id::text || '/' || student_id::text || '/%')
);

create table public.classroom_reviews (
  batch_id uuid not null,
  student_id uuid not null,
  mentor_id uuid not null default auth.uid(),
  approved boolean not null,
  feedback text not null check (length(trim(feedback)) > 0),
  primary key (batch_id,student_id),
  foreign key (student_id,batch_id) references public.enrollments(user_id,batch_id) on delete cascade
);

create function public.classroom_is_mentor(batch uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select public.my_status() = 'active' and exists (
    select 1 from public.batches where id = batch and classroom_mentor = auth.uid());
$$;
create function public.classroom_is_student(batch uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select public.my_status() = 'active' and exists (
    select 1 from public.enrollments where batch_id = batch and user_id = auth.uid());
$$;
create function public.classroom_can_manage(batch uuid) returns boolean
language sql stable set search_path = '' as $$
  select public.is_admin() or public.classroom_is_mentor(batch);
$$;
create function public.classroom_roster(batch uuid) returns table(student_id uuid, name text)
language sql stable security definer set search_path = '' as $$
  select e.user_id,p.name from public.enrollments e join public.profiles p on p.id=e.user_id
  where e.batch_id=batch and public.classroom_can_manage(batch) order by p.name,e.user_id;
$$;

alter table public.classroom_lessons enable row level security;
alter table public.classroom_assignments enable row level security;
alter table public.classroom_submissions enable row level security;
alter table public.classroom_reviews enable row level security;
revoke all on public.classroom_lessons, public.classroom_assignments, public.classroom_submissions, public.classroom_reviews from anon, authenticated;
grant select on public.classroom_lessons, public.classroom_assignments, public.classroom_submissions, public.classroom_reviews to authenticated;
grant insert (batch_id,title,starts_at) on public.classroom_lessons to authenticated;
grant insert on public.classroom_assignments, public.classroom_submissions, public.classroom_reviews to authenticated;
grant update on public.classroom_submissions, public.classroom_reviews to authenticated;
grant select, update on public.classroom_lessons to service_role;
revoke execute on function public.classroom_is_mentor(uuid), public.classroom_is_student(uuid), public.classroom_can_manage(uuid), public.classroom_roster(uuid) from public, anon;
grant execute on function public.classroom_is_mentor(uuid), public.classroom_is_student(uuid), public.classroom_can_manage(uuid), public.classroom_roster(uuid) to authenticated;

create policy classroom_lesson_read on public.classroom_lessons for select to authenticated
using (public.classroom_can_manage(batch_id) or public.classroom_is_student(batch_id));
create policy classroom_lesson_schedule on public.classroom_lessons for insert to authenticated
with check (public.classroom_can_manage(batch_id) and state = 'scheduled');
create policy classroom_assignment_read on public.classroom_assignments for select to authenticated
using (public.classroom_can_manage(batch_id) or public.classroom_is_student(batch_id));
create policy classroom_assignment_create on public.classroom_assignments for insert to authenticated
with check (public.classroom_can_manage(batch_id));
create policy classroom_submission_read on public.classroom_submissions for select to authenticated
using (public.classroom_can_manage(batch_id) or (student_id = auth.uid() and public.classroom_is_student(batch_id)));
create policy classroom_submission_create on public.classroom_submissions for insert to authenticated
with check (student_id = auth.uid() and public.classroom_is_student(batch_id));
create policy classroom_submission_edit on public.classroom_submissions for update to authenticated
using (student_id = auth.uid() and public.classroom_is_student(batch_id))
with check (student_id = auth.uid() and public.classroom_is_student(batch_id));
create policy classroom_review_read on public.classroom_reviews for select to authenticated
using (public.classroom_can_manage(batch_id));
create policy classroom_review_create on public.classroom_reviews for insert to authenticated
with check (mentor_id = auth.uid() and public.classroom_is_mentor(batch_id));
create policy classroom_review_edit on public.classroom_reviews for update to authenticated
using (public.classroom_is_mentor(batch_id))
with check (mentor_id = auth.uid() and public.classroom_is_mentor(batch_id));

insert into storage.buckets (id,name,public,file_size_limit,allowed_mime_types) values
 ('classroom-files','classroom-files',false,10485760,array['application/pdf','image/jpeg','image/png','image/webp']),
 ('classroom-certificates','classroom-certificates',false,10485760,array['application/pdf']);

create policy classroom_file_staff_upload on storage.objects for insert to authenticated
with check (bucket_id='classroom-files' and cardinality(storage.foldername(name))=2
and exists (select 1 from public.batches b where b.id::text=(storage.foldername(name))[1] and public.classroom_can_manage(b.id)));
create policy classroom_file_student_upload on storage.objects for insert to authenticated
with check (bucket_id='classroom-files' and cardinality(storage.foldername(name))=3
and (storage.foldername(name))[3]=auth.uid()::text
and exists (select 1 from public.classroom_assignments a
where a.batch_id::text=(storage.foldername(name))[1] and a.id::text=(storage.foldername(name))[2]
and public.classroom_is_student(a.batch_id)));
create policy classroom_file_read on storage.objects for select to authenticated
using (bucket_id='classroom-files' and (
 exists (select 1 from public.classroom_assignments a where a.attachment_path=storage.objects.name)
 or exists (select 1 from public.classroom_submissions s where s.file_path=storage.objects.name)
 or (owner_id=auth.uid()::text and public.my_status()='active')
));
create policy classroom_file_cleanup on storage.objects for delete to authenticated
using (bucket_id='classroom-files' and owner_id=auth.uid()::text and public.my_status()='active'
and not exists (select 1 from public.classroom_submissions s where s.file_path=storage.objects.name)
and not exists (select 1 from public.classroom_assignments a where a.attachment_path=storage.objects.name));

create policy classroom_cert_upload on storage.objects for insert to authenticated
with check (bucket_id='classroom-certificates' and public.is_admin());
create policy classroom_cert_read on storage.objects for select to authenticated
using (bucket_id='classroom-certificates' and (public.is_admin() or exists
 (select 1 from public.certificates c where c.pdf_path=storage.objects.name and c.user_id=auth.uid() and public.my_status()='active')));
create policy classroom_cert_cleanup on storage.objects for delete to authenticated
using (bucket_id='classroom-certificates' and public.is_admin()
and not exists (select 1 from public.certificates c where c.pdf_path=storage.objects.name));

create function public.classroom_check_certificate() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'UPDATE' then
    if new.user_id <> old.user_id or new.batch_id <> old.batch_id then
      raise exception 'The certificate recipient and course cannot be changed';
    end if;
  end if;
  if new.pdf_path is null or new.pdf_path not like new.batch_id::text || '/' || new.user_id::text || '/%'
     or not exists (select 1 from storage.objects o where o.bucket_id='classroom-certificates' and o.name=new.pdf_path) then
    raise exception 'Attach the final certificate PDF';
  end if;
  if tg_op = 'INSERT' then
    perform 1 from public.classroom_reviews r join public.batches b on b.id=r.batch_id
      where r.batch_id=new.batch_id and r.student_id=new.user_id
        and r.approved and b.classroom_mentor=r.mentor_id for share of r,b;
    if not found then raise exception 'The assigned mentor must approve this student first'; end if;
  end if;
  return new;
end;
$$;
revoke execute on function public.classroom_check_certificate() from public, anon, authenticated;
create trigger classroom_certificate_check before insert or update on public.certificates
for each row execute function public.classroom_check_certificate();

commit;
