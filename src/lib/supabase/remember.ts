/**
 * "Remember me": the only thing a login keeps is Supabase's session cookie
 * (never the password). With Remember me it lives for a year on this device;
 * without it, it is a browser-session cookie that goes when the browser closes.
 *
 * The choice itself is the small essential cookie `gwa-remember` ("1" / "0").
 * No cookie (people logged in before this existed) counts as remembered.
 */
export const REMEMBER_COOKIE = "gwa-remember";
export const REMEMBER_MAX_AGE = 60 * 60 * 24 * 365;

export function remembers(value: string | undefined | null): boolean {
  return value !== "0";
}

type CookieOpts = { maxAge?: number; expires?: Date | number | string; [key: string]: unknown };

/** Drops the lifetime from an auth cookie when the visitor didn't tick Remember me. */
export function authCookieOptions<T extends CookieOpts | undefined>(options: T, remember: boolean): T {
  if (remember || !options) return options;
  // maxAge 0 deletes a cookie (log out); keep that as it is.
  if (options.maxAge === 0) return options;
  const rest = { ...options };
  delete rest.maxAge;
  delete rest.expires;
  return rest;
}

/** Options for the `gwa-remember` cookie itself: as long-lived as the login it describes. */
export function rememberCookieOptions(remember: boolean) {
  return {
    path: "/",
    sameSite: "lax" as const,
    ...(remember ? { maxAge: REMEMBER_MAX_AGE } : {}),
  };
}
