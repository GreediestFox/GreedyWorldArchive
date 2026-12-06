"use client";

import { useState, type ReactNode } from "react";
import { useT } from "@/i18n/client";
import { Icon } from "./icons";

/**
 * The header's links. Wide screens show them in a row; on a phone they fold
 * into a menu button that opens a panel under the header.
 */
export function HeaderMenu({ children }: { children: ReactNode }) {
  const t = useT();
  const [open, setOpen] = useState(false);

  return (
    <>
      <button
        type="button"
        className="grid h-9 w-9 place-items-center border border-line/20 text-foreground hover:border-crimson md:hidden"
        aria-expanded={open}
        aria-controls="header-menu"
        aria-label={open ? t("Close menu") : t("Menu")}
        onClick={() => setOpen((o) => !o)}
      >
        <Icon name={open ? "close" : "menu"} className="h-5 w-5" />
      </button>
      <div
        id="header-menu"
        // Close the panel after following a link or pressing a button in it
        // (not inside the theme picker, which stays open while colours are chosen).
        onClick={(e) => {
          const el = e.target as Element;
          if (el.closest("a, button") && !el.closest("[data-menu-keep]")) setOpen(false);
        }}
        className={`${open ? "flex" : "hidden"} absolute inset-x-0 top-full flex-col items-start gap-4 border-b border-line/10 bg-panel-2 px-5 py-4 md:static md:flex md:flex-row md:items-center md:gap-5 md:border-0 md:bg-transparent md:p-0`}
      >
        {children}
      </div>
    </>
  );
}
