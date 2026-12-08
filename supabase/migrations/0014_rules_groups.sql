-- GreedyWorldArchive: four linked groups in the rules database.
-- Run after 0013_character_rules.sql (Supabase SQL editor, or `supabase db push`).
--
--   attributes  base values every character has (Strength…); players raise
--               them with points; "modifier" gives "<name> Mod"
--   skills      raised by perks (and the GM), not by the player's own points
--   perks       picked by players once "reqs" are met (e.g. Revolver 15)
--   abilities   unlocked by perks ("unlocks") or skill steps (milestones)

alter table public.rule_entries drop constraint if exists rule_entries_kind_check;
alter table public.rule_entries add constraint rule_entries_kind_check
  check (kind in ('attribute', 'skill', 'perk', 'ability', 'weapon', 'damage', 'armor', 'item'));

alter table public.rule_entries
  -- what a character needs before it can pick the entry: [{ref, min}]
  add column if not exists reqs jsonb not null default '[]'::jsonb
    check (jsonb_typeof(reqs) = 'array' and pg_column_size(reqs) < 20000),
  -- entry ids a character gets while it has this one
  add column if not exists unlocks jsonb not null default '[]'::jsonb
    check (jsonb_typeof(unlocks) = 'array' and pg_column_size(unlocks) < 20000),
  -- attributes: the modifier formula; [Value] / [Wert] stands for the attribute
  add column if not exists modifier text not null default ''
    check (char_length(modifier) <= 500);

notify pgrst, 'reload schema';
