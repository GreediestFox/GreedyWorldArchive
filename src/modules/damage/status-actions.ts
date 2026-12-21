"use server";

import { revalidatePath } from "next/cache";
import { getT } from "@/i18n/server";
import { requireUser } from "@/lib/auth";
import { loadEntries } from "@/modules/rules/data";
import type { Owned } from "@/modules/rules/gear";
import { removeStatus } from "@/modules/rules/status";
import { errText, isUuid, num, putStatuses, type StatusAdd } from "./status-store";

// GM actions for status effects on characters (body page, Apply status panel).

function paths(campaignId: string) {
  revalidatePath(`/gm/${campaignId}`);
  revalidatePath(`/campaigns/${campaignId}`, "layout");
}

/** GM, body page: put a status on, change its rounds / damage per round, or take it off. */
export async function changeStatus(
  campaignId: string,
  characterId: string,
  op: { add?: StatusAdd; edit?: { entryId: string; rounds: number | null; amount: number | null }; remove?: string },
): Promise<{ error?: string }> {
  const t = await getT();
  const { supabase } = await requireUser();
  if (!isUuid(characterId)) return { error: t("Not found.") };
  if (op.add) {
    const e = await putStatuses(supabase, campaignId, characterId, [op.add]);
    if (e) return { error: e };
  } else {
    const { data: c } = await supabase.from("characters").select("rule_owned").eq("id", characterId).eq("campaign_id", campaignId).maybeSingle<{ rule_owned: Owned[] | null }>();
    if (!c) return { error: t("Not found.") };
    let owned = Array.isArray(c.rule_owned) ? c.rule_owned : [];
    if (op.remove) owned = removeStatus(owned, String(op.remove));
    if (op.edit) {
      const r = num(op.edit.rounds);
      const a = num(op.edit.amount);
      owned = owned.map((o) => {
        if (o.entryId !== op.edit!.entryId) return o;
        const next: Owned = { ...o };
        if (r && r > 0) next.rounds = Math.round(r); else delete next.rounds;
        if (a !== null) next.amount = a; else delete next.amount;
        return next;
      });
    }
    const { error } = await supabase.from("characters").update({ rule_owned: owned, updated_at: new Date().toISOString() }).eq("id", characterId);
    if (error) return { error: await errText(error) };
  }
  paths(campaignId);
  return {};
}

/**
 * GM: a flashbang, a gas cloud…: statuses on several characters at once
 * (the saves already rolled on the page), with a line in the hit log each.
 */
export async function applyStatuses(campaignId: string, input: { targets: { characterId: string; adds: StatusAdd[]; summary: string }[] }): Promise<{ error?: string }> {
  const { supabase } = await requireUser();
  const { entries } = await loadEntries(supabase, campaignId);
  for (const tg of (Array.isArray(input.targets) ? input.targets : []).slice(0, 40)) {
    if (!isUuid(tg.characterId)) continue;
    const e = await putStatuses(supabase, campaignId, tg.characterId, Array.isArray(tg.adds) ? tg.adds : [], entries);
    if (e) return { error: e };
    if (tg.summary) {
      await supabase.from("dcs_hits").insert({ campaign_id: campaignId, character_id: tg.characterId, target_name: "", summary: String(tg.summary).slice(0, 500), detail: { statuses: tg.adds } });
    }
  }
  paths(campaignId);
  return {};
}

