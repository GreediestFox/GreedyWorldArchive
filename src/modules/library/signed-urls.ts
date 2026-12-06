import type { CampaignContext } from "@/modules/types";
import { STORAGE_BUCKET } from "@/lib/supabase/env";

/** The bucket is private: hand out one-hour signed links, keyed by storage path. */
export async function signedUrls(supabase: CampaignContext["supabase"], paths: string[]) {
  const signed = new Map<string, string>();
  if (!paths.length) return signed;
  const { data } = await supabase.storage.from(STORAGE_BUCKET).createSignedUrls(paths, 60 * 60);
  for (const s of data ?? []) if (s.path && s.signedUrl) signed.set(s.path, s.signedUrl);
  return signed;
}
