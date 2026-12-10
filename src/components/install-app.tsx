"use client";

import { useEffect, useId, useRef, useState } from "react";
import { useT } from "@/i18n/client";
import { INSTALL_EVENT, isIos, runningAsApp } from "@/lib/install";
import { Icon } from "./icons";

type Mode = "hidden" | "prompt" | "ios";

function currentMode(): Mode {
  if (runningAsApp()) return "hidden";
  if (window.__gwaInstall) return "prompt";
  if (isIos()) return "ios";
  return "hidden";
}

/**
 * "Install app" button in the header. Chrome/Edge (Android and PC) get their
 * own install dialog; on an iPhone/iPad, where Safari has no such dialog, it
 * shows the two taps to add the site to the home screen. Hidden inside the
 * installed app and in browsers that can't install sites.
 */
export function InstallApp() {
  const t = useT();
  const id = useId();
  const box = useRef<HTMLDivElement>(null);
  const [mode, setMode] = useState<Mode>("hidden");
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const update = () => setMode(currentMode());
    update();
    window.addEventListener(INSTALL_EVENT, update);
    return () => window.removeEventListener(INSTALL_EVENT, update);
  }, []);

  // Close the iPhone help when clicking elsewhere.
  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      if (!box.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", onDown);
    return () => document.removeEventListener("pointerdown", onDown);
  }, [open]);

  if (mode === "hidden") return null;

  async function install() {
    const offer = window.__gwaInstall;
    if (!offer) return;
    await offer.prompt();
    const { outcome } = await offer.userChoice;
    // The offer can only be used once; Chrome sends a new one if it was declined.
    window.__gwaInstall = null;
    setMode(outcome === "accepted" ? "hidden" : currentMode());
  }

  return (
    <div ref={box} className="relative" data-menu-keep={mode === "ios" ? "" : undefined}>
      <button
        type="button"
        className="lang-btn"
        aria-expanded={mode === "ios" ? open : undefined}
        aria-controls={mode === "ios" ? id : undefined}
        aria-label={t("Install app")}
        title={t("Install app")}
        onClick={() => (mode === "prompt" ? install() : setOpen((o) => !o))}
      >
        <Icon name="install" className="h-4 w-4" />
        <span className="md:hidden">{t("Install app")}</span>
      </button>

      {mode === "ios" && open && (
        <div
          id={id}
          role="dialog"
          aria-label={t("Install app")}
          className="mt-3 w-72 border border-border bg-panel p-4 text-[0.95rem] shadow-[0_14px_40px_-12px_var(--glow)] md:absolute md:right-0 md:top-full md:z-50 md:mt-3"
        >
          <p className="label">{t("Install app")}</p>
          <ol className="list-decimal space-y-1.5 pl-5">
            <li>{t("Open this page in Safari.")}</li>
            <li>{t("Tap the Share button (the square with the arrow pointing up).")}</li>
            <li>{t("Choose Add to Home Screen, then Add.")}</li>
          </ol>
          <p className="mt-3 text-[0.8rem] italic text-muted">
            {t("The app opens the site in its own window and always shows the newest version.")}
          </p>
        </div>
      )}
    </div>
  );
}
