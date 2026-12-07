"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getT } from "@/i18n/server";
import { requireUser } from "@/lib/auth";
import type { FormState } from "@/lib/form-state";
import { DEFAULT_LAYOUT, cleanLayout, type SheetLayout } from "./templates";

// Sheet templates are the GM's: Row Level Security (is_campaign_gm, so a
// locked GM side can't write either) decides; these shape input and report.

export async function createTemplate(campaignId: string, _prev: FormState, formData: FormData): Promise<FormState> {
  const t = await getT();
  const { supabase } = await requireUser();
  const name = String(formData.get("name") ?? "").trim().slice(0, 80);
  if (!name) return { error: t("Give the sheet a name.") };
  const { data, error } = await supabase
    .from("sheet_templates")
    .insert({ campaign_id: campaignId, name, layout: DEFAULT_LAYOUT, published: false })
    .select("id")
    .single();
  if (error) return { error: error.code === "23505" ? t("A sheet with that name already exists.") : error.message };
  revalidatePath(`/gm/${campaignId}`);
  redirect(`/gm/${campaignId}/sheets/${data.id}`);
}

export async function saveTemplate(
  campaignId: string,
  templateId: string,
  input: { name: string; description: string; published: boolean; layout: SheetLayout },
): Promise<{ error?: string; layout?: SheetLayout }> {
  const t = await getT();
  const { supabase } = await requireUser();
  const name = String(input.name ?? "").trim().slice(0, 80);
  if (!name) return { error: t("Give the sheet a name.") };
  const layout = cleanLayout(input.layout);
  const { data, error } = await supabase
    .from("sheet_templates")
    .update({
      name,
      description: String(input.description ?? "").slice(0, 2000),
      published: Boolean(input.published),
      layout,
      updated_at: new Date().toISOString(),
    })
    .eq("id", templateId)
    .eq("campaign_id", campaignId)
    .select("id");
  if (error) return { error: error.code === "23505" ? t("A sheet with that name already exists.") : error.message };
  if (!data?.length) return { error: t("Only the GM can change character sheets.") };
  revalidatePath(`/gm/${campaignId}`);
  revalidatePath(`/campaigns/${campaignId}`, "layout");
  return { layout };
}

export async function deleteTemplate(campaignId: string, templateId: string) {
  const { supabase } = await requireUser();
  await supabase.from("sheet_templates").delete().eq("id", templateId).eq("campaign_id", campaignId);
  revalidatePath(`/gm/${campaignId}`);
  revalidatePath(`/campaigns/${campaignId}`, "layout");
  redirect(`/gm/${campaignId}#sheets`);
}
