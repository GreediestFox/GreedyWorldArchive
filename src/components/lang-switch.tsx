"use client";

import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { LANG_COOKIE, type Lang } from "@/i18n/core";
import { useLang } from "@/i18n/client";

/**
 * The EN | DE button in the header, like the one on "Die wulpischen Lande".
 * English is the default; picking DE is remembered in this browser for a year.
 */
export function LangSwitch() {
  const lang = useLang();
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  function pick(next: Lang) {
    document.cookie = `${LANG_COOKIE}=${next}; path=/; max-age=31536000; samesite=lax`;
    startTransition(() => router.refresh());
  }

  const de = lang === "de";
  return (
    <button
      type="button"
      className="lang-btn"
      data-no-i18n
      aria-pressed={de}
      aria-label={de ? "Sprache: Deutsch. Zu Englisch wechseln" : "Language: English. Switch to German"}
      disabled={pending}
      onClick={() => pick(de ? "en" : "de")}
    >
      <span className={de ? "" : "on"}>EN</span>
      <i />
      <span className={de ? "on" : ""}>DE</span>
    </button>
  );
}
