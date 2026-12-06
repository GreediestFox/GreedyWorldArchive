-- GreedyWorldArchive: GM side, observers and session notes.
-- Run after 0007_bestiary.sql (Supabase SQL editor, or `supabase db push`).
--
--   observer        a third campaign role, for the GM's tablet: reads
--                   everything a GM can read, changes nothing
--   campaign_secrets  the observer code, which only GMs can see
--   session_notes   the GM's own notes, read by observers too
--   set_member_role GMs change a member's role (never the last GM)

-- ---------------------------------------------------------------------------
-- The observer role
-- ---------------------------------------------------------------------------
alter table public.campaign_members drop constraint if exists campaign_members_role_check;
alter table public.campaign_members
  add constraint campaign_members_role_check check (role in ('gm', 'player', 'observer'));

create function public.is_campaign_observer(cid uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.campaign_members m
    where m.campaign_id = cid and m.user_id = (select auth.uid()) and m.role = 'observer'
  );
$$;

-- ---------------------------------------------------------------------------
-- The observer code lives in its own table: players can read the campaigns
-- row (and its invite code), but must never see the observer code.
-- ---------------------------------------------------------------------------
create table public.campaign_secrets (
  campaign_id uuid primary key references public.campaigns on delete cascade,
  observer_code text not null unique
    default 'obs-' || substr(replace(gen_random_uuid()::text, '-', ''), 1, 12)
);

alter table public.campaign_secrets enable row level security;

create policy "gm sees the observer code" on public.campaign_secrets
  for select to authenticated
  using (public.is_campaign_gm(campaign_id));
create policy "gm changes the observer code" on public.campaign_secrets
  for update to authenticated
  using (public.is_campaign_gm(campaign_id)) with check (public.is_campaign_gm(campaign_id));

insert into public.campaign_secrets (campaign_id)
select id from public.campaigns
on conflict do nothing;

create function public.handle_new_campaign_secrets()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.campaign_secrets (campaign_id) values (new.id) on conflict do nothing;
  return new;
end;
$$;

create trigger on_campaign_created_secrets
  after insert on public.campaigns
  for each row execute function public.handle_new_campaign_secrets();

-- Join with the player invite code, or as an observer with the observer
-- code. Someone already in the campaign keeps their role.
create or replace function public.join_campaign(code text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  cid uuid;
  new_role text := 'player';
begin
  if (select auth.uid()) is null then
    raise exception 'Not signed in';
  end if;

  select id into cid from public.campaigns where invite_code = trim(code);
  if cid is null then
    select campaign_id into cid from public.campaign_secrets where observer_code = trim(code);
    new_role := 'observer';
  end if;
  if cid is null then
    raise exception 'No campaign has that invite code';
  end if;

  insert into public.campaign_members (campaign_id, user_id, role)
  values (cid, (select auth.uid()), new_role)
  on conflict do nothing;

  return cid;
end;
$$;

revoke execute on function public.join_campaign(text) from anon, public;
grant execute on function public.join_campaign(text) to authenticated;

-- GMs change a member's role. A campaign always keeps at least one GM.
create function public.set_member_role(cid uuid, member uuid, new_role text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.is_campaign_gm(cid) then
    raise exception 'Only the GM can change roles';
  end if;
  if new_role not in ('gm', 'player', 'observer') then
    raise exception 'Unknown role';
  end if;
  if new_role <> 'gm' and not exists (
    select 1 from public.campaign_members
    where campaign_id = cid and role = 'gm' and user_id <> member
  ) then
    raise exception 'The campaign needs at least one GM';
  end if;
  update public.campaign_members set role = new_role
  where campaign_id = cid and user_id = member;
end;
$$;

revoke execute on function public.set_member_role(uuid, uuid, text) from anon, public;
grant execute on function public.set_member_role(uuid, uuid, text) to authenticated;

-- The last GM can't leave or be removed either.
create function public.keep_one_gm()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  -- When the whole campaign is deleted it is already gone here, so this passes.
  if old.role = 'gm'
     and exists (select 1 from public.campaigns c where c.id = old.campaign_id)
     and not exists (
       select 1 from public.campaign_members
       where campaign_id = old.campaign_id and role = 'gm' and user_id <> old.user_id
     ) then
    raise exception 'The campaign needs at least one GM';
  end if;
  return old;
end;
$$;

create trigger on_member_removed
  before delete on public.campaign_members
  for each row execute function public.keep_one_gm();

-- ---------------------------------------------------------------------------
-- Observers read what the GM reads
-- ---------------------------------------------------------------------------
create policy "observer sees all files" on public.files
  for select to authenticated
  using (public.is_campaign_observer(campaign_id));
create policy "observer sees all lore" on public.lore_entries
  for select to authenticated
  using (public.is_campaign_observer(campaign_id));
create policy "observer sees all creatures" on public.creatures
  for select to authenticated
  using (public.is_campaign_observer(campaign_id));
create policy "observer reads whispers" on public.chat_messages
  for select to authenticated
  using (public.is_campaign_observer(campaign_id));
create policy "observer reads bestiary files" on storage.objects
  for select to authenticated
  using (
    bucket_id = 'campaign-files'
    and (storage.foldername(name))[2] = 'bestiary'
    and public.is_campaign_observer(((storage.foldername(name))[1])::uuid)
  );

-- Tokens on hidden maps follow the file rule, so observers count as GMs here.
create or replace function public.can_see_file(fid uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.files f
    where f.id = fid
      and (public.is_campaign_gm(f.campaign_id)
           or public.is_campaign_observer(f.campaign_id)
           or (public.is_campaign_member(f.campaign_id)
               and (f.visible_to_players or f.uploaded_by = (select auth.uid()))))
  ) or public.is_live_file(fid);
$$;

-- ---------------------------------------------------------------------------
-- Observers change nothing. A trigger, not a policy, so it also stops
-- roll_dice() and the other SECURITY DEFINER functions.
-- ---------------------------------------------------------------------------
create function public.block_observer_writes()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  cid uuid := case when tg_op = 'DELETE' then old.campaign_id else new.campaign_id end;
begin
  if public.is_campaign_observer(cid) then
    raise exception 'Observers can look, not change things';
  end if;
  return case when tg_op = 'DELETE' then old else new end;
end;
$$;

create trigger observer_read_only before insert or update or delete on public.files
  for each row execute function public.block_observer_writes();
create trigger observer_read_only before insert or update or delete on public.lore_entries
  for each row execute function public.block_observer_writes();
create trigger observer_read_only before insert or update or delete on public.characters
  for each row execute function public.block_observer_writes();
create trigger observer_read_only before insert or update or delete on public.tokens
  for each row execute function public.block_observer_writes();
create trigger observer_read_only before insert or update or delete on public.chat_messages
  for each row execute function public.block_observer_writes();
create trigger observer_read_only before insert or update or delete on public.live_sessions
  for each row execute function public.block_observer_writes();
create trigger observer_read_only before insert or update or delete on public.creatures
  for each row execute function public.block_observer_writes();

-- No uploads into the campaign folder either.
create function public.observer_owns_folder(object_name text)
returns boolean
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  cid uuid;
begin
  begin
    cid := ((storage.foldername(object_name))[1])::uuid;
  exception when others then
    return false;
  end;
  return public.is_campaign_observer(cid);
end;
$$;

create policy "observers upload nothing" on storage.objects
  as restrictive
  for insert to authenticated
  with check (bucket_id <> 'campaign-files' or not public.observer_owns_folder(name));
create policy "observers replace nothing" on storage.objects
  as restrictive
  for update to authenticated
  using (bucket_id <> 'campaign-files' or not public.observer_owns_folder(name));

-- ---------------------------------------------------------------------------
-- Session notes: the GM's own notes, read by observers too
-- ---------------------------------------------------------------------------
create table public.session_notes (
  id uuid primary key default gen_random_uuid(),
  campaign_id uuid not null references public.campaigns on delete cascade,
  title text not null check (char_length(title) between 1 and 200),
  body text not null default '',
  session_date date,
  created_by uuid not null default auth.uid() references auth.users on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index session_notes_campaign_idx on public.session_notes (campaign_id, session_date desc nulls last);

alter table public.session_notes enable row level security;

create policy "gm and observer read notes" on public.session_notes
  for select to authenticated
  using (public.is_campaign_gm(campaign_id) or public.is_campaign_observer(campaign_id));
create policy "gm writes notes" on public.session_notes
  for insert to authenticated
  with check (public.is_campaign_gm(campaign_id) and created_by = (select auth.uid()));
create policy "gm edits notes" on public.session_notes
  for update to authenticated
  using (public.is_campaign_gm(campaign_id)) with check (public.is_campaign_gm(campaign_id));
create policy "gm deletes notes" on public.session_notes
  for delete to authenticated
  using (public.is_campaign_gm(campaign_id));

notify pgrst, 'reload schema';
