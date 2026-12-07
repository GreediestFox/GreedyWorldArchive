import { createServerClient } from "@supabase/ssr";
import { io } from "next/cache";
import { cookies } from "next/headers";
import { supabaseKey, supabaseUrl } from "./env";
import { authCookieOptions, REMEMBER_COOKIE, remembers } from "./remember";

/**
 * Supabase client for Server Components, Server Actions and Route Handlers.
 * `remember` overrides the visitor's saved Remember me choice (used at log in).
 */
export async function createClient({ remember }: { remember?: boolean } = {}) {
  const cookieStore = await cookies();
  // The auth client reads the clock (token expiry); tell Next.js this is
  // request-time work so Cache Components doesn't try to prerender it.
  await io();

  return createServerClient(supabaseUrl(), supabaseKey(), {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        try {
          for (const { name, value, options } of cookiesToSet) {
            const keep = remember ?? remembers(cookieStore.get(REMEMBER_COOKIE)?.value);
            cookieStore.set(name, value, authCookieOptions(options, keep));
          }
        } catch {
          // Called from a Server Component, where cookies are read-only.
          // The proxy refreshes the session, so this is safe to ignore.
        }
      },
    },
  });
}
