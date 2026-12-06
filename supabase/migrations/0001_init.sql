-- GreedyWorldArchive: first schema.
-- Run once in the Supabase SQL editor (or with `supabase db push`).
--
-- Model: a campaign has members (one or more GMs, any number of players).
-- GMs upload maps, battlemaps and lore and choose what players can see.
-- Players create and edit their own characters.

-- ---------------------------------------------------------------------------
-- Profiles (one row per signed-up user)
-- ---------------------------------------------------------------------------
create table public.profiles (
  id uuid primary key references auth.users on delete cascade,
  display_name text not null default '',
  created_at timestamptz not null default now()
);

create function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, display_name)
  values (
    new.id,
    coalesce(nullif(new.raw_user_meta_data ->> 'display_name', ''), split_part(new.email, '@', 1))
  );
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------------------------------------------------------------------------
-- Campaigns and membership
-- ---------------------------------------------------------------------------
create table public.campaigns (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 100),
  description text not null default '',
  invite_code text not null unique
    default substr(replace(gen_random_uuid()::text, '-', ''), 1, 10),
  created_by uuid not null default auth.uid() references auth.users on delete cascade,
  created_at timestamptz not null default now()
);

create table public.campaign_members (
  campaign_id uuid not null references public.campaigns on delete cascade,
  user_id uuid not null references auth.users on delete cascade,
  role text not null check (role in ('gm', 'player')),
  joined_at timestamptz not null default now(),
  primary key (campaign_id, user_id)
);
create index campaign_members_user_idx on public.campaign_members (user_id);

-- The creator of a campaign becomes its GM.
create function public.handle_new_campaign()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.campaign_members (campaign_id, user_id, role)
  values (new.id, new.created_by, 'gm');
  return new;
end;
$$;

create trigger on_campaign_created
  after insert on public.campaigns
  for each row execute function public.handle_new_campaign();

-- Helpers used by the policies below. SECURITY DEFINER so policies on
-- campaign_members don't recurse into themselves.
create function public.is_campaign_member(cid uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.campaign_members m
    where m.campaign_id = cid and m.user_id = (select auth.uid())
  );
$$;

create function public.is_campaign_gm(cid uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.campaign_members m
    where m.campaign_id = cid and m.user_id = (select auth.uid()) and m.role = 'gm'
  );
$$;

create function public.shares_campaign_with(other uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.campaign_members a
    join public.campaign_members b on a.campaign_id = b.campaign_id
    where a.user_id = (select auth.uid()) and b.user_id = other
  );
$$;

-- Join a campaign with its invite code. Returns the campaign id.
create function public.join_campaign(code text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  cid uuid;
begin
  if (select auth.uid()) is null then
    raise exception 'Not signed in';
  end if;

  select id into cid from public.campaigns where invite_code = trim(code);
  if cid is null then
    raise exception 'No campaign has that invite code';
  end if;

  insert into public.campaign_members (campaign_id, user_id, role)
  values (cid, (select auth.uid()), 'player')
  on conflict do nothing;

  return cid;
end;
$$;

revoke execute on function public.join_campaign(text) from anon, public;
grant execute on function public.join_campaign(text) to authenticated;

-- ---------------------------------------------------------------------------
-- Files (maps, battlemaps, lore documents, handouts) stored in Supabase Storage
-- ---------------------------------------------------------------------------
create table public.files (
  id uuid primary key default gen_random_uuid(),
  campaign_id uuid not null references public.campaigns on delete cascade,
  kind text not null check (kind in ('region_map', 'battlemap', 'lore', 'handout', 'other')),
  title text not null check (char_length(title) between 1 and 200),
  storage_path text not null unique,
  mime_type text not null default '',
  size_bytes bigint not null default 0,
  visible_to_players boolean not null default false,
  uploaded_by uuid not null default auth.uid() references auth.users on delete cascade,
  created_at timestamptz not null default now()
);
create index files_campaign_idx on public.files (campaign_id, kind);

-- ---------------------------------------------------------------------------
-- Lore entries written in the site
-- ---------------------------------------------------------------------------
create table public.lore_entries (
  id uuid primary key default gen_random_uuid(),
  campaign_id uuid not null references public.campaigns on delete cascade,
  title text not null check (char_length(title) between 1 and 200),
  body text not null default '',
  visible_to_players boolean not null default false,
  created_by uuid not null default auth.uid() references auth.users on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index lore_entries_campaign_idx on public.lore_entries (campaign_id);

-- ---------------------------------------------------------------------------
-- Characters
-- ---------------------------------------------------------------------------
create table public.characters (
  id uuid primary key default gen_random_uuid(),
  campaign_id uuid not null references public.campaigns on delete cascade,
  owner_id uuid not null default auth.uid() references auth.users on delete cascade,
  name text not null check (char_length(name) between 1 and 100),
  ancestry text not null default '',
  class_name text not null default '',
  level int not null default 1 check (level between 1 and 20),
  hp_current int not null default 10,
  hp_max int not null default 10,
  armor_class int not null default 10,
  abilities jsonb not null default
    '{"str":10,"dex":10,"con":10,"int":10,"wis":10,"cha":10}'::jsonb,
  notes text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index characters_campaign_idx on public.characters (campaign_id);

-- ---------------------------------------------------------------------------
-- Row Level Security
-- ---------------------------------------------------------------------------
alter table public.profiles enable row level security;
alter table public.campaigns enable row level security;
alter table public.campaign_members enable row level security;
alter table public.files enable row level security;
alter table public.lore_entries enable row level security;
alter table public.characters enable row level security;

-- profiles
create policy "see own and fellow members' profiles" on public.profiles
  for select to authenticated
  using (id = (select auth.uid()) or public.shares_campaign_with(id));
create policy "edit own profile" on public.profiles
  for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));

-- campaigns (created_by check lets INSERT ... RETURNING see the new row
-- before the membership trigger has run)
create policy "members see campaign" on public.campaigns
  for select to authenticated
  using (created_by = (select auth.uid()) or public.is_campaign_member(id));
create policy "anyone signed in creates a campaign" on public.campaigns
  for insert to authenticated
  with check (created_by = (select auth.uid()));
create policy "gm edits campaign" on public.campaigns
  for update to authenticated
  using (public.is_campaign_gm(id)) with check (public.is_campaign_gm(id));
create policy "gm deletes campaign" on public.campaigns
  for delete to authenticated
  using (public.is_campaign_gm(id));

-- campaign_members (rows are added by the triggers / join_campaign only)
create policy "members see members" on public.campaign_members
  for select to authenticated
  using (public.is_campaign_member(campaign_id));
create policy "leave, or gm removes" on public.campaign_members
  for delete to authenticated
  using (user_id = (select auth.uid()) or public.is_campaign_gm(campaign_id));

-- files
create policy "gm sees all, players see shared and own" on public.files
  for select to authenticated
  using (
    public.is_campaign_gm(campaign_id)
    or (public.is_campaign_member(campaign_id)
        and (visible_to_players or uploaded_by = (select auth.uid())))
  );
create policy "members upload" on public.files
  for insert to authenticated
  with check (public.is_campaign_member(campaign_id) and uploaded_by = (select auth.uid()));
create policy "gm or uploader edits" on public.files
  for update to authenticated
  using (public.is_campaign_gm(campaign_id) or uploaded_by = (select auth.uid()))
  with check (
    public.is_campaign_gm(campaign_id)
    or (uploaded_by = (select auth.uid()) and public.is_campaign_member(campaign_id))
  );
create policy "gm or uploader deletes" on public.files
  for delete to authenticated
  using (public.is_campaign_gm(campaign_id) or uploaded_by = (select auth.uid()));

-- lore_entries
create policy "gm sees all lore, players see shared" on public.lore_entries
  for select to authenticated
  using (
    public.is_campaign_gm(campaign_id)
    or (public.is_campaign_member(campaign_id) and visible_to_players)
  );
create policy "gm writes lore" on public.lore_entries
  for insert to authenticated
  with check (public.is_campaign_gm(campaign_id) and created_by = (select auth.uid()));
create policy "gm edits lore" on public.lore_entries
  for update to authenticated
  using (public.is_campaign_gm(campaign_id)) with check (public.is_campaign_gm(campaign_id));
create policy "gm deletes lore" on public.lore_entries
  for delete to authenticated
  using (public.is_campaign_gm(campaign_id));

-- characters
create policy "members see the party" on public.characters
  for select to authenticated
  using (public.is_campaign_member(campaign_id));
create policy "members create own characters" on public.characters
  for insert to authenticated
  with check (public.is_campaign_member(campaign_id) and owner_id = (select auth.uid()));
create policy "owner or gm edits character" on public.characters
  for update to authenticated
  using (owner_id = (select auth.uid()) or public.is_campaign_gm(campaign_id))
  with check (
    public.is_campaign_gm(campaign_id)
    or (owner_id = (select auth.uid()) and public.is_campaign_member(campaign_id))
  );
create policy "owner or gm deletes character" on public.characters
  for delete to authenticated
  using (owner_id = (select auth.uid()) or public.is_campaign_gm(campaign_id));

-- ---------------------------------------------------------------------------
-- Storage: one private bucket, objects stored under "<campaign_id>/..."
-- ---------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'campaign-files',
  'campaign-files',
  false,
  52428800, -- 50 MB per file
  array['image/png', 'image/jpeg', 'image/webp', 'image/gif', 'text/plain', 'text/markdown', 'application/pdf']
)
on conflict (id) do nothing;

-- Reading an object follows the files table: if you can see the row, you
-- can download the file.
create policy "read campaign files you can see" on storage.objects
  for select to authenticated
  using (
    bucket_id = 'campaign-files'
    and exists (select 1 from public.files f where f.storage_path = name)
  );
create policy "members upload into their campaign folder" on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'campaign-files'
    and public.is_campaign_member(((storage.foldername(name))[1])::uuid)
  );
create policy "gm or uploader deletes objects" on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'campaign-files'
    and (owner_id = (select auth.uid())::text
         or public.is_campaign_gm(((storage.foldername(name))[1])::uuid))
  );
