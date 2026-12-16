-- Replace the existing trigger function; keep role/status authorization and all existing RLS policies.
-- Existing banned accounts remain restricted until an administrator explicitly restores access.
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

  if new.status = 'banned'
     and new.status is distinct from old.status then
    raise exception 'Permanent bans are disabled; use a reversible block';
  end if;

  return new;
end;
$$;

-- The live database has a second legacy trigger on profiles.
create or replace function public.keep_ban()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
 if new.status = 'banned' and new.status is distinct from old.status then
  raise exception 'Permanent bans are disabled; use a reversible block';
 end if;
 return new;
end;
$$;
