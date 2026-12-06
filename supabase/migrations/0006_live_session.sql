-- GreedyWorldArchive: the live session screen ("the table").
-- Run after 0005_character_sheets.sql (Supabase SQL editor, or `supabase db push`).
--
--   live_sessions   what the GM is showing right now, the GM's view of it
--                   (centre and zoom) and the map's grid
--   tokens          markers on a map: characters, monsters, anything
--   chat_messages   table chat and dice rolls (rolled here, in the database,
--                   so nobody can fake a natural 20)
--
-- Showing something live lets every member see it while it is on the table,
-- even if it is still "GM only" in the library. It does not change the
-- file's own visibility: when the GM shows something else, it is hidden again.

-- ---------------------------------------------------------------------------
-- Grid settings live with the map, so they come back when it is shown again.
-- {"size": cell size in image pixels, "ox": x offset, "oy": y offset, "feet": feet per cell}
-- ---------------------------------------------------------------------------
alter table public.files add column if not exists grid jsonb;

-- ---------------------------------------------------------------------------
-- What is on the table
-- ---------------------------------------------------------------------------
create table public.live_sessions (
  campaign_id uuid primary key references public.campaigns on delete cascade,
  file_id uuid references public.files on delete set null,
  lore_entry_id uuid references public.lore_entries on delete set null,
  -- {"x": 0..1, "y": 0..1, "zoom": 0.5..10}: centre of the GM's view as a
  -- fraction of the image, zoom relative to "fit to screen". Null = fit.
  view jsonb,
  grid jsonb,
  updated_by uuid default auth.uid() references auth.users on delete set null,
  updated_at timestamptz not null default now(),
  constraint live_sessions_one_thing check (file_id is null or lore_entry_id is null)
);

alter table public.live_sessions enable row level security;

create policy "members see the live table" on public.live_sessions
  for select to authenticated
  using (public.is_campaign_member(campaign_id));
create policy "gm starts the live table" on public.live_sessions
  for insert to authenticated
  with check (public.is_campaign_gm(campaign_id));
create policy "gm changes the live table" on public.live_sessions
  for update to authenticated
  using (public.is_campaign_gm(campaign_id)) with check (public.is_campaign_gm(campaign_id));
create policy "gm ends the live table" on public.live_sessions
  for delete to authenticated
  using (public.is_campaign_gm(campaign_id));

-- Checks the shown file or entry belongs to the campaign, loads a map's saved
-- grid when it goes on the table, and saves grid changes back to the map.
create function public.check_live_session()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.file_id is not null and not exists (
    select 1 from public.files f where f.id = new.file_id and f.campaign_id = new.campaign_id
  ) then
    raise exception 'That file is not in this campaign';
  end if;
  if new.lore_entry_id is not null and not exists (
    select 1 from public.lore_entries l where l.id = new.lore_entry_id and l.campaign_id = new.campaign_id
  ) then
    raise exception 'That lore entry is not in this campaign';
  end if;

  if tg_op = 'INSERT' or new.file_id is distinct from old.file_id then
    new.grid := (select f.grid from public.files f where f.id = new.file_id);
  elsif new.grid is distinct from old.grid and new.file_id is not null then
    update public.files set grid = new.grid where id = new.file_id;
  end if;

  new.updated_at := now();
  new.updated_by := (select auth.uid());
  return new;
end;
$$;

create trigger on_live_session_write
  before insert or update on public.live_sessions
  for each row execute function public.check_live_session();

-- What is on the table, for any member: the shown file's or entry's details,
-- read past the "GM only" rule. Null when nothing is shown.
create function public.live_content(cid uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select case
    when not public.is_campaign_member(cid) then null
    when s.file_id is not null then (
      select jsonb_build_object(
        'type', 'file', 'id', f.id, 'kind', f.kind, 'title', f.title,
        'description', f.description, 'mime_type', f.mime_type,
        'storage_path', f.storage_path, 'size_bytes', f.size_bytes)
      from public.files f where f.id = s.file_id)
    when s.lore_entry_id is not null then (
      select jsonb_build_object('type', 'lore', 'id', l.id, 'title', l.title, 'body', l.body)
      from public.lore_entries l where l.id = s.lore_entry_id)
  end
  from public.live_sessions s
  where s.campaign_id = cid;
$$;

revoke execute on function public.live_content(uuid) from anon, public;
grant execute on function public.live_content(uuid) to authenticated;

-- True when the file is on the table of a campaign you are in.
create function public.is_live_file(fid uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.live_sessions s
    where s.file_id = fid and public.is_campaign_member(s.campaign_id)
  );
$$;

-- True when you may see the file: GM, shared with players, your own upload,
-- or on the table right now.
create function public.can_see_file(fid uuid)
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
           or (public.is_campaign_member(f.campaign_id)
               and (f.visible_to_players or f.uploaded_by = (select auth.uid()))))
  ) or public.is_live_file(fid);
$$;

create function public.is_live_object(object_name text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.files f
    where f.storage_path = object_name and public.is_live_file(f.id)
  );
$$;

create policy "read the file shown live" on storage.objects
  for select to authenticated
  using (bucket_id = 'campaign-files' and public.is_live_object(name));

-- ---------------------------------------------------------------------------
-- Tokens on a map
-- ---------------------------------------------------------------------------
create table public.tokens (
  id uuid primary key default gen_random_uuid(),
  campaign_id uuid not null references public.campaigns on delete cascade,
  file_id uuid not null references public.files on delete cascade,
  character_id uuid references public.characters on delete cascade,
  -- The player who may move it besides the GM; null = only the GM.
  owner_id uuid references auth.users on delete set null,
  label text not null default '' check (char_length(label) <= 40),
  color text not null default '#b3162a' check (color ~ '^#[0-9a-fA-F]{6}$'),
  x real not null default 0.5 check (x between 0 and 1),
  y real not null default 0.5 check (y between 0 and 1),
  size real not null default 1 check (size between 0.25 and 10), -- in grid cells
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index tokens_map_idx on public.tokens (campaign_id, file_id);

alter table public.tokens enable row level security;

create policy "see tokens on maps you can see" on public.tokens
  for select to authenticated
  using (public.is_campaign_member(campaign_id) and public.can_see_file(file_id));
create policy "gm places any token, players their own" on public.tokens
  for insert to authenticated
  with check (
    public.is_campaign_gm(campaign_id)
    or (public.is_campaign_member(campaign_id) and owner_id = (select auth.uid())
        and public.can_see_file(file_id))
  );
create policy "gm or owner moves token" on public.tokens
  for update to authenticated
  using (public.is_campaign_gm(campaign_id) or owner_id = (select auth.uid()))
  with check (public.is_campaign_gm(campaign_id) or owner_id = (select auth.uid()));
create policy "gm or owner removes token" on public.tokens
  for delete to authenticated
  using (public.is_campaign_gm(campaign_id) or owner_id = (select auth.uid()));

create function public.check_token()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not exists (select 1 from public.files f where f.id = new.file_id and f.campaign_id = new.campaign_id) then
    raise exception 'That map is not in this campaign';
  end if;
  if new.character_id is not null and not exists (
    select 1 from public.characters c where c.id = new.character_id and c.campaign_id = new.campaign_id
  ) then
    raise exception 'That character is not in this campaign';
  end if;
  new.updated_at := now();
  return new;
end;
$$;

create trigger on_token_write
  before insert or update on public.tokens
  for each row execute function public.check_token();

-- ---------------------------------------------------------------------------
-- Chat and dice
-- ---------------------------------------------------------------------------
create table public.chat_messages (
  id uuid primary key default gen_random_uuid(),
  campaign_id uuid not null references public.campaigns on delete cascade,
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  body text not null default '' check (char_length(body) <= 2000),
  -- {"formula": "1d20+3", "parts": [...], "total": 17} for a dice roll.
  roll jsonb,
  to_gm boolean not null default false, -- whisper: only GMs and the sender see it
  created_at timestamptz not null default now()
);
create index chat_messages_campaign_idx on public.chat_messages (campaign_id, created_at desc);

alter table public.chat_messages enable row level security;

create policy "members read the chat, whispers only gm and sender" on public.chat_messages
  for select to authenticated
  using (
    public.is_campaign_member(campaign_id)
    and (not to_gm or user_id = (select auth.uid()) or public.is_campaign_gm(campaign_id))
  );
-- Plain messages only; rolls go through roll_dice() below.
create policy "members write" on public.chat_messages
  for insert to authenticated
  with check (public.is_campaign_member(campaign_id) and user_id = (select auth.uid()) and roll is null);
create policy "gm or author deletes" on public.chat_messages
  for delete to authenticated
  using (user_id = (select auth.uid()) or public.is_campaign_gm(campaign_id));

-- Rolls dice such as "1d20+5", "2d6+1d4-1", "2d20kh1" (advantage) or
-- "2d20kl1" (disadvantage), posts the result to the chat and returns it.
create function public.roll_dice(cid uuid, formula text, label text default '', to_gm boolean default false)
returns public.chat_messages
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  f text := lower(regexp_replace(coalesce(formula, ''), '\s+', '', 'g'));
  m text[];
  sgn int;
  n int;
  sides int;
  keep text;
  keepn int;
  rolls int[];
  value int;
  total int := 0;
  parts jsonb := '[]'::jsonb;
  msg public.chat_messages;
begin
  if not public.is_campaign_member(cid) then
    raise exception 'You are not in this campaign';
  end if;
  if f = '' or char_length(f) > 80
     or f !~ '^[+-]?(\d*d\d+(k[hl]\d*)?|\d+)([+-](\d*d\d+(k[hl]\d*)?|\d+))*$' then
    raise exception 'Try a roll like 1d20+3, 2d6 or 2d20kh1';
  end if;

  for m in select regexp_matches(f, '([+-]?)(\d*d\d+(?:k[hl]\d*)?|\d+)', 'g') loop
    sgn := case when m[1] = '-' then -1 else 1 end;
    if position('d' in m[2]) = 0 then
      value := m[2]::int;
      parts := parts || jsonb_build_object('term', m[1] || m[2], 'value', sgn * value);
    else
      n := coalesce(nullif(split_part(m[2], 'd', 1), ''), '1')::int;
      sides := (regexp_match(m[2], 'd(\d+)'))[1]::int;
      keep := (regexp_match(m[2], 'k([hl])'))[1];
      keepn := coalesce(nullif((regexp_match(m[2], 'k[hl](\d*)'))[1], ''), '1')::int;
      if n < 1 or n > 100 or sides < 2 or sides > 1000 then
        raise exception 'Between 1 and 100 dice, with 2 to 1000 sides';
      end if;
      select array_agg(1 + floor(random() * sides)::int) into rolls from generate_series(1, n);
      if keep is null then
        select sum(r) into value from unnest(rolls) r;
      else
        select sum(r) into value from (
          select r from unnest(rolls) r
          order by case when keep = 'h' then -r else r end
          limit keepn
        ) k;
      end if;
      parts := parts || jsonb_build_object(
        'term', m[1] || m[2], 'sides', sides, 'rolls', to_jsonb(rolls),
        'keep', keep, 'value', sgn * value);
    end if;
    total := total + sgn * value;
  end loop;

  insert into public.chat_messages (campaign_id, user_id, body, roll, to_gm)
  values (cid, (select auth.uid()), left(coalesce(label, ''), 200),
          jsonb_build_object('formula', f, 'parts', parts, 'total', total), coalesce(to_gm, false))
  returning * into msg;
  return msg;
end;
$$;

revoke execute on function public.roll_dice(uuid, text, text, boolean) from anon, public;
grant execute on function public.roll_dice(uuid, text, text, boolean) to authenticated;

-- ---------------------------------------------------------------------------
-- Realtime: send row changes to the browsers at the table. Realtime checks
-- each subscriber's select policy before sending a change.
-- ---------------------------------------------------------------------------
alter publication supabase_realtime add table public.live_sessions;
alter publication supabase_realtime add table public.tokens;
alter publication supabase_realtime add table public.chat_messages;
alter publication supabase_realtime add table public.characters;

notify pgrst, 'reload schema';
