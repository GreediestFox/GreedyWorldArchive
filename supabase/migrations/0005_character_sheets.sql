-- GreedyWorldArchive: full player character sheets.
-- Run after 0001 and 0002 (and after 0003/0004 from the live table branch,
-- if those are applied; this file does not depend on them).
--
-- Extends the simple characters table from 0001 into a 5e-style sheet.
-- Existing columns (name, ancestry, class_name, level, hp_current, hp_max,
-- armor_class, abilities, notes) keep their names and types: the live table
-- reads them and writes hp_current.
--
-- Token look uses the same column names as creatures (0004), so a placed
-- token can copy token_color / token_label / token_size / token_image_path.

alter table public.characters
  add column if not exists subclass text not null default ''
    check (char_length(subclass) <= 100),
  add column if not exists background text not null default ''
    check (char_length(background) <= 100),
  add column if not exists alignment text not null default ''
    check (char_length(alignment) <= 40),
  add column if not exists experience int not null default 0
    check (experience >= 0),
  add column if not exists speed int not null default 30
    check (speed between 0 and 999),
  -- null = use the Dexterity modifier
  add column if not exists initiative_bonus int
    check (initiative_bonus between -20 and 30),
  add column if not exists hp_temp int not null default 0
    check (hp_temp between 0 and 9999),
  add column if not exists hit_die int not null default 8
    check (hit_die in (6, 8, 10, 12)),
  add column if not exists hit_dice_used int not null default 0
    check (hit_dice_used between 0 and 20),
  add column if not exists death_saves jsonb not null default
    '{"successes":0,"failures":0}'::jsonb,
  -- abilities the character is proficient in for saving throws, e.g. {str,con}
  add column if not exists save_proficiencies text[] not null default '{}'
    check (save_proficiencies <@ array['str','dex','con','int','wis','cha']),
  -- skill key -> 1 (proficient) or 2 (expertise); missing = not proficient
  add column if not exists skills jsonb not null default '{}'::jsonb,
  add column if not exists conditions text[] not null default '{}'
    check (cardinality(conditions) <= 20),
  add column if not exists inspiration boolean not null default false,
  -- [{ "id", "name", "qty", "weight", "equipped", "notes" }]
  add column if not exists inventory jsonb not null default '[]'::jsonb
    check (jsonb_typeof(inventory) = 'array'),
  add column if not exists currency jsonb not null default
    '{"cp":0,"sp":0,"ep":0,"gp":0,"pp":0}'::jsonb,
  add column if not exists attacks jsonb not null default '[]'::jsonb
    check (jsonb_typeof(attacks) = 'array'),
  add column if not exists features text not null default '',
  add column if not exists proficiencies_text text not null default '',
  add column if not exists spellcasting_ability text
    check (spellcasting_ability in ('int','wis','cha')),
  -- { "1": { "max": 4, "used": 1 }, ... "9": ... }
  add column if not exists spell_slots jsonb not null default '{}'::jsonb,
  add column if not exists spells text not null default '',
  -- token look (same names as creatures in 0004)
  add column if not exists token_color text not null default '#b3162a'
    check (token_color ~ '^#[0-9a-fA-F]{6}$'),
  add column if not exists token_label text not null default ''
    check (char_length(token_label) <= 40),
  add column if not exists token_size real not null default 1
    check (token_size between 0.25 and 10),
  add column if not exists token_image_path text;

-- ---------------------------------------------------------------------------
-- Token pictures: <campaign_id>/characters/tokens/<character_id>-<ts>.<ext>
-- Uploads are already allowed by "members upload into their campaign folder".
-- Reading: every campaign member (they appear on the shared map).
-- Deleting old pictures: the uploader or the GM, via the 0001 policy.
-- ---------------------------------------------------------------------------
create policy "members read character tokens" on storage.objects
  for select to authenticated
  using (
    bucket_id = 'campaign-files'
    and (storage.foldername(name))[2] = 'characters'
    and (storage.foldername(name))[3] = 'tokens'
    and public.is_campaign_member(((storage.foldername(name))[1])::uuid)
  );

-- Upserting a replacement picture needs update rights on the object.
create policy "uploader replaces own character token" on storage.objects
  for update to authenticated
  using (
    bucket_id = 'campaign-files'
    and (storage.foldername(name))[2] = 'characters'
    and owner_id = (select auth.uid())::text
  );

notify pgrst, 'reload schema';
