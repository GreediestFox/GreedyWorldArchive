-- GreedyWorldArchive: character sheet templates.
-- Run after 0010_gm_lock.sql (Supabase SQL editor, or `supabase db push`).
--
--   sheet_templates          the kinds of character sheet a campaign offers
--                            ("Europunk" first). Only the GM designs them.
--   characters.template_id   which sheet a character was made with
--   characters.sheet_data    values of the GM's own fields on that sheet
--
-- A template's layout is a list of blocks, in order:
--   { "blocks": [ { "id": "…", "kind": "vitals", "title": "…", "overview": true,
--                   "fields": [ { "id": "…", "label": "…", "type": "number" } ] } ] }
-- kind is one of vitals, abilities, saves, skills, senses, proficiencies,
-- attacks, features, inventory, spells, notes (filled from the character's
-- existing columns) or fields, text (the GM's own, kept in sheet_data).
-- "overview" = shown on the small character overview, not only the full sheet.

create table public.sheet_templates (
  id uuid primary key default gen_random_uuid(),
  campaign_id uuid not null references public.campaigns on delete cascade,
  name text not null check (char_length(name) between 1 and 80),
  description text not null default '' check (char_length(description) <= 2000),
  layout jsonb not null default '{"blocks":[]}'::jsonb
    check (jsonb_typeof(layout) = 'object' and jsonb_typeof(layout->'blocks') = 'array'
           and pg_column_size(layout) < 200000),
  -- false = a draft only the GM sees; players can't pick it yet
  published boolean not null default false,
  created_by uuid default auth.uid() references auth.users on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (campaign_id, name)
);
create index sheet_templates_campaign_idx on public.sheet_templates (campaign_id);

alter table public.sheet_templates enable row level security;

create policy "gm and observer see all templates, players the published ones" on public.sheet_templates
  for select to authenticated
  using (
    public.is_campaign_gm(campaign_id)
    or public.is_campaign_observer(campaign_id)
    or (public.is_campaign_member(campaign_id) and published)
  );
create policy "gm creates templates" on public.sheet_templates
  for insert to authenticated
  with check (public.is_campaign_gm(campaign_id));
create policy "gm edits templates" on public.sheet_templates
  for update to authenticated
  using (public.is_campaign_gm(campaign_id)) with check (public.is_campaign_gm(campaign_id));
create policy "gm deletes templates" on public.sheet_templates
  for delete to authenticated
  using (public.is_campaign_gm(campaign_id));

create trigger observer_read_only before insert or update or delete on public.sheet_templates
  for each row execute function public.block_observer_writes();

-- ---------------------------------------------------------------------------
-- Characters remember their sheet. Deleting a template keeps the characters
-- (they fall back to the classic layout).
-- ---------------------------------------------------------------------------
alter table public.characters
  add column if not exists template_id uuid references public.sheet_templates on delete set null,
  add column if not exists sheet_data jsonb not null default '{}'::jsonb
    check (jsonb_typeof(sheet_data) = 'object' and pg_column_size(sheet_data) < 100000);
create index if not exists characters_template_idx on public.characters (template_id);

-- ---------------------------------------------------------------------------
-- Every campaign starts with "Europunk". For now it holds the classic sheet
-- blocks; the GM renames, removes or adds blocks in the template editor.
-- ---------------------------------------------------------------------------
create function public.default_sheet_layout()
returns jsonb
language sql
immutable
set search_path = ''
as $$
  select '{"blocks":[
    {"id":"vitals","kind":"vitals","title":"Vitals","overview":true},
    {"id":"abilities","kind":"abilities","title":"Abilities","overview":true},
    {"id":"saves","kind":"saves","title":"Saving throws","overview":true},
    {"id":"senses","kind":"senses","title":"Senses","overview":false},
    {"id":"proficiencies","kind":"proficiencies","title":"Proficiencies & training","overview":false},
    {"id":"skills","kind":"skills","title":"Skills","overview":false},
    {"id":"attacks","kind":"attacks","title":"Actions","overview":false},
    {"id":"features","kind":"features","title":"Features & traits","overview":false},
    {"id":"inventory","kind":"inventory","title":"Inventory","overview":false},
    {"id":"spells","kind":"spells","title":"Spells","overview":false},
    {"id":"notes","kind":"notes","title":"Notes","overview":false}
  ]}'::jsonb;
$$;

create function public.handle_new_campaign_sheets()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.sheet_templates (campaign_id, name, description, layout, published, created_by)
  values (new.id, 'Europunk', '', public.default_sheet_layout(), true, new.created_by)
  on conflict (campaign_id, name) do nothing;
  return new;
end;
$$;

create trigger on_campaign_created_sheets
  after insert on public.campaigns
  for each row execute function public.handle_new_campaign_sheets();

-- Existing campaigns get Europunk too.
insert into public.sheet_templates (campaign_id, name, description, layout, published, created_by)
select c.id, 'Europunk', '', public.default_sheet_layout(), true, c.created_by
from public.campaigns c
on conflict (campaign_id, name) do nothing;
