import { redirect } from "next/navigation";
import { cache } from "react";
import { createClient } from "@/lib/supabase/server";

/**
 * The Supabase client and the signed-in user of this page load. cache() makes
 * the header, the page and its loaders share one, so other cached loaders
 * (which are keyed by the client) are shared too. In Server Actions, outside
 * a render, it simply runs each time.
 */
export const getSession = cache(async () => {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  return { supabase, claims: data?.claims ?? null };
});

/** Returns the signed-in user's id and a Supabase client, or redirects to /login. */
export async function requireUser(next?: string) {
  const { supabase, claims } = await getSession();
  const userId = claims?.sub;
  if (!userId) {
    redirect(next ? `/login?next=${encodeURIComponent(next)}` : "/login");
  }
  return { supabase, userId };
}

export async function getUserId(): Promise<string | null> {
  const { claims } = await getSession();
  return claims?.sub ?? null;
}
