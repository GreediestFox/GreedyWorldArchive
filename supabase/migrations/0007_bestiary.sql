-- GreedyWorldArchive: the bestiary (enemies and NPCs).
-- Run after 0006_live_session.sql (Supabase SQL editor, or `supabase db push`).
--
-- The GM keeps a sheet for every enemy and NPC of a campaign: a 5e-style stat
-- block, how its token looks on a battlemap, and optionally the PDF it was
-- converted from. Sheets are GM only until the GM shares one (handy for NPCs
-- the party has met).

create table public.creatures (
  id uuid primary key default gen_random_uuid(),
  campaign_id uuid not null references public.campaigns on delete cascade,
  role text not null default 'enemy' check (role in ('enemy', 'npc')),
  name text not null check (char_length(name) between 1 and 100),
  -- "Medium humanoid (goblinoid), neutral evil"
  size text not null default '' check (char_length(size) <= 40),
  creature_type text not null default '' check (char_length(creature_type) <= 100),
  alignment text not null default '' check (char_length(alignment) <= 60),
  armor_class int not null default 10 check (armor_class between 0 and 50),
  armor_note text not null default '' check (char_length(armor_note) <= 100),
  hp_max int not null default 10 check (hp_max between 1 and 10000),
  hit_dice text not null default '' check (char_length(hit_dice) <= 40),
  speed text not null default '30 ft.' check (char_length(speed) <= 200),
  abilities jsonb not null default
    '{"str":10,"dex":10,"con":10,"int":10,"wis":10,"cha":10}'::jsonb,
  -- Free text lines as printed: "Dex +4, Wis +2", "Perception +4, Stealth +6"
  saving_throws text not null default '' check (char_length(saving_throws) <= 300),
  skills text not null default '' check (char_length(skills) <= 300),
  damage_vulnerabilities text not null default '' check (char_length(damage_vulnerabilities) <= 300),
  damage_resistances text not null default '' check (char_length(damage_resistances) <= 300),
  damage_immunities text not null default '' check (char_length(damage_immunities) <= 300),
  condition_immunities text not null default '' check (char_length(condition_immunities) <= 300),
  senses text not null default '' check (char_length(senses) <= 300),
  languages text not null default '' check (char_length(languages) <= 300),
  challenge text not null default '' check (char_length(challenge) <= 40),
  -- Lists of {"name": "...", "text": "..."}
  traits jsonb not null default '[]'::jsonb,
  actions jsonb not null default '[]'::jsonb,
  bonus_actions jsonb not null default '[]'::jsonb,
  reactions jsonb not null default '[]'::jsonb,
  legendary_actions jsonb not null default '[]'::jsonb,
  description text not null default '' check (char_length(description) <= 20000),
  tags text[] not null default '{}' check (cardinality(tags) <= 20),
  -- Token on the battlemap: a picture (Storage path) or initials on a colour.
  token_color text not null default '#b3162a' check (token_color ~ '^#[0-9a-fA-F]{6}$'),
  token_label text not null default '' check (char_length(token_label) <= 40),
  token_size real not null default 1 check (token_size between 0.25 and 10),
  token_image_path text,
  source_pdf_path text,
  visible_to_players boolean not null default false,
  created_by uuid not null default auth.uid() references auth.users on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index creatures_campaign_idx on public.creatures (campaign_id, role, name);

alter table public.creatures enable row level security;

create policy "gm sees all creatures, players the shared ones" on public.creatures
  for select to authenticated
  using (
    public.is_campaign_gm(campaign_id)
    or (public.is_campaign_member(campaign_id) and visible_to_players)
  );
create policy "gm creates creatures" on public.creatures
  for insert to authenticated
  with check (public.is_campaign_gm(campaign_id) and created_by = (select auth.uid()));
create policy "gm edits creatures" on public.creatures
  for update to authenticated
  using (public.is_campaign_gm(campaign_id)) with check (public.is_campaign_gm(campaign_id));
create policy "gm deletes creatures" on public.creatures
  for delete to authenticated
  using (public.is_campaign_gm(campaign_id));

create function public.touch_creature()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

create trigger on_creature_update
  before update on public.creatures
  for each row execute function public.touch_creature();

-- Tokens placed from the bestiary remember which sheet they came from, and
-- can carry the creature's picture.
alter table public.tokens
  add column if not exists creature_id uuid references public.creatures on delete set null,
  add column if not exists image_path text;

-- ---------------------------------------------------------------------------
-- Storage: token pictures and source PDFs live in the campaign folder under
-- "<campaign_id>/bestiary/...". GMs read and write them; any member may read
-- token pictures ("<campaign_id>/bestiary/tokens/..."), so tokens show on the
-- table. Source PDFs stay GM only.
-- ---------------------------------------------------------------------------
create policy "gm reads bestiary files" on storage.objects
  for select to authenticated
  using (
    bucket_id = 'campaign-files'
    and (storage.foldername(name))[2] = 'bestiary'
    and public.is_campaign_gm(((storage.foldername(name))[1])::uuid)
  );
create policy "members read token pictures" on storage.objects
  for select to authenticated
  using (
    bucket_id = 'campaign-files'
    and (storage.foldername(name))[2] = 'bestiary'
    and (storage.foldername(name))[3] = 'tokens'
    and public.is_campaign_member(((storage.foldername(name))[1])::uuid)
  );
-- Re-uploading a token picture replaces the old one.
create policy "gm replaces bestiary files" on storage.objects
  for update to authenticated
  using (
    bucket_id = 'campaign-files'
    and (storage.foldername(name))[2] = 'bestiary'
    and public.is_campaign_gm(((storage.foldername(name))[1])::uuid)
  );

notify pgrst, 'reload schema';
