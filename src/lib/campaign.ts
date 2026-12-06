import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import type { Campaign, Role } from "@/lib/types";

export type Member = { user_id: string; role: Role; profiles: { display_name: string } | null };

/** Loads the campaign and its members for any campaign page, or 404s. */
export async function loadCampaign(campaignId: string, next: string) {
  const { supabase, userId } = await requireUser(next);
  const [campaignRes, membersRes] = await Promise.all([
    supabase.from("campaigns").select("*").eq("id", campaignId).maybeSingle<Campaign>(),
    supabase
      .from("campaign_members")
      .select("user_id, role, profiles(display_name)")
      .eq("campaign_id", campaignId)
      .returns<Member[]>(),
  ]);
  const campaign = campaignRes.data;
  if (!campaign) notFound();
  const members = membersRes.data ?? [];
  const isGm = members.some((m) => m.user_id === userId && m.role === "gm");
  const nameOf = (uid: string) => members.find((m) => m.user_id === uid)?.profiles?.display_name || "Unknown";
  return { supabase, userId, campaign, isGm, nameOf, members };
}
