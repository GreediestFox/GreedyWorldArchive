import { notFound } from "next/navigation";
import { getT } from "@/i18n/server";
import { requireUser } from "@/lib/auth";
import { STORAGE_BUCKET } from "@/lib/supabase/env";
import type { Character } from "@/lib/types";
import { cleanSettings, cleanState } from "@/modules/damage/dcs";
import { entriesForLayout, iconLinks, loadEntries } from "@/modules/rules/data";
import { normalizeGear } from "@/modules/rules/gear";
import type { SheetRulesData } from "./rule-blocks";
import { layoutOf, type SheetTemplate } from "./templates";

/** Everything a character page needs: the character, its sheet template, picture and rights. */
export async function loadCharacter(campaignId: string, characterId: string, next: string) {
  const t = await getT();
  const { supabase, userId } = await requireUser(next);
  const { data: character } = await supabase
    .from("characters").select("*").eq("id", characterId).eq("campaign_id", campaignId).maybeSingle<Character>();
  if (!character) notFound();

  const [{ data: gmRow }, { data: owner }, signed, templateRes] = await Promise.all([
    supabase.from("campaign_members").select("role").eq("campaign_id", campaignId).eq("user_id", userId).eq("role", "gm").maybeSingle(),
    supabase.from("profiles").select("display_name").eq("id", character.owner_id).maybeSingle(),
    character.token_image_path
      ? supabase.storage.from(STORAGE_BUCKET).createSignedUrl(character.token_image_path, 60 * 60)
      : Promise.resolve({ data: null }),
    character.template_id
      ? supabase.from("sheet_templates").select("*").eq("id", character.template_id).maybeSingle<SheetTemplate>()
      : Promise.resolve({ data: null }),
  ]);

  // GM right now (respects the GM password lock), for GM-only choices on the page.
  const { data: gmNow } = gmRow ? await supabase.rpc("is_campaign_gm", { cid: campaignId }) : { data: false };
  const template = templateRes.data;
  const layout = layoutOf(template);
  // The rules database (migration 0012); empty when it isn't there.
  const { entries: all } = await loadEntries(supabase, campaignId);
  const entries = entriesForLayout(all, layout);
  // HP, mind and worn armour from the damage system (migration 0015); left out when it isn't there.
  const [{ data: dcsRow }, { data: dcsSettings }] = await Promise.all([
    supabase.from("character_dcs").select("*").eq("character_id", characterId).maybeSingle(),
    supabase.from("dcs_settings").select("settings").eq("campaign_id", campaignId).maybeSingle<{ settings: unknown }>(),
  ]);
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
    tokenUrl: signed.data?.signedUrl ?? null,
    template,
    templateName: template?.name ?? t("Classic sheet"),
    layout,
    rules,
  };
}
