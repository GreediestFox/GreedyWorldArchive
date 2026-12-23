"use client";

import { useSyncExternalStore } from "react";
import { useT } from "@/i18n/client";

const SEEN_KEY = "gwa-cookies-ok";
const listeners = new Set<() => void>();

function subscribe(listener: () => void) {
  listeners.add(listener);
  window.addEventListener("storage", listener);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", listener);
  };
}

function seen() {
  try {
    return localStorage.getItem(SEEN_KEY) === "1";
  } catch {
    return true; // storage blocked: don't nag on every page
  }
}

/**
 * The cookie notice. The site only sets essential cookies (the login, the
 * Remember me choice and the language), so there is nothing to opt into:
 * this explains them and goes away once read. Kept per browser in localStorage.
 */
export function CookieBanner() {
  const t = useT();
  // Hidden on the server and until we know this browser hasn't seen it.
  const show = !useSyncExternalStore(subscribe, seen, () => true);
  if (!show) return null;

  function dismiss() {
    try {
      localStorage.setItem(SEEN_KEY, "1");
    } catch {
      // ignore
    }
    for (const l of listeners) l();
  }

  return (
    <div
      data-no-print
      role="region"
      aria-label={t("Cookies")}
      className="fixed inset-x-0 bottom-0 z-[60] px-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:px-5"
    >
      <div className="mx-auto max-h-[75dvh] max-w-3xl overflow-y-auto border border-border bg-panel-2 p-4 shadow-[0_-8px_36px_-12px_var(--glow)] sm:p-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:gap-5">
          <div className="min-w-0 flex-1 space-y-2">
            <p className="eyebrow">{t("Cookies")}</p>
            <p className="text-sm sm:text-[0.95rem]">
              {t("We only use essential cookies: one keeps you logged in, the others remember your Remember me choice and your language. No tracking, no ads, and your password is never stored.")}
            </p>
            <details className="text-sm text-muted">
              <summary className="cursor-pointer hover:text-accent">{t("Which cookies?")}</summary>
              <ul className="mt-2 list-disc space-y-1 pl-5">
                <li>{t("Login (sb-…-auth-token): keeps you logged in. Without Remember me it is deleted when you close the browser, with it it stays on this device until you log out.")}</li>
                <li>{t("gwa-remember: whether you ticked Remember me.")}</li>
                <li>{t("lang: English or German, if you picked one.")}</li>
                <li>{t("gwa-rules-view: how the rules book shows its entries (cards, pictures, list…), if you picked a view.")}</li>
                <li>{t("gwa-list-view: whether lists are shown as tables or as tiles, if you picked one.")}</li>
                <li>{t("Your theme and this notice are saved in the browser's local storage, not in a cookie.")}</li>
              </ul>
            </details>
          </div>
          <button type="button" className="btn w-full shrink-0 sm:w-auto" onClick={dismiss}>
            {t("Got it")}
          </button>
        </div>
      </div>
    </div>
  );
}
