"use server";

import { revalidatePath } from "next/cache";
import { getT } from "@/i18n/server";
import { requireUser } from "@/lib/auth";
import type { FormState } from "@/lib/form-state";

export type { FormState };

// Row Level Security decides who may write notes (only the campaign's GMs);
// these actions shape the input and report errors.

function fields(formData: FormData) {
  const title = String(formData.get("title") ?? "").trim().slice(0, 200);
  const date = String(formData.get("session_date") ?? "").trim();
  return {
    title,
    body: String(formData.get("body") ?? ""),
    session_date: /^\d{4}-\d{2}-\d{2}$/.test(date) ? date : null,
  };
}

function refresh(campaignId: string) {
  revalidatePath(`/campaigns/${campaignId}/notes`);
  revalidatePath(`/gm/${campaignId}`);
}

export async function createNote(campaignId: string, _prev: FormState, formData: FormData): Promise<FormState> {
  const { supabase, userId } = await requireUser();
  const note = fields(formData);
  if (!note.title) return { error: (await getT())("Give the note a title.") };
  const { error } = await supabase.from("session_notes").insert({ ...note, campaign_id: campaignId, created_by: userId });
  if (error) return { error: error.message };
  refresh(campaignId);
  return { ok: true };
}

export async function updateNote(campaignId: string, noteId: string, _prev: FormState, formData: FormData): Promise<FormState> {
  const { supabase } = await requireUser();
  const note = fields(formData);
  if (!note.title) return { error: (await getT())("Give the note a title.") };
  const { data, error } = await supabase
    .from("session_notes")
    .update({ ...note, updated_at: new Date().toISOString() })
    .eq("id", noteId)
    .select("id");
  if (error) return { error: error.message };
  if (!data?.length) return { error: (await getT())("Only the GM can change notes.") };
  refresh(campaignId);
  return { ok: true };
}

export async function deleteNote(campaignId: string, noteId: string) {
  const { supabase } = await requireUser();
  await supabase.from("session_notes").delete().eq("id", noteId);
  refresh(campaignId);
}
