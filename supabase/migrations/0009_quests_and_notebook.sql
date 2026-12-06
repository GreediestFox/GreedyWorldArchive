-- GreedyWorldArchive: quests, players' campaign notes and the notebook.
-- Run after 0008_roles_and_notes.sql (Supabase SQL editor, or `supabase db push`).
--
--   quests          the quest log: the GM writes quests, optionally given by
--                   an NPC from the bestiary, and shows them to the players
--   player_notes    one notes text per player per campaign, only for them
--   notebook_pages  a player's own pages (a drawing and text), only for them
--
-- NPCs are bestiary entries with role 'npc'. "Met" / "encountered" is the
-- bestiary's existing visible_to_players switch, so no new table for them.

-- ---------------------------------------------------------------------------
-- Quests
-- ---------------------------------------------------------------------------
create table public.quests (
  id uuid primary key default gen_random_uuid(),
  campaign_id uuid not null references public.campaigns on delete cascade,
  title text not null check (char_length(title) between 1 and 200),
  description text not null default '' check (char_length(description) <= 20000),
  status text not null default 'open' check (status in ('open', 'done', 'failed')),
  -- Who gave the quest: an NPC from the bestiary (any creature works).
  npc_id uuid references public.creatures on delete set null,
  visible_to_players boolean not null default false,
  created_by uuid not null default auth.uid() references auth.users on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index quests_campaign_idx on public.quests (campaign_id, status);
create index quests_npc_idx on public.quests (npc_id);

alter table public.quests enable row level security;

create policy "gm and observer see all quests, players the shared ones" on public.quests
  for select to authenticated
  using (
    public.is_campaign_gm(campaign_id)
    or public.is_campaign_observer(campaign_id)
    or (public.is_campaign_member(campaign_id) and visible_to_players)
  );
create policy "gm creates quests" on public.quests
  for insert to authenticated
  with check (public.is_campaign_gm(campaign_id) and created_by = (select auth.uid()));
create policy "gm edits quests" on public.quests
  for update to authenticated
  using (public.is_campaign_gm(campaign_id)) with check (public.is_campaign_gm(campaign_id));
create policy "gm deletes quests" on public.quests
  for delete to authenticated
  using (public.is_campaign_gm(campaign_id));

create trigger observer_read_only before insert or update or delete on public.quests
  for each row execute function public.block_observer_writes();

-- ---------------------------------------------------------------------------
-- A player's own notes for a campaign. Nobody else reads them, not the GM.
-- ---------------------------------------------------------------------------
create table public.player_notes (
  campaign_id uuid not null references public.campaigns on delete cascade,
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  body text not null default '' check (char_length(body) <= 50000),
  updated_at timestamptz not null default now(),
  primary key (campaign_id, user_id)
);

alter table public.player_notes enable row level security;

create policy "own notes only: read" on public.player_notes
  for select to authenticated
  using (user_id = (select auth.uid()));
create policy "own notes only: write" on public.player_notes
  for insert to authenticated
  with check (user_id = (select auth.uid()) and public.is_campaign_member(campaign_id));
create policy "own notes only: change" on public.player_notes
  for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()) and public.is_campaign_member(campaign_id));
create policy "own notes only: delete" on public.player_notes
  for delete to authenticated
  using (user_id = (select auth.uid()));

-- ---------------------------------------------------------------------------
-- Notebook: pages with a drawing (a PNG as a data: URL) and text.
-- Only the owner reads or writes them.
-- ---------------------------------------------------------------------------
create table public.notebook_pages (
  id uuid primary key default gen_random_uuid(),
  campaign_id uuid not null references public.campaigns on delete cascade,
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  title text not null default '' check (char_length(title) <= 200),
  body text not null default '' check (char_length(body) <= 50000),
  -- About 3 MB at most: a full-screen sketch is usually well under 500 KB.
  drawing text check (drawing is null or (drawing like 'data:image/png;base64,%' and char_length(drawing) <= 4000000)),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index notebook_pages_owner_idx on public.notebook_pages (user_id, campaign_id, updated_at desc);

alter table public.notebook_pages enable row level security;

create policy "own pages only: read" on public.notebook_pages
  for select to authenticated
  using (user_id = (select auth.uid()));
create policy "own pages only: write" on public.notebook_pages
  for insert to authenticated
  with check (user_id = (select auth.uid()) and public.is_campaign_member(campaign_id));
create policy "own pages only: change" on public.notebook_pages
  for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()) and public.is_campaign_member(campaign_id));
create policy "own pages only: delete" on public.notebook_pages
  for delete to authenticated
  using (user_id = (select auth.uid()));

notify pgrst, 'reload schema';
