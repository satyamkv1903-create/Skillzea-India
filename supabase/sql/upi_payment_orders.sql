-- SkillZea direct UPI checkout (no PSP): create a durable, immutable order.
-- A transaction reference is a claim, NOT proof. Only the existing administrator
-- review function may enroll a paid student after checking their bank statement.
begin;

create table public.batch_payment_orders (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  batch_id uuid not null references public.batches(id) on delete restrict,
  amount numeric(10,2) not null check (amount >= 0),
  merchant_upi text,
  created_at timestamptz not null default now(),
  unique(user_id,batch_id),
  check ((amount = 0 and merchant_upi is null) or
    (amount > 0 and merchant_upi is not null and merchant_upi ~ '^[A-Za-z0-9._-]{2,100}@[A-Za-z0-9.-]{2,60}$'))
);
create index batch_payment_orders_batch_idx on public.batch_payment_orders(batch_id);
alter table public.batch_payment_orders enable row level security;
revoke all on public.batch_payment_orders from public, anon, authenticated;
grant select on public.batch_payment_orders to authenticated;
grant insert (batch_id,amount,merchant_upi) on public.batch_payment_orders to authenticated;
create policy payment_order_read on public.batch_payment_orders for select to authenticated
using ((user_id = (select auth.uid()) and (select public.my_status()) = 'active') or (select public.is_admin()));
create policy payment_order_create on public.batch_payment_orders for insert to authenticated
with check (
  user_id = (select auth.uid()) and (select public.my_status()) = 'active'
  and exists (
    select 1 from public.batches b where b.id = batch_payment_orders.batch_id
    and b.registration_fee = batch_payment_orders.amount
    and batch_payment_orders.merchant_upi is not distinct from
      case when b.registration_fee > 0 then b.merchant_upi else null end
  )
  and not exists (select 1 from public.enrollments e where e.user_id = batch_payment_orders.user_id and e.batch_id = batch_payment_orders.batch_id)
  and not exists (select 1 from public.batch_registrations r where r.user_id = batch_payment_orders.user_id and r.batch_id = batch_payment_orders.batch_id)
);

alter table public.batch_registrations add column payment_order_id uuid unique references public.batch_payment_orders(id) on delete set null;
grant insert(payment_order_id) on public.batch_registrations to authenticated;
-- Preserve legacy clients during deployment; new clients bind to the immutable
-- order, including if the advertised fee/payee changes after a student pays.
alter policy registration_submit on public.batch_registrations with check (
  user_id = (select auth.uid()) and status = 'pending'
  and (select public.my_status()) = 'active'
  and (
    (payment_order_id is null and exists (
      select 1 from public.batches b where b.id = batch_registrations.batch_id
      and b.registration_fee = batch_registrations.amount and (batch_registrations.amount = 0 or b.merchant_upi is not null)
    ))
    or exists (
      select 1 from public.batch_payment_orders o where o.id = batch_registrations.payment_order_id
      and o.user_id = batch_registrations.user_id and o.batch_id = batch_registrations.batch_id and o.amount = batch_registrations.amount
    )
  )
  and not exists (select 1 from public.enrollments e where e.user_id = batch_registrations.user_id and e.batch_id = batch_registrations.batch_id)
);

create function public.prepare_batch_payment(p_batch_id uuid)
returns setof public.batch_payment_orders language plpgsql security invoker set search_path = '' as $$
begin
  if auth.uid() is null or public.my_status() is distinct from 'active' then
    raise exception 'Active account required' using errcode='42501';
  end if;
  -- Return existing orders first; this is safe on retries and after closing the app.
  return query select o.* from public.batch_payment_orders o where o.user_id = auth.uid() and o.batch_id = p_batch_id;
  if found then return; end if;
  insert into public.batch_payment_orders(batch_id,amount,merchant_upi)
  select b.id,b.registration_fee,case when b.registration_fee > 0 then b.merchant_upi else null end
  from public.batches b
  where b.id = p_batch_id and b.registration_fee is not null
    and (b.registration_fee=0 or b.merchant_upi is not null)
  on conflict(user_id,batch_id) do nothing;
  return query select o.* from public.batch_payment_orders o where o.user_id = auth.uid() and o.batch_id = p_batch_id;
  if not found then raise exception 'Registration unavailable'; end if;
end;
$$;
revoke all on function public.prepare_batch_payment(uuid) from public, anon;
grant execute on function public.prepare_batch_payment(uuid) to authenticated;

create function public.submit_batch_payment(p_order_id uuid,p_reference text)
returns setof public.batch_registrations language plpgsql security invoker set search_path = '' as $$
declare
  o public.batch_payment_orders;
  ref text := nullif(upper(trim(p_reference)), '');
begin
  if auth.uid() is null or public.my_status() is distinct from 'active' then
    raise exception 'Active account required' using errcode='42501';
  end if;
  select * into o from public.batch_payment_orders where id=p_order_id and user_id=auth.uid();
  if not found then raise exception 'Order unavailable' using errcode='42501'; end if;
  return query select r.* from public.batch_registrations r where r.user_id=auth.uid() and r.batch_id=o.batch_id;
  if found then return; end if;
  if (o.amount>0 and (ref is null or ref !~ '^[A-Z0-9]{6,40}$')) or (o.amount=0 and ref is not null) then
    raise exception 'Invalid transaction reference' using errcode='22023';
  end if;
  insert into public.batch_registrations(batch_id,amount,payment_reference,payment_order_id)
  values(o.batch_id,o.amount,ref,o.id)
  on conflict(user_id,batch_id) do nothing;
  return query select r.* from public.batch_registrations r where r.user_id=auth.uid() and r.batch_id=o.batch_id;
end;
$$;
revoke all on function public.submit_batch_payment(uuid,text) from public, anon;
grant execute on function public.submit_batch_payment(uuid,text) to authenticated;

-- Cover common account history/recent-list queries, and unindexed classroom FKs.
create index if not exists cvs_user_cursor_idx on public.cvs(user_id,id);
create index if not exists applications_user_cursor_idx on public.applications(user_id,id);
create index if not exists applications_created_idx on public.applications(created_at desc);
create index if not exists batch_registrations_created_idx on public.batch_registrations(created_at desc,id desc);
create index if not exists batches_classroom_mentor_idx on public.batches(classroom_mentor);
create index if not exists classroom_admission_codes_student_idx on public.classroom_admission_codes(student_id);
create index if not exists classroom_assignments_batch_idx on public.classroom_assignments(batch_id);
create index if not exists classroom_reviews_student_batch_idx on public.classroom_reviews(student_id,batch_id);
create index if not exists classroom_submissions_assignment_batch_idx on public.classroom_submissions(assignment_id,batch_id);
create index if not exists classroom_submissions_student_idx on public.classroom_submissions(student_id);
notify pgrst, 'reload schema';
commit;
