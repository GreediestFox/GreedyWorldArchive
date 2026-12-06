"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/auth";
import { STORAGE_BUCKET } from "@/lib/supabase/env";

// Row Level Security decides who may do this; only GMs can.

export async function setCreatureVisibility(campaignId: string, creatureId: string, visible: boolean) {
  const { supabase } = await requireUser();
  await supabase.from("creatures").update({ visible_to_players: visible }).eq("id", creatureId);
  revalidatePath(`/campaigns/${campaignId}/bestiary`, "layout");
}

export async function duplicateCreature(campaignId: string, creatureId: string) {
  const { supabase } = await requireUser();
  const { data: c } = await supabase.from("creatures").select("*").eq("id", creatureId).single();
  if (!c) return;
  const { id: _id, created_at: _c, updated_at: _u, created_by: _b, ...rest } = c;
  void _id; void _c; void _u; void _b;
  const { data: copy } = await supabase
    .from("creatures")
    .insert({ ...rest, name: `${c.name} (copy)`.slice(0, 100), visible_to_players: false })
    .select("id")
    .single();
  if (copy) redirect(`/campaigns/${campaignId}/bestiary/${copy.id}/edit`);
}

export async function deleteCreature(campaignId: string, creatureId: string) {
  const { supabase } = await requireUser();
  const { data: c } = await supabase.from("creatures").select("token_image_path, source_pdf_path").eq("id", creatureId).single();
  const { error } = await supabase.from("creatures").delete().eq("id", creatureId);
  if (!error && c) {
    // A source PDF can be shared by several creatures from one import.
    const paths: string[] = [];
    if (c.token_image_path) paths.push(c.token_image_path);
    if (c.source_pdf_path) {
      const { count } = await supabase
        .from("creatures")
        .select("id", { count: "exact", head: true })
        .eq("source_pdf_path", c.source_pdf_path);
      if (!count) paths.push(c.source_pdf_path);
    }
    if (paths.length) await supabase.storage.from(STORAGE_BUCKET).remove(paths);
  }
  revalidatePath(`/campaigns/${campaignId}/bestiary`);
  redirect(`/campaigns/${campaignId}/bestiary`);
}
