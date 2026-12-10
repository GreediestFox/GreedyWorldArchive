import type { NextRequest } from "next/server";
import { isLang, LANG_COOKIE } from "@/i18n/core";
import { updateSession } from "@/lib/supabase/proxy";

export async function proxy(request: NextRequest) {
  // A link with ?lang=de (or ?lang=en) picks the language, like the LiF site's links.
  const lang = request.nextUrl.searchParams.get("lang");
  if (isLang(lang)) request.cookies.set(LANG_COOKIE, lang);

  const response = await updateSession(request);
  if (isLang(lang)) {
    response.cookies.set(LANG_COOKIE, lang, { path: "/", maxAge: 60 * 60 * 24 * 365, sameSite: "lax" });
  }
  return response;
}

export const config = {
  matcher: [
    // Everything except static files and images.
    "/((?!_next/static|_next/image|favicon.ico|sw.js|manifest.webmanifest|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)",
  ],
};
