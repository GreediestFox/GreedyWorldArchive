"use client";

import { useEffect, useId, useRef, useState } from "react";
import { useT } from "@/i18n/client";
import {
  applyTheme,
  DEFAULT_CUSTOM,
  readTheme,
  SWATCHES,
  THEME_KEY,
  THEMES,
  type CustomColors,
  type Theme,
  type ThemeChoice,
} from "@/lib/theme";
import { Icon } from "./icons";

const LABELS: Record<Theme, string> = {
  wulpisch: "Wulpisch (default)",
  light: "Light",
  dark: "Dark",
  custom: "Custom colours",
};

const PICKERS: { key: keyof CustomColors; label: string }[] = [
  { key: "background", label: "Background" },
  { key: "panel", label: "Panels" },
  { key: "text", label: "Text" },
  { key: "accent", label: "Accent" },
];

/**
 * The theme button in the header: wulpisch (default), light, dark, or the
 * person's own colours. Kept in this browser (localStorage).
 */
export function ThemeSwitch() {
  const t = useT();
  const id = useId();
  const box = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [choice, setChoice] = useState<ThemeChoice>({ theme: "wulpisch", custom: { ...DEFAULT_CUSTOM } });

  // Read the saved choice once on the client (the head script has already applied it),
  // and follow changes made in other tabs.
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- localStorage is only readable after mount
    setChoice(readTheme(localStorage.getItem(THEME_KEY)));
    const onStorage = (e: StorageEvent) => {
      if (e.key !== THEME_KEY) return;
      const next = readTheme(e.newValue);
      setChoice(next);
      applyTheme(next);
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);

  // Close on a click outside or Escape.
  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      if (!box.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  function save(next: ThemeChoice) {
    setChoice(next);
    applyTheme(next);
    try {
      localStorage.setItem(THEME_KEY, JSON.stringify(next));
    } catch {
      // private mode or storage full: the theme still applies until reload
    }
  }

  return (
    // data-menu-keep: pressing buttons in here must not fold the phone menu away
    <div ref={box} className="relative" data-menu-keep>
      <button
        type="button"
        className="lang-btn"
        aria-expanded={open}
        aria-controls={id}
        aria-label={t("Change theme")}
        title={t("Theme")}
        onClick={() => setOpen((o) => !o)}
      >
        <Icon name="palette" className="h-4 w-4" />
        <span className="md:hidden">{t("Theme")}</span>
      </button>

      {open && (
        <div
          id={id}
          role="dialog"
          aria-label={t("Theme")}
          className="mt-3 w-72 border border-border bg-panel p-4 shadow-[0_14px_40px_-12px_var(--glow)] md:absolute md:right-0 md:top-full md:z-50 md:mt-3"
        >
          <p className="label">{t("Theme")}</p>
          <div role="radiogroup" aria-label={t("Theme")} className="flex flex-col gap-1">
            {THEMES.map((th) => {
              const on = choice.theme === th;
              const sw = th === "custom" ? [choice.custom.background, choice.custom.text, choice.custom.accent] : SWATCHES[th];
              return (
                <button
                  key={th}
                  type="button"
                  role="radio"
                  aria-checked={on}
                  onClick={() => save({ ...choice, theme: th })}
                  className={`flex items-center gap-3 border px-2.5 py-1.5 text-left text-[0.95rem] transition ${
                    on ? "border-crimson bg-crimson/15" : "border-transparent hover:border-line/20"
                  }`}
                >
                  <span className="flex shrink-0 border border-line/25" aria-hidden>
                    {sw.map((c, i) => (
                      <span key={i} className="h-4 w-3" style={{ background: c }} />
                    ))}
                  </span>
                  <span className="flex-1">{t(LABELS[th])}</span>
                  {on && <span className="text-accent" aria-hidden>●</span>}
                </button>
              );
            })}
          </div>

          {choice.theme === "custom" && (
            <div className="mt-4 border-t border-border pt-3">
              <div className="grid grid-cols-2 gap-x-3 gap-y-2">
                {PICKERS.map((p) => (
                  <label key={p.key} className="flex items-center gap-2 text-[0.9rem]">
                    <input
                      type="color"
                      value={choice.custom[p.key]}
                      onChange={(e) => save({ ...choice, custom: { ...choice.custom, [p.key]: e.target.value } })}
                      className="h-7 w-9 shrink-0 cursor-pointer border border-line/25 bg-transparent p-0.5"
                    />
                    {t(p.label)}
                  </label>
                ))}
              </div>
              <button
                type="button"
                className="mt-3 text-[0.85rem] italic text-muted underline-offset-2 hover:text-foreground hover:underline"
                onClick={() => save({ ...choice, custom: { ...DEFAULT_CUSTOM } })}
              >
                {t("Reset colours")}
              </button>
            </div>
          )}

          <p className="mt-3 text-[0.8rem] italic text-muted">{t("Saved in this browser.")}</p>
        </div>
      )}
    </div>
  );
}
