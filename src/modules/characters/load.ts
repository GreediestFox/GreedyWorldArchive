import { notFound } from "next/navigation";
import { getT } from "@/i18n/server";
import { requireUser } from "@/lib/auth";
import { signedLinks } from "@/lib/signed-links";
import type { Character } from "@/lib/types";
import { cleanSettings, cleanState } from "@/modules/damage/dcs";
import { iconLinks, loadEntries } from "@/modules/rules/data";
import { entriesForLayout } from "@/modules/rules/layout-entries";
import { normalizeGear } from "@/modules/rules/gear";
import type { SheetRulesData } from "./rule-blocks";
import { layoutOf, type SheetTemplate } from "./templates";

/** Everything a character page needs: the character, its sheet template, picture and rights. */
export async function loadCharacter(campaignId: string, characterId: string, next: string) {
  const t = await getT();
  const { supabase, userId } = await requireUser(next);
  // Everything that doesn't need the character first is asked together: each
  // question that waits for another adds a full trip to the database.
  const entriesReady = loadEntries(supabase, campaignId);
  const [{ data: character }, { data: gmRow }, { data: gmNow }, { data: dcsRow }, { data: dcsSettings }] = await Promise.all([
    supabase.from("characters").select("*").eq("id", characterId).eq("campaign_id", campaignId).maybeSingle<Character>(),
    supabase.from("campaign_members").select("role").eq("campaign_id", campaignId).eq("user_id", userId).eq("role", "gm").maybeSingle(),
    // GM right now (respects the GM password lock), for GM-only choices on the page.
    supabase.rpc("is_campaign_gm", { cid: campaignId }),
    // HP, mind and worn armour from the damage system (migration 0015); left out when it isn't there.
    supabase.from("character_dcs").select("*").eq("character_id", characterId).maybeSingle(),
    supabase.from("dcs_settings").select("settings").eq("campaign_id", campaignId).maybeSingle<{ settings: unknown }>(),
  ]);
  if (!character) notFound();

  const tokenPath = character.token_image_path;
  const [{ data: owner }, tokenLinks, templateRes, { entries: all }] = await Promise.all([
    supabase.from("profiles").select("display_name").eq("id", character.owner_id).maybeSingle(),
    signedLinks(supabase, tokenPath ? [tokenPath] : []),
    character.template_id
      ? supabase.from("sheet_templates").select("*").eq("id", character.template_id).maybeSingle<SheetTemplate>()
      : Promise.resolve({ data: null }),
    // The rules database (migration 0012); empty when it isn't there.
    entriesReady,
  ]);

  const template = templateRes.data;
  const layout = layoutOf(template);
  const entries = entriesForLayout(all, layout);
  const dcs = cleanState(dcsRow ?? {});
  const rules: SheetRulesData = {
    entries,
    icons: await iconLinks(supabase, entries),
    owned: normalizeGear(Array.isArray(character.rule_owned) ? character.rule_owned : [], all),
    body: {
      hp: dcs.hp,
      hp_max: dcs.hp_max,
      mind: dcs.tracks.mind ?? null,
      defaultHp: cleanSettings(dcsSettings?.settings).hp,
      notWorn: Object.entries(dcs.armor).filter(([, a]) => !a.equipped).map(([id]) => id),
    },
  };
  return {
    supabase,
    userId,
    character,
    canEdit: character.owner_id === userId || Boolean(gmRow),
    isGm: gmNow === true,
    ownerName: character.owner_id === userId ? t("you") : owner?.display_name || t("another player"),
    tokenUrl: (tokenPath && tokenLinks.get(tokenPath)) || null,
    template,
    templateName: template?.name ?? t("Classic sheet"),
    layout,
    rules,
  };
}
