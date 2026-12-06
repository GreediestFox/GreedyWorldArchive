"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { STORAGE_BUCKET } from "@/lib/supabase/env";
import { ABILITIES, type Ability } from "@/lib/types";

export type FormState = { error?: string; ok?: boolean };

function str(formData: FormData, key: string): string {
  return String(formData.get(key) ?? "").trim();
}

function int(formData: FormData, key: string, fallback: number, min: number, max: number): number {
  const n = Number.parseInt(String(formData.get(key) ?? ""), 10);
  if (Number.isNaN(n)) return fallback;
  return Math.min(max, Math.max(min, n));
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

function characterFields(formData: FormData) {
  const abilities = Object.fromEntries(
    ABILITIES.map((a) => [a, int(formData, `ability_${a}`, 10, 1, 30)]),
  ) as Record<Ability, number>;
  return {
    name: str(formData, "name"),
    ancestry: str(formData, "ancestry"),
    class_name: str(formData, "class_name"),
    level: int(formData, "level", 1, 1, 20),
    hp_current: int(formData, "hp_current", 10, -999, 9999),
    hp_max: int(formData, "hp_max", 10, 1, 9999),
    armor_class: int(formData, "armor_class", 10, 0, 99),
    abilities,
    notes: String(formData.get("notes") ?? ""),
  };
}

export async function createCharacter(campaignId: string, _prev: FormState, formData: FormData): Promise<FormState> {
  const { supabase, userId } = await requireUser();
  const fields = characterFields(formData);
  if (!fields.name) return { error: "Give your character a name." };
  const { data, error } = await supabase
    .from("characters")
    .insert({ ...fields, campaign_id: campaignId, owner_id: userId })
    .select("id")
    .single();
  if (error) return { error: error.message };
  redirect(`/campaigns/${campaignId}/characters/${data.id}`);
}

export async function updateCharacter(
  campaignId: string,
  characterId: string,
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const { supabase } = await requireUser();
  const fields = characterFields(formData);
  if (!fields.name) return { error: "The character needs a name." };
  const { data, error } = await supabase
    .from("characters")
    .update({ ...fields, updated_at: new Date().toISOString() })
    .eq("id", characterId)
    .select("id");
  if (error) return { error: error.message };
  if (!data?.length) return { error: "You can only edit your own characters." };
  revalidatePath(`/campaigns/${campaignId}`);
  revalidatePath(`/campaigns/${campaignId}/characters/${characterId}`);
  return { ok: true };
}

export async function deleteCharacter(campaignId: string, characterId: string) {
  const { supabase } = await requireUser();
  await supabase.from("characters").delete().eq("id", characterId);
  redirect(`/campaigns/${campaignId}`);
}
