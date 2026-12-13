-- GreedyWorldArchive: "Give to…" in the inventory.
-- Run after 0013_character_rules.sql (Supabase SQL editor, or `supabase db push`).
--
-- A player may only write their own character, so handing a piece of gear
-- to another character of the campaign goes through this function: it takes
-- the piece (by its uid in characters.rule_owned) off the giver and puts it
-- into the receiver's inventory, in one step. Allowed for the giver's owner
-- (while a member of the campaign) or the GM (is_campaign_gm, so a locked GM side can't). Observers can't.
--
--   give_gear(from_character, to_character, piece_uid, amount)
--     amount  how many of a stack (null or more than there are = all)

create or replace function public.give_gear(from_character uuid, to_character uuid, piece_uid text, amount numeric default null)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  giver public.characters;
  taker public.characters;
  piece jsonb;
  idx int;
  have numeric;
  give numeric;
  moved jsonb;
  rest jsonb;
begin
  if (select auth.uid()) is null then
    raise exception 'not signed in';
  end if;
  if from_character = to_character then
    raise exception 'same character';
  end if;
  select * into giver from public.characters where id = from_character for update;
  select * into taker from public.characters where id = to_character for update;
  if giver.id is null or taker.id is null or giver.campaign_id <> taker.campaign_id then
    raise exception 'unknown character';
  end if;
  -- The GM, or the owner while still a member of the campaign (a removed player keeps no rights).
  if not (select public.is_campaign_gm(giver.campaign_id))
     and not (giver.owner_id = (select auth.uid()) and (select public.is_campaign_member(giver.campaign_id))) then
    raise exception 'not your character';
  end if;
  if exists (
    select 1 from public.campaign_members m
    where m.campaign_id = giver.campaign_id and m.user_id = (select auth.uid()) and m.role = 'observer'
  ) then
    raise exception 'observers cannot give';
  end if;

  select e.value, e.ordinality::int - 1 into piece, idx
  from jsonb_array_elements(giver.rule_owned) with ordinality e
  where e.value ->> 'uid' = piece_uid
  limit 1;
  if piece is null then
    raise exception 'no such piece';
  end if;

  have := coalesce((piece ->> 'qty')::numeric, 1);
  give := least(have, coalesce(amount, have));
  if give <= 0 then
    raise exception 'nothing to give';
  end if;

  -- What arrives: in the receiver's inventory (no body slot), with its own uid when a stack is split.
  moved := (piece - 'slot') || jsonb_build_object('where', 'pack', 'qty', give);
  if give < have then
    moved := moved || jsonb_build_object('uid', substr(md5(random()::text || clock_timestamp()::text), 1, 12));
    rest := jsonb_set(giver.rule_owned, array[idx::text], piece || jsonb_build_object('qty', have - give));
  else
    rest := giver.rule_owned - idx;
  end if;
  if (moved ->> 'qty')::numeric = 1 then
    moved := moved - 'qty';
  end if;
  -- A uid already in use over there gets a new one.
  if exists (select 1 from jsonb_array_elements(taker.rule_owned) x where x ->> 'uid' = moved ->> 'uid') then
    moved := moved || jsonb_build_object('uid', substr(md5(random()::text || clock_timestamp()::text), 1, 12));
  end if;

  update public.characters set rule_owned = rest, updated_at = now() where id = giver.id;
  update public.characters set rule_owned = taker.rule_owned || jsonb_build_array(moved), updated_at = now() where id = taker.id;
  return moved;
end;
$$;

revoke all on function public.give_gear(uuid, uuid, text, numeric) from public, anon;
grant execute on function public.give_gear(uuid, uuid, text, numeric) to authenticated;

notify pgrst, 'reload schema';
