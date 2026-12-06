"use server";

import { revalidatePath } from "next/cache";
import { getT } from "@/i18n/server";
import { requireUser } from "@/lib/auth";
import type { FormState } from "@/lib/form-state";
import type { QuestStatus } from "@/lib/types";

export type { FormState };

// Row Level Security decides who may write quests (the campaign's GMs) and
// who sees them (players only the shared ones). Player notes are owner-only.

const STATUSES: QuestStatus[] = ["open", "done", "failed"];
const UUID = /^[0-9a-f-]{36}$/;

function fields(formData: FormData) {
  const status = String(formData.get("status") ?? "open") as QuestStatus;
  const npc = String(formData.get("npc_id") ?? "");
  return {
    title: String(formData.get("title") ?? "").trim().slice(0, 200),
    description: String(formData.get("description") ?? "").slice(0, 20000),
    status: STATUSES.includes(status) ? status : "open",
    npc_id: UUID.test(npc) ? npc : null,
    visible_to_players: formData.get("visible_to_players") === "on",
  };
}

function refresh(campaignId: string) {
  revalidatePath(`/campaigns/${campaignId}`, "layout");
  revalidatePath(`/gm/${campaignId}`);
}

export async function createQuest(campaignId: string, _prev: FormState, formData: FormData): Promise<FormState> {
  const { supabase, userId } = await requireUser();
  const quest = fields(formData);
  if (!quest.title) return { error: (await getT())("Give the quest a title.") };
  const { error } = await supabase.from("quests").insert({ ...quest, campaign_id: campaignId, created_by: userId });
  if (error) return { error: error.message };
  refresh(campaignId);
  return { ok: true };
}

export async function updateQuest(campaignId: string, questId: string, _prev: FormState, formData: FormData): Promise<FormState> {
  const { supabase } = await requireUser();
  const quest = fields(formData);
  if (!quest.title) return { error: (await getT())("Give the quest a title.") };
  const { data, error } = await supabase
    .from("quests")
    .update({ ...quest, updated_at: new Date().toISOString() })
    .eq("id", questId)
    .select("id");
  if (error) return { error: error.message };
  if (!data?.length) return { error: (await getT())("Only the GM can change quests.") };
  refresh(campaignId);
  return { ok: true };
}

export async function setQuestStatus(campaignId: string, questId: string, status: QuestStatus) {
  const { supabase } = await requireUser();
  if (!STATUSES.includes(status)) return;
  await supabase.from("quests").update({ status, updated_at: new Date().toISOString() }).eq("id", questId);
  refresh(campaignId);
}

export async function setQuestVisibility(campaignId: string, questId: string, visible: boolean) {
  const { supabase } = await requireUser();
  await supabase.from("quests").update({ visible_to_players: visible, updated_at: new Date().toISOString() }).eq("id", questId);
  refresh(campaignId);
}

export async function deleteQuest(campaignId: string, questId: string) {
  const { supabase } = await requireUser();
  await supabase.from("quests").delete().eq("id", questId);
  refresh(campaignId);
}

/** A player's own notes for this campaign (one text, saved whole). */
export async function savePlayerNotes(campaignId: string, _prev: FormState, formData: FormData): Promise<FormState> {
  const { supabase, userId } = await requireUser();
  const body = String(formData.get("body") ?? "").slice(0, 50000);
  const { error } = await supabase
    .from("player_notes")
    .upsert({ campaign_id: campaignId, user_id: userId, body, updated_at: new Date().toISOString() });
  if (error) return { error: error.message };
  revalidatePath(`/campaigns/${campaignId}/overview`);
  return { ok: true };
}
