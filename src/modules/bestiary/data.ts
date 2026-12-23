import { notFound } from "next/navigation";
import type { Creature } from "@/modules/bestiary/statblock";
import { signedLinks } from "@/lib/signed-links";
import { loadCampaign } from "@/lib/campaign";

/** Loads one creature of the campaign with a link to its token picture, or 404s. */
export async function loadCreature(campaignId: string, creatureId: string, next: string) {
  const ctx = await loadCampaign(campaignId, next);
  const { data: creature } = await ctx.supabase
    .from("creatures")
    .select("*")
    .eq("id", creatureId)
    .eq("campaign_id", campaignId)
    .maybeSingle<Creature>();
  if (!creature) notFound();
  const paths = [creature.token_image_path, creature.source_pdf_path].filter((p): p is string => !!p);
  const links = await signedLinks(ctx.supabase, paths);
  return {
    ...ctx,
    creature,
    tokenUrl: creature.token_image_path ? (links.get(creature.token_image_path) ?? null) : null,
    sourceUrl: creature.source_pdf_path ? (links.get(creature.source_pdf_path) ?? null) : null,
  };
}
