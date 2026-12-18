-- Safe reversible batch lifecycle. No existing batch or payment is modified.
alter table public.batches add column archived_at timestamptz;

-- The original payment and registration FKs are already RESTRICT. Protect
-- the other linked records too, including classroom content and certificates.
alter table public.enrollments drop constraint enrollments_batch_id_fkey,
  add constraint enrollments_batch_id_fkey foreign key (batch_id) references public.batches(id) on delete restrict;
alter table public.certificates drop constraint certificates_batch_id_fkey,
  add constraint certificates_batch_id_fkey foreign key (batch_id) references public.batches(id) on delete restrict;
alter table public.classroom_lessons drop constraint classroom_lessons_batch_id_fkey,
  add constraint classroom_lessons_batch_id_fkey foreign key (batch_id) references public.batches(id) on delete restrict;
alter table public.classroom_assignments drop constraint classroom_assignments_batch_id_fkey,
  add constraint classroom_assignments_batch_id_fkey foreign key (batch_id) references public.batches(id) on delete restrict;

-- Avoid recursive RLS between batch visibility and the payment-order INSERT
-- policy. The private helper checks only the current caller's own records.
create schema if not exists skillzea_internal;
revoke all on schema skillzea_internal from public, anon;
grant usage on schema skillzea_internal to authenticated;
create function skillzea_internal.can_read_archived_batch(p_batch_id uuid)
returns boolean language sql stable security definer set search_path = ''
as $$
  select auth.uid() is not null and (
    exists(select 1 from public.enrollments e where e.batch_id=p_batch_id and e.user_id=auth.uid())
    or exists(select 1 from public.certificates c where c.batch_id=p_batch_id and c.user_id=auth.uid())
    or exists(select 1 from public.batch_payment_orders o where o.batch_id=p_batch_id and o.user_id=auth.uid())
    or exists(select 1 from public.batch_registrations r where r.batch_id=p_batch_id and r.user_id=auth.uid())
  );
$$;
revoke all on function skillzea_internal.can_read_archived_batch(uuid) from public, anon;
grant execute on function skillzea_internal.can_read_archived_batch(uuid) to authenticated;

alter policy batches_read_authenticated on public.batches using (
  (select public.is_admin()) or (
    (select public.my_status())='active' and (
      archived_at is null or classroom_mentor=(select auth.uid())
      or skillzea_internal.can_read_archived_batch(id)
    )
  )
);

-- Existing in-flight orders may still be recovered and submitted after
-- archiving. No new order or old-style registration may be created.
create policy payment_order_active_batch on public.batch_payment_orders
  as restrictive for insert to authenticated
  with check (exists(select 1 from public.batches b where b.id=batch_id and b.archived_at is null));
create policy registration_active_batch_or_order on public.batch_registrations
  as restrictive for insert to authenticated
  with check (payment_order_id is not null or exists(
    select 1 from public.batches b where b.id=batch_id and b.archived_at is null
  ));

-- Existing orders are selected before the INSERT in prepare_batch_payment.
-- Enforce the archived flag in the new-order branch, with a helpful error.
create or replace function public.prepare_batch_payment(p_batch_id uuid)
returns setof public.batch_payment_orders language plpgsql security invoker set search_path = ''
as $$
begin
  if auth.uid() is null or public.my_status() is distinct from 'active' then
    raise exception 'Active account required' using errcode='42501';
  end if;
  return query select o.* from public.batch_payment_orders o where o.user_id=auth.uid() and o.batch_id=p_batch_id;
  if found then return; end if;
  insert into public.batch_payment_orders(batch_id,amount,merchant_upi)
  select b.id,b.registration_fee,case when b.registration_fee>0 then b.merchant_upi else null end
  from public.batches b
  where b.id=p_batch_id and b.archived_at is null and b.registration_fee is not null
    and (b.registration_fee=0 or b.merchant_upi is not null)
  on conflict(user_id,batch_id) do nothing;
  return query select o.* from public.batch_payment_orders o where o.user_id=auth.uid() and o.batch_id=p_batch_id;
  if not found then raise exception 'Registration unavailable or batch archived'; end if;
end;
$$;

-- Keep permanent deletion atomic and race-safe through the RESTRICT FKs.
create function public.delete_empty_batch(p_batch_id uuid)
returns boolean language plpgsql security invoker set search_path = ''
as $$
begin
  if not public.is_admin() then
    raise exception 'Administrator access required' using errcode='42501';
  end if;
  delete from public.batches where id=p_batch_id;
  return found;
exception when foreign_key_violation then
  raise exception 'This batch has linked records. Archive it instead to retain registrations, payments, enrollments, certificates and classroom content.' using errcode='23503';
end;
$$;
revoke all on function public.delete_empty_batch(uuid) from public, anon;
grant execute on function public.delete_empty_batch(uuid) to authenticated;
-- Public promotional assets only, entirely separate from private student CVs.
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values ('skillzea-media','skillzea-media',true,1048576,array['image/jpeg','image/png','image/webp']);

create table public.site_flyers (
 id uuid primary key default gen_random_uuid(),
 title text not null check (length(trim(title)) between 1 and 120),
 alt_text text not null check (length(trim(alt_text)) between 1 and 240),
 image_path text not null unique check (image_path ~ '^flyers/[a-f0-9-]+[.](webp|jpg|png)$'),
 link_url text check (link_url is null or (length(link_url)<=1000 and link_url ~ '^https?://')),
 sort_order integer not null default 0 check (sort_order between 0 and 9999),
 published boolean not null default false,
 created_at timestamptz not null default now()
);
alter table public.site_flyers enable row level security;
revoke all on public.site_flyers from anon, authenticated;
grant select on public.site_flyers to anon, authenticated;
grant insert,update,delete on public.site_flyers to authenticated;
create policy flyer_read_published on public.site_flyers for select to anon, authenticated using (published);
create policy flyer_admin_manage on public.site_flyers for all to authenticated
 using ((select public.is_admin())) with check ((select public.is_admin()));
create index site_flyers_public_order on public.site_flyers(sort_order,created_at desc) where published;
alter table public.batches add column poster_path text
 check (poster_path is null or poster_path ~ '^posters/[a-f0-9-]+[.](webp|jpg|png)$');
alter table public.batches add column poster_alt text
 check (poster_alt is null or length(trim(poster_alt)) between 1 and 240);
alter table public.batches add constraint batch_poster_alt_required check (poster_path is null or poster_alt is not null);

-- No uploads or object enumeration for unauthenticated users. Public files
-- can be delivered via their public URL; only admins manage this bucket.
create policy media_admin_upload on storage.objects for insert to authenticated
 with check (bucket_id='skillzea-media' and (select public.is_admin())
 and name ~ '^(flyers|posters)/[a-f0-9-]+[.](webp|jpg|png)$');
create policy media_admin_list on storage.objects for select to authenticated
 using (bucket_id='skillzea-media' and (select public.is_admin()));
create policy media_admin_cleanup on storage.objects for delete to authenticated
 using (bucket_id='skillzea-media' and (select public.is_admin())
 and not exists(select 1 from public.site_flyers f where f.image_path=objects.name)
 and not exists(select 1 from public.batches b where b.poster_path=objects.name));

-- Return only explicitly published course previews (adding a poster opts in).
-- Do not grant anonymous access to batches, mentor CVs, UPI IDs or students.
grant usage on schema skillzea_internal to anon;
create function skillzea_internal.public_course_previews()
returns table(id uuid,course_name text,duration text,price text,registration_fee numeric,start_date date,poster_path text,poster_alt text)
language sql stable security definer set search_path=''
as $$
 select b.id,b.course_name,b.duration,b.price,b.registration_fee,b.start_date,b.poster_path,b.poster_alt
 from public.batches b where b.archived_at is null and b.poster_path is not null
 order by b.start_date asc nulls last,b.created_at desc,b.id limit 8;
$$;
revoke all on function skillzea_internal.public_course_previews() from public;
grant execute on function skillzea_internal.public_course_previews() to anon, authenticated;

create function public.public_course_previews()
returns table(id uuid,course_name text,duration text,price text,registration_fee numeric,start_date date,poster_path text,poster_alt text)
language sql stable security invoker set search_path=''
as $$ select * from skillzea_internal.public_course_previews() $$;
revoke all on function public.public_course_previews() from public;
grant execute on function public.public_course_previews() to anon, authenticated;
