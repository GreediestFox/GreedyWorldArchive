-- GreedyWorldArchive: file library.
-- Run after 0001_init.sql (Supabase SQL editor, or `supabase db push`).
--
-- Adds free-form tags and a short description to uploaded files, so the GM
-- can sort maps and lore by region, session, faction and so on, and search
-- the library. The existing `kind` column stays the main type
-- (region_map, battlemap, lore, handout, other).

alter table public.files
  add column if not exists description text not null default ''
    check (char_length(description) <= 2000),
  add column if not exists tags text[] not null default '{}'
    check (cardinality(tags) <= 20),
  add column if not exists updated_at timestamptz not null default now();

-- "Files tagged X" lookups.
create index if not exists files_tags_idx on public.files using gin (tags);

-- ---------------------------------------------------------------------------
-- Fix from 0001: pages load members with `profiles(display_name)`, which
-- needs a foreign key from campaign_members to profiles. Without it the
-- query fails, so nobody shows up in the party and the GM is treated as a
-- player. Every user has a profile row (handle_new_user trigger).
-- ---------------------------------------------------------------------------
alter table public.campaign_members
  add constraint campaign_members_profile_fkey
  foreign key (user_id) references public.profiles (id) on delete cascade;

notify pgrst, 'reload schema';
