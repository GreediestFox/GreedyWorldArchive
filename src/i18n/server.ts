import { cookies } from "next/headers";
import { cache } from "react";
import { DEFAULT_LANG, isLang, LANG_COOKIE, makeT, type Lang } from "./core";
import { de } from "./de";

/** The visitor's language, from the cookie the EN | DE switch sets. Reads the request, so call it inside <Suspense>. */
export const getLang = cache(async (): Promise<Lang> => {
  const value = (await cookies()).get(LANG_COOKIE)?.value;
  return isLang(value) ? value : DEFAULT_LANG;
});

/** t() for Server Components and Server Actions. */
export async function getT() {
  const lang = await getLang();
  return makeT(lang === "de" ? de : null);
}
