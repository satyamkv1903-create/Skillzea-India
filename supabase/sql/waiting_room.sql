begin;

create table public.classroom_waiting_rooms (
  lesson_id uuid primary key references public.classroom_lessons(id) on delete cascade,
  guest_url text not null check (
    length(guest_url) <= 2048
    and guest_url ~ '^https://([a-z0-9-]+\.)*hehllo\.com/[^[:space:]]+$'
  ),
  closes_at timestamptz
);

create table public.classroom_admission_codes (
  lesson_id uuid references public.classroom_lessons(id) on delete cascade,
  student_id uuid references public.profiles(id) on delete cascade,
  code text not null default upper(substr(replace(gen_random_uuid()::text,'-',''),1,12)),
  used boolean not null default false,
  primary key (lesson_id,student_id),
  unique (lesson_id,code)
);

alter table public.classroom_waiting_rooms enable row level security;
alter table public.classroom_admission_codes enable row level security;
revoke all on public.classroom_waiting_rooms, public.classroom_admission_codes from anon, authenticated;

create function public.classroom_waiting_room_set(lesson uuid, guest text default null, operation text default 'save')
returns void language plpgsql security definer set search_path = '' as $$
declare class public.classroom_lessons;
begin
  select * into class from public.classroom_lessons where id=lesson for update;
  if not found or public.classroom_can_manage(class.batch_id) is distinct from true then
    raise exception 'Teaching access is required';
  end if;
  if operation='save' and class.state='scheduled' then
    insert into public.classroom_waiting_rooms(lesson_id,guest_url) values (lesson,guest)
    on conflict (lesson_id) do update set guest_url=excluded.guest_url;
  elsif operation='open' and class.state='scheduled' then
    update public.classroom_lessons l set state='ended'
    from public.classroom_waiting_rooms r
    where l.id=r.lesson_id and l.batch_id=class.batch_id and l.state='live' and r.closes_at<=now();
    update public.classroom_waiting_rooms set closes_at=now()+interval '3 hours' where lesson_id=lesson;
    if not found then raise exception 'Save the scheduled Hehllo guest link first'; end if;
    update public.classroom_lessons set state='live' where id=lesson;
  elsif operation='end' and class.state='live' then
    update public.classroom_lessons set state='ended' where id=lesson;
  else
    raise exception 'This action is unavailable for the current lesson status';
  end if;
end;
$$;

create function public.classroom_waiting_room_staff(batch uuid)
returns table(lesson_id uuid, guest_url text, closes_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select r.lesson_id,r.guest_url,r.closes_at from public.classroom_waiting_rooms r
  join public.classroom_lessons l on l.id=r.lesson_id
  where l.batch_id=batch and public.classroom_can_manage(batch);
$$;

create function public.classroom_waiting_room_join(lesson uuid)
returns table(guest_url text, admission_code text, closes_at timestamptz)
language plpgsql security definer set search_path = '' as $$
declare class public.classroom_lessons; room public.classroom_waiting_rooms; student uuid := auth.uid();
begin
  select * into class from public.classroom_lessons where id=lesson for share;
  if not found or public.classroom_is_student(class.batch_id) is distinct from true then
    raise exception 'An active enrollment is required';
  end if;
  select * into room from public.classroom_waiting_rooms r where r.lesson_id=lesson;
  if not found or class.state<>'live' or room.closes_at is null or room.closes_at<=now() then
    raise exception 'The waiting room is closed';
  end if;
  insert into public.classroom_admission_codes(lesson_id,student_id) values (lesson,student)
    on conflict (lesson_id,student_id) do update set code=excluded.code, used=false
    where public.classroom_admission_codes.used;
  return query select room.guest_url, c.code, room.closes_at
  from public.classroom_admission_codes c where c.lesson_id=lesson and c.student_id=student;
end;
$$;

create function public.classroom_waiting_room_roster(lesson uuid)
returns table(student_id uuid, name text, admission_code text)
language sql stable security definer set search_path = '' as $$
  select p.id,p.name,c.code from public.classroom_lessons l
  join public.classroom_admission_codes c on c.lesson_id=l.id
  join public.enrollments e on e.batch_id=l.batch_id and e.user_id=c.student_id
  join public.profiles p on p.id=c.student_id and p.status='active'
  join public.classroom_waiting_rooms r on r.lesson_id=l.id
  where l.id=lesson and l.state='live' and r.closes_at>now() and not c.used and public.classroom_can_manage(l.batch_id)
  order by p.name,p.id;
$$;

create function public.classroom_waiting_room_check_in(lesson uuid, entry_code text)
returns void language plpgsql security definer set search_path = '' as $$
declare class public.classroom_lessons;
begin
  select * into class from public.classroom_lessons where id=lesson for share;
  if not found or public.classroom_can_manage(class.batch_id) is distinct from true then
    raise exception 'Teaching access is required';
  end if;
  update public.classroom_admission_codes c set used=true
  from public.classroom_waiting_rooms r, public.enrollments e, public.profiles p
  where c.lesson_id=lesson and r.lesson_id=lesson and c.code=entry_code and not c.used
    and class.state='live' and r.closes_at>now()
    and e.batch_id=class.batch_id and e.user_id=c.student_id
    and p.id=c.student_id and p.status='active';
  if not found then raise exception 'Code is already used or no longer valid. Refresh the admission list.'; end if;
end;
$$;

revoke execute on function public.classroom_waiting_room_set(uuid,text,text),
  public.classroom_waiting_room_staff(uuid), public.classroom_waiting_room_join(uuid),
  public.classroom_waiting_room_roster(uuid), public.classroom_waiting_room_check_in(uuid,text) from public, anon, authenticated;
grant execute on function public.classroom_waiting_room_set(uuid,text,text),
  public.classroom_waiting_room_staff(uuid), public.classroom_waiting_room_join(uuid),
  public.classroom_waiting_room_roster(uuid), public.classroom_waiting_room_check_in(uuid,text) to authenticated;

commit;
