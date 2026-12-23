import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { getGmLock } from "@/lib/gm-lock";
import type { Campaign, Role } from "@/lib/types";

export type Member = { user_id: string; role: Role; profiles: { display_name: string } | null };

/** Loads the campaign and its members for any campaign page, or 404s. */
export async function loadCampaign(campaignId: string, next: string) {
  const { supabase, userId } = await requireUser(next);
  const [campaignRes, membersRes, lock] = await Promise.all([
    supabase.from("campaigns").select("*").eq("id", campaignId).maybeSingle<Campaign>(),
    supabase
      .from("campaign_members")
      .select("user_id, role, profiles(display_name)")
      .eq("campaign_id", campaignId)
      .returns<Member[]>(),
    // Only matters for GMs, but asking together saves them a second trip to the database.
    getGmLock(supabase),
  ]);
  const campaign = campaignRes.data;
  if (!campaign) notFound();
  const members = membersRes.data ?? [];
  const memberRole: Role | null = members.find((m) => m.user_id === userId)?.role ?? null;
  // A GM whose GM side is locked on this login acts as a player everywhere;
  // the database enforces the same (is_campaign_gm() is false while locked).
  const gmLocked = memberRole === "gm" && !lock.unlocked;
  const role: Role | null = gmLocked ? "player" : memberRole;
  const isGm = role === "gm";
  // The GM's tablet: reads everything the GM reads, changes nothing.
  const isObserver = role === "observer";
  // GMs and observers see hidden things, so they get the "GM only" badges.
  const seesAll = isGm || isObserver;
  const nameOf = (uid: string) => members.find((m) => m.user_id === uid)?.profiles?.display_name || "Unknown";
  return { supabase, userId, campaign, role, gmLocked, isGm, isObserver, seesAll, nameOf, members };
}
