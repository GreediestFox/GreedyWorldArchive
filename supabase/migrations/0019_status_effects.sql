-- 0019: status effects. Lets the rules database hold status entries (kind
-- 'status': Geblendet, Blutung… with rounds, damage per round, lost action
-- and movement points and bonuses), and gives every entry a list of the
-- statuses it causes (weapons, ammunition, items: "applies"). A character's
-- active statuses are lines in characters.rule_owned (jsonb), so nothing
-- else changes. Requirements on weapons, armour and items use the existing
-- reqs column. Safe to run again.

alter table public.rule_entries drop constraint if exists rule_entries_kind_check;
alter table public.rule_entries add constraint rule_entries_kind_check
  check (kind in ('attribute', 'skill', 'perk', 'ability', 'weapon', 'ammo', 'damage', 'armor', 'item', 'material', 'faction', 'status'));

alter table public.rule_entries add column if not exists applies jsonb not null default '[]'::jsonb;
