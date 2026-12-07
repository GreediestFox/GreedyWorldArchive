"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getT } from "@/i18n/server";
import { requireUser } from "@/lib/auth";
import { cleanPlayPatch, sheetFromForm } from "@/modules/characters/character-input";
import { STORAGE_BUCKET } from "@/lib/supabase/env";
import type { Character } from "@/lib/types";

import type { FormState } from "@/lib/form-state";

export type { FormState };

// Row Level Security decides who may write a character (its owner or the
// GM); these actions shape the input and report errors.

export async function createCharacter(campaignId: string, _prev: FormState, formData: FormData): Promise<FormState> {
  const { supabase, userId } = await requireUser();
  const fields = sheetFromForm(formData);
  if (!fields.name) return { error: (await getT())("Give your character a name.") };
  // The sheet template picked first; it must be one this campaign offers.
  const templateId = String(formData.get("template_id") ?? "") || null;
  if (templateId) {
    const { data: tpl } = await supabase
      .from("sheet_templates").select("id").eq("id", templateId).eq("campaign_id", campaignId).maybeSingle();
    if (!tpl) return { error: (await getT())("That character sheet is not available.") };
  }
  const { data, error } = await supabase
    .from("characters")
    .insert({ ...fields, template_id: templateId, hp_current: fields.hp_max, campaign_id: campaignId, owner_id: userId })
    .select("id")
    .single();
  if (error) return { error: error.message };
  revalidatePath(`/campaigns/${campaignId}`, "layout");
  redirect(`/campaigns/${campaignId}/characters/${data.id}`);
}

export async function updateCharacterSheet(
  campaignId: string,
  characterId: string,
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const { supabase } = await requireUser();
  const fields = sheetFromForm(formData);
  if (!fields.name) return { error: (await getT())("The character needs a name.") };
  const { data, error } = await supabase
    .from("characters")
    .update({ ...fields, updated_at: new Date().toISOString() })
    .eq("id", characterId)
    .eq("campaign_id", campaignId)
    .select("id");
  if (error) return { error: error.message };
  if (!data?.length) return { error: (await getT())("You can only edit your own characters.") };
  revalidatePath(`/campaigns/${campaignId}`, "layout");
  redirect(`/campaigns/${campaignId}/characters/${characterId}`);
}

/** One small change from the sheet during play (HP, inventory, slots...). */
export async function patchCharacter(
  campaignId: string,
  characterId: string,
  patch: Record<string, unknown>,
): Promise<{ error?: string; character?: Character }> {
  const { supabase } = await requireUser();
  const { data: current } = await supabase
    .from("characters")
    .select("hp_max, level")
    .eq("id", characterId)
    .eq("campaign_id", campaignId)
    .maybeSingle();
  if (!current) return { error: (await getT())("Character not found.") };
  const clean = cleanPlayPatch(patch, current);
  if (!Object.keys(clean).length) return {};
  const { data, error } = await supabase
    .from("characters")
    .update({ ...clean, updated_at: new Date().toISOString() })
    .eq("id", characterId)
    .select("*")
    .returns<Character[]>();
  if (error) return { error: error.message };
  if (!data?.length) return { error: (await getT())("You can only edit your own characters.") };
  revalidatePath(`/campaigns/${campaignId}`);
  return { character: data[0] };
}

/** Called after the browser uploaded a token picture to storage. */
export async function setCharacterToken(
  campaignId: string,
  characterId: string,
  path: string | null,
): Promise<{ error?: string }> {
  const { supabase } = await requireUser();
  if (path && !path.startsWith(`${campaignId}/characters/tokens/${characterId}-`)) {
    return { error: (await getT())("Unexpected upload path.") };
  }
  const { data: before } = await supabase
    .from("characters")
    .select("token_image_path")
    .eq("id", characterId)
    .maybeSingle();
  const { data, error } = await supabase
    .from("characters")
    .update({ token_image_path: path, updated_at: new Date().toISOString() })
    .eq("id", characterId)
    .select("id");
  if (error) return { error: error.message };
  if (!data?.length) return { error: (await getT())("You can only edit your own characters.") };
  const old = before?.token_image_path;
  if (old && old !== path) await supabase.storage.from(STORAGE_BUCKET).remove([old]);
  revalidatePath(`/campaigns/${campaignId}`, "layout");
  return {};
}

export async function deleteCharacter(campaignId: string, characterId: string) {
  const { supabase } = await requireUser();
  const { data } = await supabase
    .from("characters")
    .select("token_image_path")
    .eq("id", characterId)
    .maybeSingle();
  if (data?.token_image_path) await supabase.storage.from(STORAGE_BUCKET).remove([data.token_image_path]);
  await supabase.from("characters").delete().eq("id", characterId);
  revalidatePath(`/campaigns/${campaignId}/characters`);
  redirect(`/campaigns/${campaignId}/characters`);
}
