"use server";

import { revalidatePath } from "next/cache";
import { getT } from "@/i18n/server";
import { requireUser } from "@/lib/auth";
import type { FormState } from "@/lib/form-state";

export type { FormState };

function str(formData: FormData, key: string): string {
  return String(formData.get(key) ?? "").trim();
}

// Row Level Security in Supabase decides who may do what; these actions
// only shape the input and report errors.

export async function createLoreEntry(campaignId: string, _prev: FormState, formData: FormData): Promise<FormState> {
  const { supabase, userId } = await requireUser();
  const title = str(formData, "title");
  if (!title) return { error: (await getT())("Give the entry a title.") };
  const { error } = await supabase.from("lore_entries").insert({
    campaign_id: campaignId,
    title,
    body: String(formData.get("body") ?? ""),
    visible_to_players: formData.get("visible_to_players") === "on",
    created_by: userId,
  });
  if (error) return { error: error.message };
  revalidatePath(`/campaigns/${campaignId}`, "layout");
  revalidatePath(`/gm/${campaignId}`);
  return { ok: true };
}

export async function setLoreVisibility(campaignId: string, loreId: string, visible: boolean) {
  const { supabase } = await requireUser();
  await supabase
    .from("lore_entries")
    .update({ visible_to_players: visible, updated_at: new Date().toISOString() })
    .eq("id", loreId);
  revalidatePath(`/campaigns/${campaignId}`, "layout");
  revalidatePath(`/gm/${campaignId}`);
}

export async function deleteLoreEntry(campaignId: string, loreId: string) {
  const { supabase } = await requireUser();
  await supabase.from("lore_entries").delete().eq("id", loreId);
  revalidatePath(`/campaigns/${campaignId}`, "layout");
  revalidatePath(`/gm/${campaignId}`);
}
