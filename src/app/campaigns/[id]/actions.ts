"use server";

import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/auth";
import { STORAGE_BUCKET } from "@/lib/supabase/env";

export type FormState = { error?: string; ok?: boolean };

function str(formData: FormData, key: string): string {
  return String(formData.get(key) ?? "").trim();
}

// Row Level Security in Supabase decides who may do what; these actions
// only shape the input and report errors.

export async function createLoreEntry(campaignId: string, _prev: FormState, formData: FormData): Promise<FormState> {
  const { supabase, userId } = await requireUser();
  const title = str(formData, "title");
  if (!title) return { error: "Give the entry a title." };
  const { error } = await supabase.from("lore_entries").insert({
    campaign_id: campaignId,
    title,
    body: String(formData.get("body") ?? ""),
    visible_to_players: formData.get("visible_to_players") === "on",
    created_by: userId,
  });
  if (error) return { error: error.message };
  revalidatePath(`/campaigns/${campaignId}`);
  return { ok: true };
}

export async function setLoreVisibility(campaignId: string, loreId: string, visible: boolean) {
  const { supabase } = await requireUser();
  await supabase
    .from("lore_entries")
    .update({ visible_to_players: visible, updated_at: new Date().toISOString() })
    .eq("id", loreId);
  revalidatePath(`/campaigns/${campaignId}`);
}

export async function deleteLoreEntry(campaignId: string, loreId: string) {
  const { supabase } = await requireUser();
  await supabase.from("lore_entries").delete().eq("id", loreId);
  revalidatePath(`/campaigns/${campaignId}`);
}

export async function setFileVisibility(campaignId: string, fileId: string, visible: boolean) {
  const { supabase } = await requireUser();
  await supabase.from("files").update({ visible_to_players: visible }).eq("id", fileId);
  // "layout" also refreshes the library pages under this campaign.
  revalidatePath(`/campaigns/${campaignId}`, "layout");
}

export async function deleteFile(campaignId: string, fileId: string, storagePath: string) {
  const { supabase } = await requireUser();
  // Remove the stored object first: its read access depends on the row.
  await supabase.storage.from(STORAGE_BUCKET).remove([storagePath]);
  await supabase.from("files").delete().eq("id", fileId);
  revalidatePath(`/campaigns/${campaignId}`, "layout");
}
