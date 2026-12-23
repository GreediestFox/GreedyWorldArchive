import type { SupabaseClient } from "@supabase/supabase-js";
import { getUserId } from "@/lib/auth";
import { STORAGE_BUCKET } from "@/lib/supabase/env";

/**
 * Signed links to pictures in the private bucket, by storage path.
 *
 * Supabase makes a different link every time it is asked, and the browser
 * treats a different link as a different picture: every page load would
 * download every picture again. So a link is handed out again for an hour,
 * and stays valid for at least another hour after that.
 *
 * Links are kept per user, in the server's memory only. Callers pass paths
 * from rows the user could read just now, so hiding a file still hides it.
 */
const VALID_SECONDS = 2 * 60 * 60;
const REUSE_MS = 60 * 60 * 1000;
const MAX_LINKS = 5000;

type Link = { url: string; until: number };
const links = new Map<string, Link>();

export async function signedLinks(supabase: SupabaseClient, paths: string[]): Promise<Map<string, string>> {
  const found = new Map<string, string>();
  const wanted = [...new Set(paths)];
  if (!wanted.length) return found;
  const userId = await getUserId();
  if (!userId) return found;
  const now = Date.now();
  const missing: string[] = [];
  for (const path of wanted) {
    const link = links.get(`${userId}:${path}`);
    if (link && link.until > now) found.set(path, link.url);
    else missing.push(path);
  }
  if (!missing.length) return found;

  const { data } = await supabase.storage.from(STORAGE_BUCKET).createSignedUrls(missing, VALID_SECONDS);
  if (links.size + missing.length > MAX_LINKS) links.clear();
  for (const s of data ?? []) {
    if (!s.path || !s.signedUrl) continue;
    found.set(s.path, s.signedUrl);
    links.set(`${userId}:${s.path}`, { url: s.signedUrl, until: now + REUSE_MS });
  }
  return found;
}
