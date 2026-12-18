-- Rollback-only tests; synthetic batches, no real payment or student edits.
begin;
do $$
declare a uuid; b uuid; admin_id uuid; paid uuid; empty_batch uuid; enrolled uuid; legacy uuid;
begin
 select id into a from public.profiles where role='student' and status='active' order by id limit 1;
 select id into b from public.profiles where role='student' and status='active' and id<>a order by id limit 1;
 select id into admin_id from public.profiles where role='admin' and status='active' limit 1;
 if a is null or b is null or admin_id is null then raise exception 'Missing test roles'; end if;
 insert into public.batches(course_name,registration_fee,merchant_upi) values('Archive synthetic paid',12.34,'skillzea.test@upi') returning id into paid;
 insert into public.batches(course_name,registration_fee) values('Archive synthetic empty',0) returning id into empty_batch;
 insert into public.batches(course_name,registration_fee) values('Archive synthetic enrolled',0) returning id into enrolled;
 insert into public.batches(course_name,registration_fee,archived_at) values('Archive synthetic legacy',0,now()) returning id into legacy;
 insert into public.enrollments(user_id,batch_id) values(a,enrolled);
 perform set_config('test.a',a::text,true); perform set_config('test.b',b::text,true);
 perform set_config('test.admin',admin_id::text,true); perform set_config('test.paid',paid::text,true);
 perform set_config('test.empty',empty_batch::text,true); perform set_config('test.enrolled',enrolled::text,true);
 perform set_config('test.legacy',legacy::text,true);
end $$;
set local role authenticated;
select set_config('request.jwt.claim.sub',current_setting('test.a'),true);
do $$
declare o public.batch_payment_orders;
begin
 select * into o from public.prepare_batch_payment(current_setting('test.paid')::uuid);
 if o.id is null then raise exception 'Active order failed'; end if;
 perform set_config('test.order',o.id::text,true);
 begin perform public.delete_empty_batch(current_setting('test.empty')::uuid); raise exception 'Student delete accepted'; exception when insufficient_privilege then null; end;
 update public.batches set archived_at=now() where id=current_setting('test.paid')::uuid;
 if found then raise exception 'Student could archive'; end if;
end $$;
select set_config('request.jwt.claim.sub',current_setting('test.admin'),true);
do $$
begin
 update public.batches set archived_at=now() where id in (current_setting('test.paid')::uuid,current_setting('test.enrolled')::uuid);
 if not public.delete_empty_batch(current_setting('test.empty')::uuid) then raise exception 'Empty deletion failed'; end if;
 begin perform public.delete_empty_batch(current_setting('test.paid')::uuid); raise exception 'Order deletion allowed'; exception when foreign_key_violation then null; end;
 begin delete from public.batches where id=current_setting('test.enrolled')::uuid; raise exception 'Direct cascade allowed'; exception when foreign_key_violation then null; end;
end $$;
select set_config('request.jwt.claim.sub',current_setting('test.b'),true);
do $$
begin
 if exists(select 1 from public.batches where id in(current_setting('test.paid')::uuid,current_setting('test.enrolled')::uuid,current_setting('test.legacy')::uuid)) then raise exception 'Archived listing visible to unrelated student'; end if;
 begin perform public.prepare_batch_payment(current_setting('test.paid')::uuid); raise exception 'New archived order accepted'; exception when raise_exception then if sqlerrm <> 'Registration unavailable or batch archived' then raise; end if; end;
 begin insert into public.batch_payment_orders(batch_id,amount,merchant_upi) values(current_setting('test.paid')::uuid,12.34,'skillzea.test@upi'); raise exception 'Direct archived order accepted'; exception when insufficient_privilege then null; end;
 begin insert into public.batch_registrations(batch_id,amount) values(current_setting('test.legacy')::uuid,0); raise exception 'Legacy archived registration accepted'; exception when insufficient_privilege then null; end;
end $$;
select set_config('request.jwt.claim.sub',current_setting('test.a'),true);
do $$
declare o public.batch_payment_orders; r public.batch_registrations;
begin
 if not exists(select 1 from public.batches where id=current_setting('test.enrolled')::uuid) then raise exception 'Enrolled student lost archived batch'; end if;
 select * into o from public.prepare_batch_payment(current_setting('test.paid')::uuid);
 if o.id is distinct from current_setting('test.order')::uuid then raise exception 'Existing archived order not recovered'; end if;
 select * into r from public.submit_batch_payment(o.id,'AZTEST'||upper(replace(gen_random_uuid()::text,'-','')));
 if r.status<>'pending' then raise exception 'Archived order could not submit'; end if;
 perform set_config('test.registration',r.id::text,true);
end $$;
select set_config('request.jwt.claim.sub',current_setting('test.admin'),true);
do $$
begin
 perform public.review_batch_registration(current_setting('test.registration')::uuid,true);
 if not exists(select 1 from public.enrollments where batch_id=current_setting('test.paid')::uuid and user_id=current_setting('test.a')::uuid) then raise exception 'Archived payment approval did not enroll'; end if;
 update public.batches set archived_at=null where id=current_setting('test.legacy')::uuid;
end $$;
select set_config('request.jwt.claim.sub',current_setting('test.b'),true);
do $$
begin
 if not exists(select 1 from public.batches where id=current_setting('test.legacy')::uuid and archived_at is null) then raise exception 'Restored course not visible'; end if;
 perform public.prepare_batch_payment(current_setting('test.legacy')::uuid);
end $$;
reset role;
rollback;
select 'Archive, restore, safe delete, blocked student access, existing order recovery and approval all passed' as result;
