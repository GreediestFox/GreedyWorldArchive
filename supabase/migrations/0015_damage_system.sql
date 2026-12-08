-- GreedyWorldArchive: the EP01 Damage Calculation System (DCS): armour with
-- layers, materials, resistances, condition and coverage per hit zone; hit
-- points kept apart from the injury tracks; a log of registered hits.
-- Run after 0014_rules_groups.sql (Supabase SQL editor, or `supabase db push`).
--
--   rule_entries.dcs   DCS values of an entry, by kind:
--                        damage   {impact}
--                        material {res: {<damage type>: %}, durability}   (new kind)
--                        armor    {layers: [{id, name, material, ar, arBy, resBy, durability}],
--                                  coverage: {<zone>: %}, evade, rad, chem}
--                        weapon   {pen, penFlat, parts: [{type, share}], impact, crit, accuracy}
--   dcs_settings       per campaign: default HP and the open rule decisions
--   character_dcs      per character: HP, tracks (blood loss, radiation,
--                      chemical, fatigue, infection), armour condition per
--                      zone and layer, injuries per zone
--   dcs_hits           the hit log, with every step of each calculation
--
-- Equipment definitions (rule_entries) and a character's instances
-- (character_dcs.armor) are kept apart, as the DCS asks. Everyone in the
-- campaign reads; only the GM writes (is_campaign_gm, so a locked GM side
-- can't either).

alter table public.rule_entries drop constraint if exists rule_entries_kind_check;
alter table public.rule_entries add constraint rule_entries_kind_check
  check (kind in ('attribute', 'skill', 'perk', 'ability', 'weapon', 'damage', 'armor', 'item', 'material'));

alter table public.rule_entries
  add column if not exists dcs jsonb not null default '{}'::jsonb
    check (jsonb_typeof(dcs) = 'object' and pg_column_size(dcs) < 50000);

-- ---------------------------------------------------------------------------
-- Settings
-- ---------------------------------------------------------------------------
create table if not exists public.dcs_settings (
  campaign_id uuid primary key references public.campaigns on delete cascade,
  settings jsonb not null default '{}'::jsonb
    check (jsonb_typeof(settings) = 'object' and pg_column_size(settings) < 10000),
  updated_at timestamptz not null default now()
);
alter table public.dcs_settings enable row level security;

create policy "members read dcs settings" on public.dcs_settings
  for select to authenticated
  using (public.is_campaign_member(campaign_id) or public.is_campaign_observer(campaign_id));
create policy "gm writes dcs settings" on public.dcs_settings
  for insert to authenticated with check (public.is_campaign_gm(campaign_id));
create policy "gm edits dcs settings" on public.dcs_settings
  for update to authenticated
  using (public.is_campaign_gm(campaign_id)) with check (public.is_campaign_gm(campaign_id));

create trigger observer_read_only before insert or update or delete on public.dcs_settings
  for each row execute function public.block_observer_writes();

-- ---------------------------------------------------------------------------
-- A character's body, tracks and armour condition
-- ---------------------------------------------------------------------------
create table if not exists public.character_dcs (
  character_id uuid primary key references public.characters on delete cascade,
  campaign_id uuid not null references public.campaigns on delete cascade,
  hp integer check (hp is null or hp >= 0),
  hp_max integer check (hp_max is null or hp_max > 0),
  tracks jsonb not null default '{}'::jsonb
    check (jsonb_typeof(tracks) = 'object' and pg_column_size(tracks) < 5000),
  armor jsonb not null default '{}'::jsonb
    check (jsonb_typeof(armor) = 'object' and pg_column_size(armor) < 100000),
  injuries jsonb not null default '[]'::jsonb
    check (jsonb_typeof(injuries) = 'array' and pg_column_size(injuries) < 100000),
  updated_at timestamptz not null default now()
);
create index if not exists character_dcs_campaign_idx on public.character_dcs (campaign_id);
alter table public.character_dcs enable row level security;

-- The character must belong to the campaign the row names.
create or replace function public.dcs_character_matches()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from public.characters c where c.id = new.character_id and c.campaign_id = new.campaign_id) then
    raise exception 'character is not in this campaign';
  end if;
  return new;
end $$;
create trigger character_dcs_matches before insert or update on public.character_dcs
  for each row execute function public.dcs_character_matches();

create policy "members read character dcs" on public.character_dcs
  for select to authenticated
  using (public.is_campaign_member(campaign_id) or public.is_campaign_observer(campaign_id));
create policy "gm creates character dcs" on public.character_dcs
  for insert to authenticated with check (public.is_campaign_gm(campaign_id));
create policy "gm edits character dcs" on public.character_dcs
  for update to authenticated
  using (public.is_campaign_gm(campaign_id)) with check (public.is_campaign_gm(campaign_id));
create policy "gm deletes character dcs" on public.character_dcs
  for delete to authenticated using (public.is_campaign_gm(campaign_id));

create trigger observer_read_only before insert or update or delete on public.character_dcs
  for each row execute function public.block_observer_writes();

-- ---------------------------------------------------------------------------
-- Hit log
-- ---------------------------------------------------------------------------
create table if not exists public.dcs_hits (
  id uuid primary key default gen_random_uuid(),
  campaign_id uuid not null references public.campaigns on delete cascade,
  character_id uuid references public.characters on delete set null,
  target_name text not null default '' check (char_length(target_name) <= 120),
  summary text not null default '' check (char_length(summary) <= 500),
  detail jsonb not null default '{}'::jsonb
    check (jsonb_typeof(detail) = 'object' and pg_column_size(detail) < 100000),
  created_by uuid default auth.uid() references auth.users on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists dcs_hits_campaign_idx on public.dcs_hits (campaign_id, created_at desc);
create index if not exists dcs_hits_character_idx on public.dcs_hits (character_id, created_at desc);
alter table public.dcs_hits enable row level security;

create policy "gm, observer and the owner read hits" on public.dcs_hits
  for select to authenticated
  using (
    public.is_campaign_gm(campaign_id)
    or public.is_campaign_observer(campaign_id)
    or exists (select 1 from public.characters c where c.id = character_id and c.owner_id = (select auth.uid()))
  );
create policy "gm logs hits" on public.dcs_hits
  for insert to authenticated with check (public.is_campaign_gm(campaign_id));
create policy "gm deletes hits" on public.dcs_hits
  for delete to authenticated using (public.is_campaign_gm(campaign_id));

create trigger observer_read_only before insert or update or delete on public.dcs_hits
  for each row execute function public.block_observer_writes();

notify pgrst, 'reload schema';
