"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getT } from "@/i18n/server";
import { requireUser } from "@/lib/auth";
import type { FormState } from "@/lib/form-state";
import { cleanEntryInput, KIND_SET, type RuleKind } from "./types";

// The rules database is the GM's: Row Level Security (is_campaign_gm, so a
// locked GM side can't write either) decides; these shape input and report.

function paths(campaignId: string, entryId?: string) {
  revalidatePath(`/gm/${campaignId}`);
  revalidatePath(`/campaigns/${campaignId}/rules`);
  if (entryId) revalidatePath(`/campaigns/${campaignId}/rules/${entryId}`);
}

export async function createEntry(campaignId: string, _prev: FormState, formData: FormData): Promise<FormState> {
  const t = await getT();
  const { supabase } = await requireUser();
  const name = String(formData.get("name") ?? "").trim().slice(0, 80);
  const kind = String(formData.get("kind") ?? "skill") as RuleKind;
  if (!name) return { error: t("Give the entry a name.") };
  if (!KIND_SET.has(kind)) return { error: t("Pick a kind.") };
  const { data, error } = await supabase
    .from("rule_entries")
    .insert({ campaign_id: campaignId, kind, name, ref: name, max_value: kind === "skill" ? 20 : null })
    .select("id")
    .single();
  if (error) return { error: error.code === "23505" ? t("That reference name is already taken.") : error.message };
  paths(campaignId);
  redirect(`/gm/${campaignId}/rules/${data.id}`);
}

export async function saveEntry(
  campaignId: string,
  entryId: string,
  input: Record<string, unknown> & { full_desc?: string; icon_path?: string | null },
): Promise<{ error?: string }> {
  const t = await getT();
  const { supabase } = await requireUser();
  const clean = cleanEntryInput(input);
  if (!clean.name) return { error: t("Give the entry a name.") };
  const icon = input.icon_path ? String(input.icon_path) : null;
  if (icon && !icon.startsWith(`${campaignId}/rules/`)) return { error: t("That picture can't be used.") };
  const { data, error } = await supabase
    .from("rule_entries")
    .update({ ...clean, icon_path: icon, updated_at: new Date().toISOString() })
    .eq("id", entryId)
    .eq("campaign_id", campaignId)
    .select("id");
  if (error) return { error: error.code === "23505" ? t("That reference name is already taken.") : error.message };
  if (!data?.length) return { error: t("Only the GM can change the rules.") };
  const { error: e2 } = await supabase
    .from("rule_entry_details")
    .upsert({ entry_id: entryId, campaign_id: campaignId, full_desc: String(input.full_desc ?? "").slice(0, 20000) });
  if (e2) return { error: e2.message };
  paths(campaignId, entryId);
  return {};
}

export async function deleteEntry(campaignId: string, entryId: string) {
  const { supabase } = await requireUser();
  await supabase.from("rule_entries").delete().eq("id", entryId).eq("campaign_id", campaignId);
  paths(campaignId);
  redirect(`/campaigns/${campaignId}/rules`);
}
