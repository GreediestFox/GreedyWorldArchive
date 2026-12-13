-- 0017: EP01 ballistics. Lets the rules database hold ammunition entries
-- (kind 'ammo'): damage dice, damage type, calibre, penetration and effects.
-- Everything else of the ballistic system (calibre and magazine on weapons,
-- the loaded magazine on each gun, fire modes) fits in the existing jsonb
-- columns, so this only widens the allowed kinds. Safe to run again.

alter table public.rule_entries drop constraint if exists rule_entries_kind_check;
alter table public.rule_entries add constraint rule_entries_kind_check
  check (kind in ('attribute', 'skill', 'perk', 'ability', 'weapon', 'ammo', 'damage', 'armor', 'item', 'material'));
