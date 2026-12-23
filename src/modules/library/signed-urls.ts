import type { CampaignContext } from "@/modules/types";
import { signedLinks } from "@/lib/signed-links";

/** The bucket is private: hand out signed links, keyed by storage path. */
export async function signedUrls(supabase: CampaignContext["supabase"], paths: string[]) {
  return signedLinks(supabase, paths);
}
