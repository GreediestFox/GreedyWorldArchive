"use server";

import { redirect } from "next/navigation";
import { getT } from "@/i18n/server";
import { requireUser } from "@/lib/auth";

export type FormState = { error?: string };

export async function createCampaign(_prev: FormState, formData: FormData): Promise<FormState> {
  const { supabase, userId } = await requireUser();
  const name = String(formData.get("name") ?? "").trim();
  const description = String(formData.get("description") ?? "").trim();
  if (!name) return { error: (await getT())("Give the campaign a name.") };

  const { data, error } = await supabase
    .from("campaigns")
    .insert({ name, description, created_by: userId })
    .select("id")
    .single();
  if (error) return { error: error.message };
  redirect(`/campaigns/${data.id}`);
}

export async function joinCampaign(_prev: FormState, formData: FormData): Promise<FormState> {
  const { supabase } = await requireUser();
  const code = String(formData.get("code") ?? "").trim();
  if (!code) return { error: (await getT())("Enter an invite code.") };

  const { data, error } = await supabase.rpc("join_campaign", { code });
  if (error) return { error: error.message };
  redirect(`/campaigns/${data as string}`);
}
