import { notFound } from "next/navigation";
import { getT } from "@/i18n/server";
import { requireUser } from "@/lib/auth";
import { STORAGE_BUCKET } from "@/lib/supabase/env";
import type { Character } from "@/lib/types";
import { entriesForLayout, iconLinks, loadEntries } from "@/modules/rules/data";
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
  const rules: SheetRulesData = {
    entries,
    icons: await iconLinks(supabase, entries),
    owned: Array.isArray(character.rule_owned) ? character.rule_owned : [],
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
