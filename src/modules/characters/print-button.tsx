"use client";

import { useT } from "@/i18n/client";

/** Opens the print dialog; "Save as PDF" there makes the file. Print styles are in globals.css. */
export function PrintButton({ label }: { label: string }) {
  const t = useT();
  return (
    <button type="button" className="btn" onClick={() => window.print()} title={t("Opens the print window: choose \"Save as PDF\" there.")}>
      {label}
    </button>
  );
}
