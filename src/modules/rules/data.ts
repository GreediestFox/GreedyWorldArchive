import type { SupabaseClient } from "@supabase/supabase-js";
import { STORAGE_BUCKET } from "@/lib/supabase/env";
import type { RuleEntry } from "./types";

/** Every rules entry of a campaign (RLS: members read, GM writes). */
export async function loadEntries(supabase: SupabaseClient, campaignId: string) {
  const { data, error } = await supabase
    .from("rule_entries")
    .select("*")
    .eq("campaign_id", campaignId)
    .order("kind")
    .order("sort")
    .order("name")
    .returns<RuleEntry[]>();
  return { entries: (data ?? []).map(normalize), missing: !!error };
}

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
  const paths = [...new Set(entries.map((e) => e.icon_path).filter((p): p is string => !!p))];
  const links: Record<string, string> = {};
  if (!paths.length) return links;
  const { data } = await supabase.storage.from(STORAGE_BUCKET).createSignedUrls(paths, 60 * 60);
  for (const s of data ?? []) if (s.path && s.signedUrl) links[s.path] = s.signedUrl;
  return links;
}

/** The entries a sheet template uses (all, or those with one of its tags). Factions (flags on gear) and statuses always come along. */
export function entriesForLayout<E extends { tags: string[]; kind?: string }>(entries: E[], layout: { rules?: { mode: string; tags: string[] } } | null | undefined): E[] {
  const r = layout?.rules;
  if (!r || r.mode !== "tags") return entries;
  return entries.filter((e) => e.kind === "faction" || e.kind === "status" || e.tags.some((tg) => r.tags.includes(tg)));
}
