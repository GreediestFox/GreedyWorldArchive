-- GM lock: a password in front of everything a GM can do.
--
-- A GM sets one GM password for their account. Each login (Supabase auth
-- session) then starts locked: while locked, is_campaign_gm() is false, so the
-- account reads and writes like a player everywhere (pages, the live table,
-- Realtime, storage). Typing the GM password unlocks the GM powers for that
-- login only, for 8 hours, or until "Lock now". Other devices stay locked.
-- Accounts without a GM password behave as before.
--
-- Forgot the GM password? In the Supabase SQL Editor:
--   delete from public.gm_passwords
--   where user_id = (select id from auth.users where email = 'you@example.com');

create extension if not exists pgcrypto with schema extensions;

-- The hash only (bcrypt). Nobody reads this table directly, not even its owner.
create table public.gm_passwords (
  user_id uuid primary key references auth.users (id) on delete cascade,
  password_hash text not null,
  failed_count int not null default 0,
  locked_until timestamptz,
  updated_at timestamptz not null default now()
);
alter table public.gm_passwords enable row level security;
revoke all on public.gm_passwords from anon, authenticated;

-- One row per unlocked login (the session_id claim of the auth token).
create table public.gm_unlocks (
  session_id uuid primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  expires_at timestamptz not null
);
create index gm_unlocks_user_idx on public.gm_unlocks (user_id);
alter table public.gm_unlocks enable row level security;
revoke all on public.gm_unlocks from anon, authenticated;

create function public.current_auth_session()
returns uuid
language sql
stable
set search_path = ''
as $$
  select nullif((select auth.jwt()) ->> 'session_id', '')::uuid;
$$;

-- True when this login may use GM powers: no GM password set, or unlocked.
create function public.gm_unlocked()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select not exists (select 1 from public.gm_passwords p where p.user_id = (select auth.uid()))
      or exists (
        select 1 from public.gm_unlocks u
        where u.session_id = (select public.current_auth_session())
          and u.user_id = (select auth.uid())
          and u.expires_at > now()
      );
$$;

-- Every GM rule in the database goes through this function, so the lock
-- applies to all of them at once.
create or replace function public.is_campaign_gm(cid uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.campaign_members m
    where m.campaign_id = cid and m.user_id = (select auth.uid()) and m.role = 'gm'
  ) and (select public.gm_unlocked());
$$;

-- What the app shows: is there a password, is this login unlocked, until when.
create function public.gm_lock_state()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'has_password', exists (select 1 from public.gm_passwords p where p.user_id = (select auth.uid())),
    'unlocked', (select public.gm_unlocked()),
    'expires_at', (
      select u.expires_at from public.gm_unlocks u
      where u.session_id = (select public.current_auth_session())
        and u.user_id = (select auth.uid()) and u.expires_at > now()
    ),
    'wait_until', (
      select p.locked_until from public.gm_passwords p
      where p.user_id = (select auth.uid()) and p.locked_until > now()
    )
  );
$$;

-- Unlock this login. Returns 'ok', 'wrong', 'wait' (too many tries) or 'none'.
create function public.unlock_gm(password text)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := (select auth.uid());
  sid uuid := (select public.current_auth_session());
  pw public.gm_passwords;
begin
  if uid is null or sid is null then
    raise exception 'Not signed in';
  end if;
  select * into pw from public.gm_passwords where user_id = uid for update;
  if not found then
    return 'none';
  end if;
  if pw.locked_until is not null and pw.locked_until > now() then
    return 'wait';
  end if;
  if pw.password_hash <> extensions.crypt(coalesce(password, ''), pw.password_hash) then
    -- Five wrong tries in a row pause unlocking for five minutes.
    update public.gm_passwords
      set failed_count = case when pw.failed_count + 1 >= 5 then 0 else pw.failed_count + 1 end,
          locked_until = case when pw.failed_count + 1 >= 5 then now() + interval '5 minutes' else null end
      where user_id = uid;
    return case when pw.failed_count + 1 >= 5 then 'wait' else 'wrong' end;
  end if;
  update public.gm_passwords set failed_count = 0, locked_until = null where user_id = uid;
  delete from public.gm_unlocks where user_id = uid and expires_at <= now();
  insert into public.gm_unlocks (session_id, user_id, expires_at)
    values (sid, uid, now() + interval '8 hours')
    on conflict (session_id) do update set user_id = excluded.user_id, expires_at = excluded.expires_at;
  return 'ok';
end;
$$;

-- Lock this login again.
create function public.lock_gm()
returns void
language sql
security definer
set search_path = ''
as $$
  delete from public.gm_unlocks
  where session_id = (select public.current_auth_session()) and user_id = (select auth.uid());
$$;

-- Set the GM password, or change it (the old one is needed to change it).
-- Setting it the first time also unlocks this login.
-- Returns 'ok', 'short', 'wrong' or 'wait'.
create function public.set_gm_password(new_password text, old_password text default null)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := (select auth.uid());
  sid uuid := (select public.current_auth_session());
  pw public.gm_passwords;
begin
  if uid is null or sid is null then
    raise exception 'Not signed in';
  end if;
  if char_length(coalesce(new_password, '')) < 4 then
    return 'short';
  end if;
  select * into pw from public.gm_passwords where user_id = uid for update;
  if found then
    if pw.locked_until is not null and pw.locked_until > now() then
      return 'wait';
    end if;
    if pw.password_hash <> extensions.crypt(coalesce(old_password, ''), pw.password_hash) then
      update public.gm_passwords
        set failed_count = case when pw.failed_count + 1 >= 5 then 0 else pw.failed_count + 1 end,
            locked_until = case when pw.failed_count + 1 >= 5 then now() + interval '5 minutes' else null end
        where user_id = uid;
      return 'wrong';
    end if;
    update public.gm_passwords
      set password_hash = extensions.crypt(new_password, extensions.gen_salt('bf')),
          failed_count = 0, locked_until = null, updated_at = now()
      where user_id = uid;
  else
    insert into public.gm_passwords (user_id, password_hash)
      values (uid, extensions.crypt(new_password, extensions.gen_salt('bf')));
  end if;
  -- A new or changed password ends every other unlocked login of this account.
  delete from public.gm_unlocks where user_id = uid and session_id <> sid;
  insert into public.gm_unlocks (session_id, user_id, expires_at)
    values (sid, uid, now() + interval '8 hours')
    on conflict (session_id) do update set user_id = excluded.user_id, expires_at = excluded.expires_at;
  return 'ok';
end;
$$;

revoke execute on function public.unlock_gm(text) from anon, public;
revoke execute on function public.lock_gm() from anon, public;
revoke execute on function public.set_gm_password(text, text) from anon, public;
revoke execute on function public.gm_lock_state() from anon, public;
grant execute on function public.unlock_gm(text) to authenticated;
grant execute on function public.lock_gm() to authenticated;
grant execute on function public.set_gm_password(text, text) to authenticated;
grant execute on function public.gm_lock_state() to authenticated;
