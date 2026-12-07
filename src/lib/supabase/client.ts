import { createBrowserClient } from "@supabase/ssr";
import { supabaseKey, supabaseUrl } from "./env";
import { authCookieOptions, REMEMBER_COOKIE, remembers } from "./remember";

function readCookies(): { name: string; value: string }[] {
  if (!document.cookie) return [];
  return document.cookie.split("; ").map((pair) => {
    const at = pair.indexOf("=");
    const name = at < 0 ? pair : pair.slice(0, at);
    const raw = at < 0 ? "" : pair.slice(at + 1);
    let value = raw;
    try {
      value = decodeURIComponent(raw);
    } catch {
      // keep the raw value
    }
    return { name, value };
  });
}

/**
 * Supabase client for Client Components (direct uploads, the live table).
 * Its token refreshes follow the same Remember me rule as the server.
 */
export function createClient() {
  return createBrowserClient(supabaseUrl(), supabaseKey(), {
    cookies: {
      getAll() {
        return readCookies();
      },
      setAll(cookiesToSet) {
        const keep = remembers(readCookies().find((c) => c.name === REMEMBER_COOKIE)?.value);
        for (const { name, value, options } of cookiesToSet) {
          const o = authCookieOptions(options, keep) ?? {};
          let cookie = `${name}=${encodeURIComponent(value)}; Path=${o.path ?? "/"}`;
          if (o.maxAge !== undefined) cookie += `; Max-Age=${o.maxAge}`;
          if (o.domain) cookie += `; Domain=${o.domain}`;
          if (o.sameSite) cookie += `; SameSite=${typeof o.sameSite === "string" ? o.sameSite : "Strict"}`;
          if (o.secure) cookie += "; Secure";
          document.cookie = cookie;
        }
      },
    },
  });
}
