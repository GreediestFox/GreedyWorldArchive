import type { SupabaseClient } from "@supabase/supabase-js";
import { cache } from "react";
import { signedLinks } from "@/lib/signed-links";
import type { RuleEntry } from "./types";

/** Every rules entry of a campaign (RLS: members read, GM writes). Read once per page load. */
export const loadEntries = cache(async (supabase: SupabaseClient, campaignId: string) => {
  const { data, error } = await supabase
    .from("rule_entries")
    .select("*")
    .eq("campaign_id", campaignId)
    .order("kind")
    .order("sort")
    .order("name")
    .returns<RuleEntry[]>();
  return { entries: (data ?? []).map(normalize), missing: !!error };
});

export function normalize(e: RuleEntry): RuleEntry {
  return {
    ...e,
    max_value: e.max_value === null || e.max_value === undefined ? null : Number(e.max_value),
    effects: Array.isArray(e.effects) ? e.effects : [],
    milestones: Array.isArray(e.milestones) ? e.milestones : [],
    tags: e.tags ?? [],
    data: e.data ?? {},
    // Missing before migration 0014.
    reqs: Array.isArray(e.reqs) ? e.reqs : [],
    unlocks: Array.isArray(e.unlocks) ? e.unlocks : [],
    modifier: e.modifier ?? "",
    // Missing before migration 0015.
    dcs: e.dcs && typeof e.dcs === "object" ? e.dcs : {},
    // Missing before migration 0019.
    applies: Array.isArray(e.applies) ? e.applies : [],
  };
}

/** Signed links for icons, by path. */
export async function iconLinks(supabase: SupabaseClient, entries: Pick<RuleEntry, "icon_path">[]) {
  const links = await signedLinks(supabase, entries.map((e) => e.icon_path).filter((p): p is string => !!p));
  return Object.fromEntries(links) as Record<string, string>;
}
