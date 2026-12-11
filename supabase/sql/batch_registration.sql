alter table public.batches
  add column registration_fee numeric(10,2) check (registration_fee >= 0),
  add column merchant_upi text check (merchant_upi ~ '^[A-Za-z0-9._-]{2,100}@[A-Za-z0-9.-]{2,60}$'),
  add constraint batch_paid_registration_upi check (
    registration_fee is null or registration_fee = 0 or merchant_upi is not null
  );

create table public.batch_registrations (
  id uuid primary key default gen_random_uuid(),
  batch_id uuid not null references public.batches(id) on delete restrict,
  user_id uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  amount numeric(10,2) not null check (amount >= 0),
  payment_reference text unique,
  status text not null default 'pending' check (status in ('pending','approved','declined')),
  created_at timestamptz not null default now(),
  unique (user_id, batch_id),
  check ((amount = 0 and payment_reference is null) or
    (amount > 0 and payment_reference is not null and payment_reference ~ '^[A-Z0-9]{6,40}$'))
);
create index batch_registrations_batch_id_idx on public.batch_registrations(batch_id);

alter table public.batch_registrations enable row level security;
revoke all on public.batch_registrations from public, anon, authenticated;
grant select on public.batch_registrations to authenticated;
grant insert (batch_id, amount, payment_reference) on public.batch_registrations to authenticated;
grant update (status) on public.batch_registrations to authenticated;

create policy registration_read on public.batch_registrations for select to authenticated
using (user_id = (select auth.uid()) or (select public.is_admin()));

create policy registration_submit on public.batch_registrations for insert to authenticated
with check (
  user_id = (select auth.uid()) and status = 'pending'
  and exists (select 1 from public.profiles p where p.id = user_id and coalesce(p.status, 'active') = 'active')
  and exists (select 1 from public.batches b where b.id = batch_id and b.registration_fee = amount
    and (amount = 0 or b.merchant_upi is not null))
  and not exists (select 1 from public.enrollments e where e.user_id = batch_registrations.user_id and e.batch_id = batch_registrations.batch_id)
);

create policy registration_review on public.batch_registrations for update to authenticated
using ((select public.is_admin()) and status = 'pending')
with check ((select public.is_admin()) and status in ('approved','declined'));

create function public.review_batch_registration(registration_id uuid, approve boolean)
returns void language plpgsql security invoker set search_path = '' as $$
declare
  registration public.batch_registrations;
begin
  if not public.is_admin() or approve is null then
    raise exception 'Administrator access required';
  end if;

  update public.batch_registrations
     set status = case when approve then 'approved' else 'declined' end
   where id = registration_id and status = 'pending'
   returning * into registration;
  if not found then
    raise exception 'This registration has already been reviewed or is unavailable';
  end if;

  if approve then
    if not exists (select 1 from public.profiles p where p.id = registration.user_id and coalesce(p.status, 'active') = 'active') then
      raise exception 'The applicant account is inactive';
    end if;
    insert into public.enrollments (user_id, batch_id)
    values (registration.user_id, registration.batch_id)
    on conflict (user_id, batch_id) do nothing;
  end if;
end;
$$;
revoke all on function public.review_batch_registration(uuid, boolean) from public, anon;
grant execute on function public.review_batch_registration(uuid, boolean) to authenticated;
