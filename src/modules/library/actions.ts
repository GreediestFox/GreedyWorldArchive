"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getT } from "@/i18n/server";
import { requireUser } from "@/lib/auth";
import { parseTags } from "@/modules/library/files";
import { STORAGE_BUCKET } from "@/lib/supabase/env";
import { isFileKind } from "@/lib/types";
import type { FormState } from "@/lib/form-state";

// Row Level Security decides who may change a file (the GM, or whoever
// uploaded it); these actions shape the input and report errors.

export async function updateFileDetails(
  campaignId: string,
  fileId: string,
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const { supabase } = await requireUser();
  const title = String(formData.get("title") ?? "").trim();
  if (!title) return { error: (await getT())("The file needs a title.") };
  const kind = formData.get("kind");
  if (!isFileKind(kind)) return { error: (await getT())("Choose a type.") };

  const changes: Record<string, unknown> = {
    title: title.slice(0, 200),
    kind,
    tags: parseTags(String(formData.get("tags") ?? "")),
    description: String(formData.get("description") ?? "").trim().slice(0, 2000),
    updated_at: new Date().toISOString(),
  };
  // Only the GM's form shows the visibility box.
  if (formData.has("has_visibility")) {
    changes.visible_to_players = formData.get("visible_to_players") === "on";
  }

  const { data, error } = await supabase.from("files").update(changes).eq("id", fileId).select("id");
  if (error) return { error: error.message };
  if (!data?.length) return { error: (await getT())("Only the GM or the uploader can change this file.") };
  revalidatePath(`/campaigns/${campaignId}`, "layout");
  return { ok: true };
}

export async function deleteLibraryFile(campaignId: string, fileId: string, storagePath: string) {
  const { supabase } = await requireUser();
  // Remove the stored object first: its read access depends on the row.
  await supabase.storage.from(STORAGE_BUCKET).remove([storagePath]);
  await supabase.from("files").delete().eq("id", fileId);
  revalidatePath(`/campaigns/${campaignId}`, "layout");
  redirect(`/campaigns/${campaignId}/library`);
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
