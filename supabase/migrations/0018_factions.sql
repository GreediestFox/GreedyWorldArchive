-- 0018: factions. Lets the rules database hold faction entries (kind
-- 'faction'): a name, a symbol or flag (the entry's picture) and lore (the
-- descriptions). Weapons, armour and items name a faction in their jsonb data
-- (data.faction), so this only widens the allowed kinds. Safe to run again.

alter table public.rule_entries drop constraint if exists rule_entries_kind_check;
alter table public.rule_entries add constraint rule_entries_kind_check
  check (kind in ('attribute', 'skill', 'perk', 'ability', 'weapon', 'ammo', 'damage', 'armor', 'item', 'material', 'faction'));
