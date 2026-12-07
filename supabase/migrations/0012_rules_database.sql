-- GreedyWorldArchive: the GM's rules database (skills, abilities, weapon
-- types, damage types, armor types, items) and its formulas.
-- Run after 0011_sheet_templates.sql (Supabase SQL editor, or `supabase db push`).
--
--   rule_entries          one row per skill/ability/item/…; the app's formula
--                         engine reads formula, requires, effects, milestones
--   rule_entry_details    the GM's full description; players read it only
--                         when the entry says full_public
--   storage               icons at campaign-files/<campaign_id>/rules/icons/…
--
-- Sheet templates say which entries they use in layout.rules (no SQL change).
-- GM-only rules go through is_campaign_gm(), so a locked GM side can't write.

create table public.rule_entries (
  id uuid primary key default gen_random_uuid(),
  campaign_id uuid not null references public.campaigns on delete cascade,
  kind text not null check (kind in ('skill', 'ability', 'weapon', 'damage', 'armor', 'item')),
  name text not null check (char_length(name) between 1 and 80),
  -- the name formulas use, e.g. [Revolver]; unique per campaign (any case)
  ref text not null check (char_length(ref) between 1 and 80),
  short_desc text not null default '' check (char_length(short_desc) <= 500),
  data jsonb not null default '{}'::jsonb check (jsonb_typeof(data) = 'object' and pg_column_size(data) < 20000),
  formula text not null default '' check (char_length(formula) <= 2000),
  max_value numeric,
  requires text not null default '' check (char_length(requires) <= 2000),
  effects jsonb not null default '[]'::jsonb check (jsonb_typeof(effects) = 'array' and pg_column_size(effects) < 50000),
  milestones jsonb not null default '[]'::jsonb check (jsonb_typeof(milestones) = 'array' and pg_column_size(milestones) < 100000),
  tags text[] not null default '{}' check (cardinality(tags) <= 20),
  icon_path text,
  full_public boolean not null default false,
  hidden boolean not null default false,
  sort integer not null default 0,
  created_by uuid default auth.uid() references auth.users on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index rule_entries_campaign_idx on public.rule_entries (campaign_id, kind);
create unique index rule_entries_ref_uniq on public.rule_entries (campaign_id, lower(ref));

alter table public.rule_entries enable row level security;

create policy "members read rule entries" on public.rule_entries
  for select to authenticated
  using (public.is_campaign_member(campaign_id) or public.is_campaign_observer(campaign_id));
create policy "gm creates rule entries" on public.rule_entries
  for insert to authenticated
  with check (public.is_campaign_gm(campaign_id));
create policy "gm edits rule entries" on public.rule_entries
  for update to authenticated
  using (public.is_campaign_gm(campaign_id)) with check (public.is_campaign_gm(campaign_id));
create policy "gm deletes rule entries" on public.rule_entries
  for delete to authenticated
  using (public.is_campaign_gm(campaign_id));

create trigger observer_read_only before insert or update or delete on public.rule_entries
  for each row execute function public.block_observer_writes();

-- ---------------------------------------------------------------------------
-- Full descriptions
-- ---------------------------------------------------------------------------
create table public.rule_entry_details (
  entry_id uuid primary key references public.rule_entries on delete cascade,
  campaign_id uuid not null references public.campaigns on delete cascade,
  full_desc text not null default '' check (char_length(full_desc) <= 20000)
);

alter table public.rule_entry_details enable row level security;

create policy "gm and observer read details, players when shared" on public.rule_entry_details
  for select to authenticated
  using (
    public.is_campaign_gm(campaign_id)
    or public.is_campaign_observer(campaign_id)
    or (public.is_campaign_member(campaign_id) and exists (
      select 1 from public.rule_entries e where e.id = entry_id and e.full_public))
  );
create policy "gm writes details" on public.rule_entry_details
  for insert to authenticated
  with check (public.is_campaign_gm(campaign_id)
    and exists (select 1 from public.rule_entries e where e.id = entry_id and e.campaign_id = rule_entry_details.campaign_id));
create policy "gm edits details" on public.rule_entry_details
  for update to authenticated
  using (public.is_campaign_gm(campaign_id)) with check (public.is_campaign_gm(campaign_id));
create policy "gm deletes details" on public.rule_entry_details
  for delete to authenticated
  using (public.is_campaign_gm(campaign_id));

create trigger observer_read_only before insert or update or delete on public.rule_entry_details
  for each row execute function public.block_observer_writes();

-- ---------------------------------------------------------------------------
-- Icons: everyone in the campaign sees them, only the GM uploads or replaces.
-- ---------------------------------------------------------------------------
create policy "members read rule icons" on storage.objects
  for select to authenticated
  using (
    bucket_id = 'campaign-files'
    and (storage.foldername(name))[2] = 'rules'
    and (public.is_campaign_member(((storage.foldername(name))[1])::uuid)
         or public.is_campaign_observer(((storage.foldername(name))[1])::uuid))
  );
create policy "only the gm uploads rule icons" on storage.objects
  as restrictive for insert to authenticated
  with check (
    bucket_id <> 'campaign-files'
    or coalesce((storage.foldername(name))[2], '') <> 'rules'
    or public.is_campaign_gm(((storage.foldername(name))[1])::uuid)
  );
create policy "gm replaces rule icons" on storage.objects
  for update to authenticated
  using (
    bucket_id = 'campaign-files'
    and (storage.foldername(name))[2] = 'rules'
    and public.is_campaign_gm(((storage.foldername(name))[1])::uuid)
  );

notify pgrst, 'reload schema';
