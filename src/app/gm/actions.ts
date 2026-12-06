"use server";

import { revalidatePath } from "next/cache";
import { getT } from "@/i18n/server";
import { requireUser } from "@/lib/auth";
import type { FormState } from "@/lib/form-state";
import type { Role } from "@/lib/types";

// The GM side's actions. Row Level Security and the set_member_role()
// function decide who may do what; these only shape input and report errors.

function code(prefix = "") {
  return prefix + crypto.randomUUID().replace(/-/g, "").slice(0, prefix ? 12 : 10);
}

export async function newInviteCode(campaignId: string) {
  const { supabase } = await requireUser();
  await supabase.from("campaigns").update({ invite_code: code() }).eq("id", campaignId);
  revalidatePath(`/gm/${campaignId}`);
}

export async function newObserverCode(campaignId: string) {
  const { supabase } = await requireUser();
  await supabase.from("campaign_secrets").update({ observer_code: code("obs-") }).eq("campaign_id", campaignId);
  revalidatePath(`/gm/${campaignId}`);
}

export async function setMemberRole(campaignId: string, userId: string, _prev: FormState, formData: FormData): Promise<FormState> {
  const { supabase } = await requireUser();
  const role = String(formData.get("role") ?? "") as Role;
  if (!["gm", "player", "observer"].includes(role)) return { error: (await getT())("Pick a role.") };
  const { error } = await supabase.rpc("set_member_role", { cid: campaignId, member: userId, new_role: role });
  if (error) return { error: error.message };
  revalidatePath(`/gm/${campaignId}`);
  return { ok: true };
}

export async function removeMember(campaignId: string, userId: string, _prev?: FormState): Promise<FormState> {
  const { supabase } = await requireUser();
  const { data, error } = await supabase
    .from("campaign_members")
    .delete()
    .eq("campaign_id", campaignId)
    .eq("user_id", userId)
    .select("user_id");
  if (error) return { error: error.message };
  if (!data?.length) return { error: (await getT())("Could not remove this member.") };
  revalidatePath(`/gm/${campaignId}`);
  return { ok: true };
}

export async function updateCampaign(campaignId: string, _prev: FormState, formData: FormData): Promise<FormState> {
  const { supabase } = await requireUser();
  const name = String(formData.get("name") ?? "").trim().slice(0, 100);
  const description = String(formData.get("description") ?? "").trim();
  if (!name) return { error: (await getT())("Give the campaign a name.") };
  const { error } = await supabase.from("campaigns").update({ name, description }).eq("id", campaignId);
  if (error) return { error: error.message };
  revalidatePath(`/gm/${campaignId}`);
  revalidatePath(`/campaigns/${campaignId}`);
  return { ok: true };
}
