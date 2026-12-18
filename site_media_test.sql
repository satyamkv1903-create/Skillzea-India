begin;
do $$ declare a uuid; s uuid; b uuid; b2 uuid; f uuid; f2 uuid;
begin
 select id into a from public.profiles where role='admin' and status='active' limit 1;
 select id into s from public.profiles where role='student' and status='active' limit 1;
 if a is null or s is null then raise exception 'Test roles unavailable'; end if;
 insert into public.batches(course_name,registration_fee,poster_path,poster_alt) values('Synthetic poster course',0,'posters/aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa.webp','Synthetic course poster') returning id into b;
 insert into public.batches(course_name,registration_fee,poster_path,poster_alt,archived_at) values('Synthetic archived poster',0,'posters/bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb.webp','Synthetic archived poster',now()) returning id into b2;
 perform set_config('media.test.admin',a::text,true);perform set_config('media.test.student',s::text,true);
 perform set_config('media.test.batch',b::text,true);perform set_config('media.test.archived',b2::text,true);
end $$;
set local role authenticated;
select set_config('request.jwt.claim.sub',current_setting('media.test.admin'),true);
do $$ declare f uuid; f2 uuid;
begin
 insert into public.site_flyers(title,alt_text,image_path,published) values('Synthetic published flyer','Synthetic banner','flyers/aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa.webp',true) returning id into f;
 insert into public.site_flyers(title,alt_text,image_path,published) values('Synthetic hidden flyer','Synthetic hidden banner','flyers/bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb.webp',false) returning id into f2;
 perform set_config('media.test.flyer',f::text,true);perform set_config('media.test.hidden',f2::text,true);
 update public.site_flyers set sort_order=2 where id=f;
 if not found then raise exception 'Admin cannot manage flyer';end if;
end $$;
select set_config('request.jwt.claim.sub',current_setting('media.test.student'),true);
do $$ begin
 if exists(select 1 from public.site_flyers where id=current_setting('media.test.hidden')::uuid) then raise exception 'Hidden flyer exposed';end if;
 begin insert into public.site_flyers(title,alt_text,image_path) values('Not allowed','Not allowed','flyers/cccccccc-cccc-cccc-cccc-cccccccccccc.webp');raise exception 'Student upload accepted';exception when insufficient_privilege then null;end;
 update public.batches set poster_alt='Unauthorized' where id=current_setting('media.test.batch')::uuid;
 if found then raise exception 'Student poster update accepted';end if;
end $$;
reset role;
set local role anon;
select set_config('request.jwt.claim.sub','',true);
do $$ begin
 if not exists(select 1 from public.site_flyers where id=current_setting('media.test.flyer')::uuid) then raise exception 'Published flyer missing';end if;
 if exists(select 1 from public.site_flyers where id=current_setting('media.test.hidden')::uuid) then raise exception 'Hidden flyer leaked';end if;
 if not exists(select 1 from public.public_course_previews() where id=current_setting('media.test.batch')::uuid) then raise exception 'Published poster missing';end if;
 if exists(select 1 from public.public_course_previews() where id=current_setting('media.test.archived')::uuid) then raise exception 'Archived course exposed';end if;
 if exists(select 1 from public.batches where id=current_setting('media.test.batch')::uuid) then raise exception 'Anon base batch exposed';end if;
end $$;
reset role;
rollback;
select 'Admin flyer editing, public published flyers/posters, hidden/archived filtering and unauthorized editing protections passed' result;
