-- GreedyWorldArchive: what a character has from the rules database.
-- Run after 0012_rules_database.sql (Supabase SQL editor, or `supabase db push`).
--
--   characters.rule_owned   [ { "entryId": "<rule_entries.id>", "points": 3 }, … ]
--                           skills, abilities, items… the character has; for a
--                           skill, "points" are added to its bar.
--
-- Who may change it follows the existing rule for characters: the owner or
-- the GM (is_campaign_gm, so a locked GM side can't). The app checks that the
-- ids belong to the campaign; unknown ids are ignored when sheets are drawn.

alter table public.characters
  add column if not exists rule_owned jsonb not null default '[]'::jsonb
    check (jsonb_typeof(rule_owned) = 'array' and pg_column_size(rule_owned) < 50000);

notify pgrst, 'reload schema';
