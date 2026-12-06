"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth";

// The notebook's pages belong to one user each: Row Level Security lets only
// the owner read or change them. Saving happens in the browser straight to
// Supabase (drawings are too big for a server action); these create and delete.

export async function createNotebookPage(campaignId: string) {
  const { supabase, userId } = await requireUser();
  const { data, error } = await supabase
    .from("notebook_pages")
    .insert({ campaign_id: campaignId, user_id: userId })
    .select("id")
    .single();
  if (error || !data) redirect(`/campaigns/${campaignId}/notebook?error=${encodeURIComponent(error?.message ?? "?")}`);
  revalidatePath(`/campaigns/${campaignId}/notebook`);
  redirect(`/campaigns/${campaignId}/notebook/${data.id}`);
}

export async function deleteNotebookPage(campaignId: string, pageId: string) {
  const { supabase } = await requireUser();
  await supabase.from("notebook_pages").delete().eq("id", pageId);
  revalidatePath(`/campaigns/${campaignId}/notebook`);
  redirect(`/campaigns/${campaignId}/notebook`);
}

/** Called by the editor after it saved, so the page list is fresh. */
export async function notebookSaved(campaignId: string) {
  revalidatePath(`/campaigns/${campaignId}/notebook`);
}
