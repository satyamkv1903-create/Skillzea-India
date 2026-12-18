-- Transaction-only smoke test. Run as database owner; no payment is made.
-- The two synthetic batches, orders, registrations and enrollment roll back.
begin;
do $$
declare a uuid; b uuid; administrator uuid; first_batch uuid; second_batch uuid; free_batch uuid;
begin
 select id into a from public.profiles where role='student' and status='active' order by id limit 1;
 select id into b from public.profiles where role='student' and status='active' and id<>a order by id limit 1;
 select id into administrator from public.profiles where role='admin' and status='active' limit 1;
 if a is null or b is null or administrator is null then raise exception 'Test needs two active students and an admin'; end if;
 insert into public.batches(course_name,registration_fee,merchant_upi) values('Temporary payment smoke test A',12.34,'skillzea.test@upi') returning id into first_batch;
 insert into public.batches(course_name,registration_fee,merchant_upi) values('Temporary payment smoke test B',45.67,'skillzea.test@upi') returning id into second_batch;
 insert into public.batches(course_name,registration_fee) values('Temporary free registration smoke test',0) returning id into free_batch;
 perform set_config('skillzea.test.a',a::text,true);
 perform set_config('skillzea.test.b',b::text,true);
 perform set_config('skillzea.test.admin',administrator::text,true);
 perform set_config('skillzea.test.batch1',first_batch::text,true);
 perform set_config('skillzea.test.batch2',second_batch::text,true);
 perform set_config('skillzea.test.free',free_batch::text,true);
 perform set_config('skillzea.test.ref','SZTEST'||upper(replace(gen_random_uuid()::text,'-','')),true);
end $$;
set local role authenticated;
select set_config('request.jwt.claim.sub',current_setting('skillzea.test.a'),true);
do $$
declare
 o public.batch_payment_orders; repeated public.batch_payment_orders; second_order public.batch_payment_orders;
 free_order public.batch_payment_orders; reg public.batch_registrations; again public.batch_registrations;
 ref text:=current_setting('skillzea.test.ref');
begin
 select * into o from public.prepare_batch_payment(current_setting('skillzea.test.batch1')::uuid);
 if o.id is null or o.amount<>12.34 or o.merchant_upi<>'skillzea.test@upi' then raise exception 'Wrong server order details'; end if;
 select * into repeated from public.prepare_batch_payment(o.batch_id);
 if repeated.id<>o.id then raise exception 'Resume created duplicate order'; end if;
 begin
   insert into public.batch_payment_orders(batch_id,amount,merchant_upi)
   values(current_setting('skillzea.test.batch2')::uuid,1,'wrong@upi');
   raise exception 'Tampered order accepted';
 exception when insufficient_privilege then null; end;
 begin
   perform public.submit_batch_payment(o.id,'BAD');
   raise exception 'Invalid reference accepted';
 exception when invalid_parameter_value then null; end;
 select * into reg from public.submit_batch_payment(o.id,lower(ref));
 if reg.status<>'pending' or reg.amount<>o.amount or reg.payment_reference<>ref or reg.payment_order_id<>o.id then
  raise exception 'Invalid pending registration';
 end if;
 select * into again from public.submit_batch_payment(o.id,ref);
 if again.id<>reg.id then raise exception 'Retry created duplicate registration'; end if;
 if exists(select 1 from public.enrollments where user_id=auth.uid() and batch_id=o.batch_id) then raise exception 'Unverified payment enrolled student'; end if;
 update public.batch_registrations set status='approved' where id=reg.id;
 if found then raise exception 'Student could approve payment'; end if;
 select * into second_order from public.prepare_batch_payment(current_setting('skillzea.test.batch2')::uuid);
 begin
  perform public.submit_batch_payment(second_order.id,ref);
  raise exception 'Reused payment reference accepted';
 exception when unique_violation then null; end;
 select * into free_order from public.prepare_batch_payment(current_setting('skillzea.test.free')::uuid);
 if free_order.amount<>0 or free_order.merchant_upi is not null then raise exception 'Invalid free order'; end if;
 select * into again from public.submit_batch_payment(free_order.id,null);
 if again.status<>'pending' or again.amount<>0 or again.payment_reference is not null then raise exception 'Free registration failed'; end if;
 perform set_config('skillzea.test.order',o.id::text,true);
 perform set_config('skillzea.test.reg',reg.id::text,true);
end $$;
select set_config('request.jwt.claim.sub',current_setting('skillzea.test.b'),true);
do $$
begin
 if exists(select 1 from public.batch_payment_orders where id=current_setting('skillzea.test.order')::uuid) then raise exception 'Other student can read order'; end if;
 if exists(select 1 from public.batch_registrations where id=current_setting('skillzea.test.reg')::uuid) then raise exception 'Other student can read registration'; end if;
 begin
  perform public.submit_batch_payment(current_setting('skillzea.test.order')::uuid,current_setting('skillzea.test.ref'));
  raise exception 'Other student can submit order';
 exception when insufficient_privilege then null; end;
end $$;
select set_config('request.jwt.claim.sub',current_setting('skillzea.test.admin'),true);
do $$
begin
 perform public.review_batch_registration(current_setting('skillzea.test.reg')::uuid,true);
 if not exists(select 1 from public.batch_registrations where id=current_setting('skillzea.test.reg')::uuid and status='approved') then raise exception 'Admin approval failed'; end if;
 if not exists(select 1 from public.enrollments where user_id=current_setting('skillzea.test.a')::uuid and batch_id=current_setting('skillzea.test.batch1')::uuid) then raise exception 'Verified enrollment failed'; end if;
end $$;
reset role;
do $$
begin
 if has_function_privilege('anon','public.prepare_batch_payment(uuid)','EXECUTE')
 or has_function_privilege('anon','public.submit_batch_payment(uuid,text)','EXECUTE') then raise exception 'Anonymous execution exposed'; end if;
end $$;
rollback;
select 'Payment order, resume, amount tampering, reference retry/reuse, free registration, cross-user isolation, admin approval, and anonymous access tests passed; all test data rolled back' as result;
